import { CAUSES, topicOf } from './choices';
import { isRemoteGig } from './gigs';

export interface Person {
  interests?: string[] | null; skills?: string[] | string | null; location?: string | null; state?: string | null;
  primary_goals?: string[] | null; pref_work_mode?: string | null; pref_availability?: string | null;
}
interface Gig { category?: string | null; skills_required?: string[] | null; location?: string | null; date_start?: string | null; type?: string | null }

const SKILLED = /experience|portfolio|new skill|closer to a job|reference/i;
const TOGETHER = /meet|community|give back/i;
const lower = (words: string) => words.trim().toLowerCase();

/** How well a gig fits what someone told us, and why. Only things they said count as a reason. */
export const fitOf = (person: Person | null | undefined, gig: Gig): { score: number; reasons: string[] } => {
  if (!person) return { score: 0, reasons: [] };
  const remote = isRemoteGig(gig);
  const topic = topicOf(gig.category);
  const cause = topic && (person.interests ?? []).find((one) => topicOf(one) === topic);
  const mine = (Array.isArray(person.skills) ? person.skills : String(person.skills ?? '').split(',')).map(lower).filter(Boolean);
  const used = (gig.skills_required ?? []).filter((skill) => mine.includes(lower(skill)));
  const home = [person.state, person.location].join(',').toLowerCase().split(',').map((part) => part.replace(/\bstate\b|\bnigeria\b/g, '').trim()).filter((part) => part.length > 2);
  const near = !remote && home.some((part) => gig.location?.toLowerCase().includes(part));
  const day = gig.date_start ? new Date(new Date(gig.date_start).getTime() + 3600000).getUTCDay() : null; // Lagos is an hour ahead
  const weekend = day === 0 || day === 6;
  const free = day !== null && ((person.pref_availability === 'weekends' && weekend) || (person.pref_availability === 'weekdays' && !weekend));
  const mode = person.pref_work_mode;

  const reasons = [
    cause && `You care about ${(CAUSES.find((one) => one.value === cause)?.label ?? cause).toLowerCase()}`,
    near && `It’s in ${gig.location?.trim()}`,
    used.length > 0 && `Uses your skills: ${used.join(', ')}`,
    mode === 'remote' && remote && 'You can do it from home',
    free && `It’s on a ${weekend ? 'weekend' : 'weekday'}`,
  ].filter(Boolean) as string[];
  const goals = (person.primary_goals ?? []).join(' ');
  const score = (cause ? 2 : 0) + (near ? 2 : 0) + used.length + (free ? 1 : 0)
    + (mode === 'remote' ? (remote ? 1 : -1) : mode === 'in_person' ? (remote ? -1 : 0.5) : 0)
    + (SKILLED.test(goals) && gig.type === 'skilled' ? 0.5 : 0) + (TOGETHER.test(goals) && !remote ? 0.5 : 0);
  return { score, reasons };
};
/** Being free that day isn't enough to say a gig was picked for someone */
export const isPicked = (reasons: string[]) => reasons.some((reason) => !reason.startsWith('It’s on a '));
