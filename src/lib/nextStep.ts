import { isOver } from './gigs';
import { placeLine } from './place';
import type { Place, PlaceState } from './place';

/** The one thing to do now. Home shows it first, so nobody has to work it out from numbers. */
export interface Step { tag: string; title: string; text: string; to: string; button: string; also?: { to: string; label: string }; photo: 'phone' | 'flag' | 'pair' }

const listOf = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const some = (value: unknown) => (Array.isArray(value) ? value.length > 0 : !!String(value ?? '').trim());

/** What organisations look for that isn't there yet, most useful first */
export const missingFrom = (profile: Record<string, unknown> | null) =>
  profile ? ([['skills', 'your skills'], ['interests', 'causes you care about'], ['bio', 'a short bio'], ['avatar_url', 'a photo']] as const).filter(([key]) => !some(profile[key])).map(([, words]) => words) : [];

const YOUR_TURN: Partial<Record<PlaceState['key'], [string, string]>> = {
  confirm: ['Are you still free?', 'Say yes or no'],
  changed: ['Your gig changed', 'See what changed'],
  work: ['Send your work', 'Open the gig'],
  changes: ['They asked for changes', 'See what to change'],
  late: ['Your work is late', 'Send it now'],
  checkin: ['Tell them you’re here', 'Check in'],
};

export const volunteerStep = ({ places, invites, waiting, done, profile, gig }: {
  /** Gigs they're on, the most urgent first */
  places: { place: Place; state: PlaceState }[];
  invites: { gig?: string | null; org?: string | null }[];
  waiting: { gig?: string | null; org?: string | null }[];
  done: number;
  profile: Record<string, unknown> | null;
  /** The open gig that fits them best */
  gig: { id: string; slug?: string | null; title: string; organizations?: { name?: string } | null } | null;
}): Step | null => {
  const home = '/dashboard/volunteer';
  const top = places[0];
  const open = (place: Place) => `${home}/my-gigs/${place.id}`;
  const turn = top?.state.turn === 'you' ? YOUR_TURN[top.state.key] : undefined;
  if (top && turn) return { tag: 'Your turn', title: turn[0], text: `${top.place.gig?.title}. ${placeLine(top.place, top.state)}.`, to: open(top.place), button: turn[1], photo: 'phone' };
  if (invites.length) {
    const [one] = invites;
    return { tag: 'Your turn', title: `${one.org || 'An organisation'} wants you`, text: invites.length > 1 ? `You have ${invites.length} invitations waiting for an answer.` : `They invited you to ${one.gig || 'a gig'}. Say yes or no.`, to: `${home}/invitations`, button: 'See the invitation', photo: 'pair' };
  }
  const soon = places.find(({ state }) => state.key === 'soon');
  if (soon) return { tag: 'Coming up', title: soon.place.gig?.title ?? 'Your next gig', text: `${placeLine(soon.place, soon.state)}, with ${soon.place.gig?.organizations?.name ?? 'the organisation'}.`, to: open(soon.place), button: 'See the details', photo: 'pair' };

  const missing = missingFrom(profile);
  const finish = { to: `${home}/settings`, label: 'Finish your profile' };
  if (gig && !waiting.length && !places.length) {
    return { tag: done ? 'Ready for the next one?' : 'Start here', title: gig.title, text: `${gig.organizations?.name ? `${gig.organizations.name} needs people. ` : ''}Applying takes a few minutes.`, to: `${home}/gigs/${gig.slug || gig.id}`, button: 'See the gig', also: missing.length ? finish : { to: `${home}/gigs`, label: 'See all gigs' }, photo: 'phone' };
  }
  if (profile && 'find_answered_at' in profile && !profile.find_answered_at) return { tag: 'One question', title: 'Let people find you?', text: 'When someone searches your name, your Ralvo page can come up. You decide.', to: '/find-me', button: 'Decide now', photo: 'flag' };
  if (missing.length) return { tag: 'Next step', title: 'Finish your profile', text: `Add ${listOf(missing.slice(0, 3))}. Organisations read it before they choose.`, to: finish.to, button: 'Finish my profile', photo: 'flag' };
  if (top) return { tag: 'Waiting for them', title: top.place.gig?.title ?? 'Your gig', text: `${placeLine(top.place, top.state)}.`, to: open(top.place), button: 'Open the gig', photo: 'pair' };
  if (waiting.length) return { tag: 'Waiting for them', title: waiting.length > 1 ? `${waiting.length} organisations have your application` : `${waiting[0].org || 'The organisation'} has your application`, text: waiting.length > 1 ? 'We’ll email you as soon as one answers.' : `For ${waiting[0].gig || 'their gig'}. We’ll email you when they answer.`, to: `${home}/applications`, button: 'See my applications', photo: 'pair' };
  return null;
};

export const orgStep = ({ org, here = [], work, applicants, unmarked, gigs, everPosted }: {
  org: { verification_status?: string; cac_number?: string | null; rejection_reason?: string | null; proof?: unknown };
  /** People who checked in and are waiting to be confirmed, for each gig */
  here?: { gig_id: string; gig: string; names: string[] }[];
  /** Work handed in and not answered, oldest first */
  work: { gig_id: string; application_id: string; gig?: string; name?: string }[];
  applicants: { count: number; first?: { gig_id: string; gig?: string; name?: string } };
  /** In-person gigs that are over, where nobody has said who came */
  unmarked: { id: string; title: string }[];
  gigs: { id: string; title: string; date_start?: string | null; date_end?: string | null }[];
  everPosted: boolean;
}): Step => {
  const at = '/dashboard/org';
  const verified = org.verification_status === 'verified';
  const check = `${at}/settings?tab=verification`;
  if (org.verification_status === 'rejected') return { tag: 'Your turn', title: 'We couldn’t verify you yet', text: org.rejection_reason || 'Check your details and send them again.', to: check, button: 'Update your details', photo: 'phone' };
  if (here.length) {
    const [{ gig_id, gig, names }] = here;
    return { tag: names.length > 1 ? 'They’re here' : 'Someone is here', title: names.length > 1 ? `${names.length} people checked in` : `${names[0]} checked in`, text: `For ${gig}. Confirm ${names.length > 1 ? 'them' : 'it'}, so they can get their ${names.length > 1 ? 'certificates' : 'certificate'}.`, to: `${at}/gigs/${gig_id}/attendance`, button: 'Say who came', photo: 'pair' };
  }
  if (work.length) return { tag: 'Your turn', title: work.length > 1 ? `${work.length} people sent you work` : `${work[0].name || 'A volunteer'} sent you work`, text: `${work[0].gig ? `For ${work[0].gig}. ` : ''}Say yes, or ask for changes, within 5 days.`, to: `${at}/gigs/${work[0].gig_id}/volunteers/${work[0].application_id}`, button: 'Check the work', photo: 'phone' };
  if (applicants.count && applicants.first) return { tag: 'Your turn', title: applicants.count > 1 ? `${applicants.count} people want to help` : `${applicants.first.name || 'Someone'} wants to help`, text: `${applicants.first.gig ? `With ${applicants.first.gig}. ` : ''}Answer soon, while they’re still free.`, to: `${at}/gigs/${applicants.first.gig_id}/applicants`, button: applicants.count > 1 ? 'Choose your team' : 'See who it is', photo: 'pair' };
  if (unmarked.length) return { tag: 'Your turn', title: 'Say who came', text: `${unmarked[0].title} is over. Mark who was there so they get their certificates.`, to: `${at}/gigs/${unmarked[0].id}/attendance`, button: 'Mark who came', photo: 'pair' };
  if (!verified && !org.cac_number?.trim() && !org.proof) return { tag: 'Next step', title: 'Let us check you', text: 'Send your CAC number. No CAC? A letter works too. Your gigs can go out once we’ve checked.', to: check, button: 'Get checked', also: { to: `${at}/gigs/new`, label: 'Write a gig meanwhile' }, photo: 'flag' };
  if (!verified) return { tag: 'We’re checking you', title: 'Write your first gig now', text: `We have your ${org.cac_number?.trim() ? 'CAC number and we’ll email you' : 'letter and we’ll call you'}. Your gig can go out the moment you’re verified.`, to: `${at}/gigs/new`, button: 'Write a gig', photo: 'flag' };
  const open = gigs.filter((gig) => !isOver(gig));
  if (!open.length) return { tag: 'Next step', title: everPosted ? 'Need people again?' : 'Post your first gig', text: 'Say what you need, where and when. Volunteers see it as soon as you publish.', to: `${at}/gigs/new`, button: 'Post a gig', photo: 'pair' };
  return { tag: 'You’re open', title: open[0].title, text: 'Nobody is waiting for an answer. Share the gig to reach more people.', to: `${at}/gigs/${open[0].id}`, button: 'Open the gig', also: { to: `${at}/gigs/new`, label: 'Post another' }, photo: 'pair' };
};
