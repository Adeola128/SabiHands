import { supabase } from './supabase';

export type NoticeKind = 'application' | 'badge' | 'system';
export type NoticeTab = 'applications' | 'system';

export interface Notice {
  title: string;
  body: string;
  kind: NoticeKind;
  tab: NoticeTab;
  to: string;
}

/** What we know about the people and gigs an alert is about. Any of it can be missing. */
export interface NoticeFacts {
  person?: string;
  gig?: string;
  gigId?: string;
  /** Why someone left, as the database keeps it */
  left?: string;
}

interface Row {
  id: string;
  type: string;
  payload?: Record<string, string> | null;
}

/** Turns one alert into words a person can act on, and the page it opens. */
export const describeNotice = (type: string, payload: Record<string, string> = {}, facts: NoticeFacts = {}): Notice => {
  const gigId = payload.gig_id || facts.gigId;
  const gig = facts.gig ? `“${facts.gig}”` : 'your gig';
  const person = facts.person || 'Someone';
  const mine = '/dashboard/volunteer';
  const theirs = gigId ? `/dashboard/org/gigs/${gigId}` : '/dashboard/org/gigs';
  const place = payload.application_id ? `${mine}/my-gigs/${payload.application_id}` : `${mine}/my-gigs`;
  const theirPlace = gigId && payload.application_id ? `${theirs}/volunteers/${payload.application_id}` : theirs;
  const day = payload.day || 'the new date';
  const app = { kind: 'application', tab: 'applications' } as const;
  const applicants = gigId ? `${theirs}/applicants` : theirs;

  switch (type) {
    case 'application_new':
      return { title: `${person} applied`, body: `They want to help with ${gig}. Read their application and answer.`, kind: 'application', tab: 'applications', to: applicants };
    case 'application_withdrawn':
      if (facts.left === 'late') return { ...app, title: 'The place is open again', body: `${person} was late, so you opened their place on ${gig}.`, to: theirs };
      if (facts.left === 'no_answer') return { ...app, title: `${person} didn’t answer`, body: `They had 3 days to say yes to ${gig}, so the place is open again.`, to: theirs };
      return { ...app, title: `${person} pulled out`, body: `They can no longer help with ${gig}.`, to: facts.left ? theirs : applicants };
    case 'application_accepted':
      return { title: 'You’re in!', body: `${facts.gig ? `You were accepted for ${gig}` : 'You were accepted for a gig'}. Say yes in 3 days to keep your place.`, kind: 'application', tab: 'applications', to: place };
    case 'application_declined':
      return { title: 'Not this time', body: `${facts.gig ? `${gig} went` : 'The gig went'} to other volunteers. There may be another one for you.`, kind: 'application', tab: 'applications', to: `${mine}/gigs` };
    case 'work_submitted':
      return { title: `${person} sent their work`, body: `Check it and answer them. It’s for ${gig}.`, kind: 'application', tab: 'applications', to: theirPlace };
    case 'work_returned':
      return { title: 'Changes needed on your work', body: `Read what to change on ${gig}, then send it again.`, kind: 'application', tab: 'applications', to: place };
    case 'work_approved':
      return { title: 'Your work was approved', body: `Well done on ${gig}. Your certificate comes next.`, kind: 'application', tab: 'applications', to: place };
    case 'confirm_soon':
      return { ...app, title: 'Are you still free?', body: `Say yes to ${gig} today, or your place goes to someone else.`, to: place };
    case 'place_closed':
      return { ...app, title: payload.reason === 'late' ? 'Your place went to someone else' : 'Your place was given back', body: payload.reason === 'late' ? `Nothing came for ${gig} 3 days after the deadline.` : `You didn’t say yes to ${gig} in time. There will be others.`, to: place };
    case 'time_asked':
      return { ...app, title: `${person} needs more time`, body: `They want until ${day} for ${gig}. If you don’t answer in 2 days, they get it.`, to: theirPlace };
    case 'time_given':
      return { ...app, title: 'You have more time', body: `Send your work for ${gig} by ${day}.`, to: place };
    case 'time_refused':
      return { ...app, title: 'They need it on time', body: `The date for ${gig} is still ${day}.`, to: place };
    case 'work_due':
      return { ...app, title: 'Your work is due soon', body: `Send it for ${gig} by ${day}, or ask for more time.`, to: place };
    case 'work_late':
      return { ...app, title: 'Your work is late', body: `It was due ${day} for ${gig}. You can still send it, or give a new date.`, to: place };
    case 'volunteer_late':
      return { ...app, title: `${person} is late`, body: `Their work for ${gig} was due ${day}.`, to: theirPlace };
    case 'work_waiting':
      return { ...app, title: `${person} is waiting for you`, body: `Check their work for ${gig} by ${day}.`, to: theirPlace };
    case 'work_overdue':
      return { ...app, title: `${person} has waited 5 days`, body: `Ralvo is now helping with ${gig}. You can still check the work.`, to: theirPlace };
    case 'ralvo_helping':
      return { ...app, title: 'Ralvo is helping you', body: `They haven’t checked your work for ${gig}, so we’ve stepped in.`, to: place };
    case 'asked_to_reply':
      return payload.waiting
        ? { ...app, title: `${person} is waiting to hear from you`, body: `They applied for ${gig} and want to know. Say yes or no.`, to: applicants }
        : { ...app, title: `${person} is waiting for your reply`, body: `They asked you something about ${gig}. Answer them in the chat.`, to: theirPlace };
    case 'asked_when':
      return { ...app, title: `${person} wants to check the day`, body: `Tell them when and where ${gig} is.`, to: theirPlace };
    case 'they_need_reply':
      return { ...app, title: 'They need your reply', body: `The organisation is waiting to hear from you about ${gig}.`, to: place };
    case 'tried_to_send':
      return { ...app, title: `${person} tried to send their work`, body: `Ralvo wouldn’t take it for ${gig}. That’s our fault, and we’re helping them.`, to: theirPlace };
    case 'help_answer':
      return { title: 'Ralvo answered you', body: 'Open your question to read it.', kind: 'system', tab: 'system', to: payload.help_id ? `/dashboard/help/${payload.help_id}` : '/dashboard/help' };
    case 'gig_changed':
      return { ...app, title: 'Your gig changed', body: `See what’s new on ${gig} and say if it’s still okay.`, to: place };
    case 'gig_cancelled':
      return { ...app, title: 'Your gig was cancelled', body: `${facts.gig ? gig : 'A gig'} won’t happen. Read why.`, to: place };
    case 'certificate_issued':
      return { title: 'Your certificate is ready', body: `You earned it for ${gig}. Download it or share it.`, kind: 'badge', tab: 'system', to: payload.certificate_id ? `${mine}/certificates/${payload.certificate_id}` : `${mine}/certificates` };
    case 'new_message':
      return { title: facts.person ? `Message from ${facts.person}` : 'New message', body: 'Open the chat to read it and reply.', kind: 'system', tab: 'system', to: payload.conversation_id ? `/dashboard/messages?chat=${payload.conversation_id}` : '/dashboard/messages' };
    default:
      return { title: 'Something new on Ralvo', body: 'Open your home page to see it.', kind: 'system', tab: 'system', to: '/dashboard' };
  }
};

const unique = (values: (string | undefined | null)[]) => [...new Set(values.filter(Boolean))] as string[];

/** Finds the names and gig titles behind a list of alerts. What it can't find is left out. */
export const loadNoticeFacts = async (rows: Row[]): Promise<Record<string, NoticeFacts>> => {
  const of = (key: string) => unique(rows.map((row) => row.payload?.[key]));
  const applicationIds = of('application_id');
  const messageIds = of('message_id');
  const none = Promise.resolve({ data: [] as any[] });

  const [applications, messages] = await Promise.all([
    applicationIds.length ? supabase.from('applications').select('id, gig_id, volunteer_id, left_why').in('id', applicationIds) : none,
    messageIds.length ? supabase.from('messages').select('id, sender_id').in('id', messageIds) : none,
  ]);
  const application = Object.fromEntries((applications.data ?? []).map((one: any) => [one.id, one]));
  const sender = Object.fromEntries((messages.data ?? []).map((one: any) => [one.id, one.sender_id]));

  const personOf = (row: Row) => {
    const payload = row.payload ?? {};
    if (row.type === 'new_message') return sender[payload.message_id];
    return payload.volunteer_id || application[payload.application_id]?.volunteer_id;
  };
  const gigOf = (row: Row) => row.payload?.gig_id || application[row.payload?.application_id ?? '']?.gig_id;

  const people = unique(rows.map(personOf));
  const gigIds = unique(rows.map(gigOf));
  const [volunteers, organisations, gigs] = await Promise.all([
    people.length ? supabase.from('volunteer_profiles').select('user_id, full_name').in('user_id', people) : none,
    people.length ? supabase.from('organizations').select('user_id, name').in('user_id', people) : none,
    gigIds.length ? supabase.from('gigs').select('id, title').in('id', gigIds) : none,
  ]);
  const names: Record<string, string> = Object.fromEntries([
    ...(organisations.data ?? []).map((one: any) => [one.user_id, one.name]),
    ...(volunteers.data ?? []).map((one: any) => [one.user_id, one.full_name]),
  ]);
  const titles: Record<string, string> = Object.fromEntries((gigs.data ?? []).map((one: any) => [one.id, one.title]));

  return Object.fromEntries(rows.map((row) => {
    const gigId = gigOf(row);
    return [row.id, { person: names[personOf(row) ?? ''], gig: titles[gigId ?? ''], gigId, left: application[row.payload?.application_id ?? '']?.left_why ?? undefined }];
  }));
};
