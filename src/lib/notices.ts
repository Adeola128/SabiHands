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
  const applicants = gigId ? `${theirs}/applicants` : theirs;

  switch (type) {
    case 'application_new':
      return { title: `${person} applied`, body: `They want to help with ${gig}. Read their application and answer.`, kind: 'application', tab: 'applications', to: applicants };
    case 'application_withdrawn':
      return { title: `${person} pulled out`, body: `They can no longer help with ${gig}.`, kind: 'application', tab: 'applications', to: applicants };
    case 'application_accepted':
      return { title: 'You’re in!', body: facts.gig ? `You were accepted for ${gig}. See the date and what to do.` : 'You were accepted for a gig. See the date and what to do.', kind: 'application', tab: 'applications', to: gigId ? `${mine}/gigs/${gigId}` : `${mine}/my-gigs` };
    case 'application_declined':
      return { title: 'Not this time', body: `${facts.gig ? `${gig} went` : 'The gig went'} to other volunteers. There may be another one for you.`, kind: 'application', tab: 'applications', to: `${mine}/gigs` };
    case 'work_submitted':
      return { title: `${person} sent their work`, body: `Check it and answer them. It’s for ${gig}.`, kind: 'application', tab: 'applications', to: gigId ? `${theirs}/submissions` : theirs };
    case 'work_returned':
      return { title: 'Changes needed on your work', body: `Read what to change on ${gig}, then send it again.`, kind: 'application', tab: 'applications', to: payload.application_id ? `${mine}/gigs/${payload.application_id}/submit` : `${mine}/my-gigs` };
    case 'work_approved':
      return { title: 'Your work was approved', body: `Well done on ${gig}. Your certificate comes next.`, kind: 'application', tab: 'applications', to: `${mine}/my-gigs` };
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
    applicationIds.length ? supabase.from('applications').select('id, gig_id, volunteer_id').in('id', applicationIds) : none,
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
    return [row.id, { person: names[personOf(row) ?? ''], gig: titles[gigId ?? ''], gigId }];
  }));
};
