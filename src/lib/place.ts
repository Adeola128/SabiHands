import { checkInState, gigClock, isRemoteGig } from './gigs';
import { Broke } from './plain';
import { supabase } from './supabase';

/** One person's place on one gig, from being accepted to getting the certificate. */
export interface Work {
  id: string; status: 'pending' | 'approved' | 'rejected'; submitted_at: string; reviewed_at: string | null; feedback: string | null;
  content: string | null; drive_link: string | null; file_urls: string[] | null; rounds: number; ralvo_at: string | null;
}
export interface Version { id: string; version: number; content: string | null; drive_link: string | null; file_urls: string[] | null; sent_at: string; status: 'pending' | 'replaced' | 'approved' | 'rejected'; feedback: string | null; answered_at: string | null }
export interface PlaceGig {
  id: string; title: string; description: string; type: string; location: string | null; date_start: string | null; date_end: string | null; hours_required: number | null; image_url: string | null;
  submission_formats: string[] | null; submission_notes: string | null; done_when: string[]; brief_files: string[]; cancelled_at: string | null; cancel_reason: string | null; status: string; volunteers_needed: number | null;
  organizations: { name: string; user_id: string; logo_url: string | null } | null;
}
export interface Place {
  id: string; gig_id: string; volunteer_id: string; status: string; decided_at: string | null; withdrawn_at: string | null; checked_in_at: string | null;
  confirmed_at: string | null; confirm_by: string | null; due_at: string | null; more_time_until: string | null; more_time_why: string | null; more_time_asked_at: string | null;
  left_why: string | null; left_note: string | null; gig_change: { date?: [string | null, string]; place?: [string | null, string]; brief?: boolean } | null; help_at: string | null;
  gig: PlaceGig | null; work: Work | null; attended: boolean | null; hours: number | null; certificate: { id: string; code: string } | null;
  person: { full_name: string | null; avatar_url: string | null } | null;
}

export const PLACE_FIELDS = `*,
  gigs (id, title, description, type, location, date_start, date_end, hours_required, image_url, submission_formats, submission_notes, done_when, brief_files, cancelled_at, cancel_reason, status, volunteers_needed, organizations (name, user_id, logo_url)),
  submissions (id, status, submitted_at, reviewed_at, feedback, content, drive_link, file_urls, rounds, ralvo_at),
  attendance (attended, hours, certificates (id, verification_code, revoked_at)),
  volunteer_profiles (full_name, avatar_url)`;

const first = (value: any) => (Array.isArray(value) ? value[0] : value) ?? null;

export const toPlace = (row: any): Place => {
  const attendance = first(row.attendance);
  const certificate = [attendance?.certificates ?? []].flat().find((one: any) => !one.revoked_at);
  return {
    ...row, gig: row.gigs ?? null, work: first(row.submissions), attended: attendance ? attendance.attended : null, hours: attendance?.hours ?? null,
    certificate: certificate ? { id: certificate.id, code: certificate.verification_code } : null, person: first(row.volunteer_profiles),
  };
};

const ZONE = 'Africa/Lagos';
const DAY = 86400000;
const lagos = (value: string | Date) => new Date(value).toLocaleDateString('en-CA', { timeZone: ZONE });

/** "Sat 2 Jan", or "Saturday 2 January" when there is room */
export const sayDay = (value?: string | Date | null, long = false) =>
  value ? new Date(value).toLocaleDateString('en-GB', { timeZone: ZONE, weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short' }).replace(',', '') : '';
/** Whole days from today to that day, in Nigeria. Yesterday is -1. */
export const daysTo = (value: string | Date, now = new Date()) => Math.round((Date.parse(lagos(value)) - Date.parse(lagos(now))) / DAY);
export const daysLeft = (value: string | Date, now = new Date()) => {
  const days = daysTo(value, now);
  return days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} late` : days === 0 ? 'Today is the last day' : days === 1 ? '1 day left' : `${days} days left`;
};
/** For a date box, counting from today in Nigeria */
export const dayValue = (days: number, from: string | Date = new Date()) => lagos(new Date(new Date(from).getTime() + days * DAY));
export const addDays = (value: string | Date, days: number) => new Date(new Date(value).getTime() + days * DAY);

export const needsWork = (gig?: { type?: string | null } | null) => gig?.type === 'skilled';
/** When the work is due: the end of the gig's day, or the day the organisation agreed to */
export const dueDate = (place: Pick<Place, 'due_at' | 'gig'>): Date | null => {
  if (place.due_at) return new Date(place.due_at);
  return place.gig?.date_start ? new Date(`${lagos(place.gig.date_start)}T23:59:59+01:00`) : null;
};

export type StateKey = 'gone' | 'left' | 'cancelled' | 'done' | 'approved' | 'confirm' | 'changed' | 'work' | 'changes' | 'late' | 'checking' | 'ralvo' | 'soon' | 'checkin' | 'here' | 'missed' | 'absent';
export type Turn = 'you' | 'them' | 'finished';
export interface PlaceState { key: StateKey; turn: Turn; step: 1 | 2 | 3 | 4 | 5; due: Date | null }

/** Works out where this place is, so every screen says the same thing. */
export const placeState = (place: Place, now = new Date()): PlaceState => {
  const { gig, work } = place;
  const due = dueDate(place);
  const say = (key: StateKey, turn: Turn, step: PlaceState['step'], when: Date | null = due): PlaceState => ({ key, turn, step, due: when });
  const skilled = needsWork(gig);
  if (place.certificate) return say('done', 'finished', 5);
  if (!gig) return say('gone', 'finished', 1);
  if (work?.status === 'approved' || place.attended) return say('approved', 'them', 4);
  if (place.status !== 'accepted') return say('left', 'finished', 1);
  if (gig.cancelled_at) return say('cancelled', 'finished', work ? 3 : 2);
  if (!place.confirmed_at && !place.checked_in_at && !work) return say('confirm', 'you', 1, place.confirm_by ? new Date(place.confirm_by) : null);
  if (work?.status === 'pending') return work.ralvo_at ? say('ralvo', 'them', 3) : say('checking', 'them', 3, addDays(work.submitted_at, 5));
  // A change is asked about while there is still time. Once it's late, or they're at the door, that comes first.
  if (skilled) {
    if (due && due < now && !place.more_time_asked_at) return say('late', 'you', 2);
    if (place.gig_change) return say('changed', 'you', 2);
    return say(work?.status === 'rejected' ? 'changes' : 'work', 'you', 2);
  }
  if (place.checked_in_at) return say('here', 'them', 3);
  if (place.attended === false) return say('absent', 'finished', 2);
  const door = checkInState(gig, now);
  if (door === 'over') return say('missed', 'them', 2);
  if (door === 'open') return say('checkin', 'you', 2);
  return place.gig_change ? say('changed', 'you', 2) : say('soon', 'them', 2);
};

/** The line under a gig in a list */
export const placeLine = (place: Place, state = placeState(place)): string => {
  const org = place.gig?.organizations?.name ?? 'the organisation';
  const when = state.due ? sayDay(state.due) : '';
  switch (state.key) {
    case 'gone': return 'This gig isn’t on Ralvo any more';
    case 'left': return place.left_why === 'no_answer' ? 'Your place was given back because you didn’t answer' : place.left_why === 'late' ? 'Your place was given to someone else' : 'You left this gig';
    case 'cancelled': return `${org} cancelled it`;
    case 'done': return 'Certificate ready';
    case 'approved': return `${org} said yes. Certificate coming`;
    case 'confirm': return when ? `Say if you’re still free by ${when}` : 'Say if you’re still free';
    case 'changed': return 'The gig changed. Is it still okay?';
    case 'work': return place.more_time_asked_at ? `You asked for more time, until ${sayDay(place.more_time_until)}` : state.due ? `Send by ${when}, ${daysLeft(state.due).toLowerCase()}` : 'Send your work when it’s ready';
    case 'changes': return state.due ? `Make the changes by ${when}` : 'Make the changes and send it again';
    case 'late': return `It was due ${when}. You can still send it`;
    case 'checking': return `Sent ${sayDay(place.work?.submitted_at)}. They answer by ${when}`;
    case 'ralvo': return 'They haven’t answered, so Ralvo is helping';
    case 'soon': return place.gig?.date_start ? `${sayDay(place.gig.date_start)}, ${gigClock(place.gig.date_start)}${isRemoteGig(place.gig) ? ', online' : ''}` : 'Date to agree';
    case 'checkin': return `${daysTo(place.gig!.date_start!) === 0 ? 'Today' : sayDay(place.gig!.date_start)}, ${gigClock(place.gig!.date_start)}`;
    case 'here': return `Checked in at ${gigClock(place.checked_in_at)}. They confirm you came`;
    case 'missed': return 'It’s over. Waiting for them to say who came';
    case 'absent': return 'They marked you as not there';
  }
};

/* Files keep their real name and size after the # of their address, so people see "Flyer.pdf", not "File 1" */
export interface FileInfo { url: string; name: string; size: string; image: boolean }
export const FILE_LIMIT = 25 * 1024 * 1024;
export const sayBytes = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(bytes >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
export const nameFile = (url: string, name: string, bytes: number) => `${url}#${new URLSearchParams({ name, size: String(bytes) })}`;
export const readFile = (address: string, i = 0): FileInfo => {
  const [url, hash = ''] = address.split('#');
  const about = new URLSearchParams(hash);
  const bytes = Number(about.get('size'));
  return { url, name: about.get('name') || `File ${i + 1}`, size: bytes > 0 ? sayBytes(bytes) : '', image: /\.(jpe?g|png|gif|webp)$/i.test(url) };
};
export const uploadWork = async (file: File, folder: string): Promise<string> => {
  if (file.size > FILE_LIMIT) throw new Error(`${file.name} is ${sayBytes(file.size)}. Keep each file under 25 MB, or add a link instead.`);
  const ending = file.name.includes('.') ? file.name.split('.').pop()!.replace(/[^a-z0-9]/gi, '').toLowerCase() : 'bin';
  const path = `${folder}/${crypto.randomUUID()}.${ending || 'bin'}`;
  const { error } = await supabase.storage.from('public-images').upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (error) throw new Broke(`${file.name} didn’t upload. Check your network and try again.`);
  return nameFile(supabase.storage.from('public-images').getPublicUrl(path).data.publicUrl, file.name, file.size);
};

/** People paste "drive.google.com/…" without the https. Returns nothing if it isn't a web address. */
export const cleanLink = (typed: string) => {
  const text = typed.trim();
  if (!text) return '';
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(full);
    return url.hostname.includes('.') && !/\s/.test(text) ? url.href : '';
  } catch {
    return '';
  }
};

/** Calls one of the gig rules in the database. Our own plain messages come back as they are. */
export const callRule = async (name: string, args: Record<string, unknown>) => {
  const { error } = await supabase.rpc(name, args);
  if (!error) return;
  if (error.code === 'P0001' || error.code === '42501') throw new Error(error.message);
  throw new Broke('That didn’t work. Check your network and try again.');
};

export const loadPlace = async (id: string) => {
  const { data, error } = await supabase.from('applications').select(PLACE_FIELDS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toPlace(data) : null;
};
export const loadVersions = async (workId: string): Promise<Version[]> =>
  ((await supabase.from('submission_versions').select('*').eq('submission_id', workId).order('version', { ascending: false })).data ?? []) as Version[];

export const LEFT_WHY: Record<string, string> = {
  no_time: 'I don’t have the time now', not_well: 'I’m not well', not_expected: 'It’s not what I expected', no_answers: 'They don’t answer me', unsafe: 'Something feels unsafe',
};
/** The same reasons, as the organisation reads them */
export const LEFT_SAID: Record<string, string> = {
  not_free: 'Wasn’t free any more', no_time: 'Doesn’t have the time now', not_well: 'Isn’t well', not_expected: 'It wasn’t what they expected', no_answers: 'Didn’t get answers to their messages', private: 'Kept the reason private', no_answer: 'Didn’t answer in 3 days', late: 'You gave their place to someone else',
};

export type OrgGroup = 'needs' | 'working' | 'finished';
export interface OrgView { group: OrgGroup; tag: string; look: '' | 'new' | 'good' | 'warn'; line: string; can: 'check' | 'time' | 'late' | 'open' | 'mark' | 'certificate' | null }

/** The same place, as the organisation sees it */
export const orgView = (place: Place, state = placeState(place), now = new Date()): OrgView => {
  const { due } = state;
  const say = (group: OrgGroup, tag: string, look: OrgView['look'], line: string, can: OrgView['can'] = null): OrgView => ({ group, tag, look, line, can });
  const sent = place.work ? `Sent ${sayDay(place.work.submitted_at)}` : '';
  // Work someone already sent can always be checked, even if they left or the gig was cancelled
  if (place.work?.status === 'pending') return say('needs', state.key === 'ralvo' ? 'Overdue' : 'New', state.key === 'ralvo' ? 'warn' : 'new', state.key === 'ralvo' ? `${sent}. Ralvo is helping, but you can still answer` : `${sent}. Answer by ${sayDay(addDays(place.work.submitted_at, 5))}`, 'check');
  if (place.more_time_asked_at && place.status === 'accepted' && !place.gig?.cancelled_at) return say('needs', 'More time', 'warn', `Wants until ${sayDay(place.more_time_until)}.${place.more_time_why ? ` “${place.more_time_why}”` : ''} If you don’t answer by ${sayDay(addDays(place.more_time_asked_at, 2))}, they get it`, 'time');
  switch (state.key) {
    case 'done': return say('finished', 'Finished', 'good', `Certificate given${place.hours ? `, ${place.hours} ${place.hours === 1 ? 'hour' : 'hours'}` : ''}`);
    case 'approved': return say('needs', 'Certificate', 'new', 'They’ve done their part. Give them their certificate', 'certificate');
    case 'left': return say('finished', 'Left', '', LEFT_SAID[place.left_why ?? ''] ?? 'Pulled out');
    case 'cancelled': return say('finished', 'Cancelled', '', 'You cancelled this gig');
    case 'confirm': return say('working', 'Asked', '', due ? `Has until ${sayDay(due)} to say yes` : 'Hasn’t said yes yet');
    case 'changed': return say('working', 'Asked', '', 'Hasn’t answered about your change yet');
    case 'work': return say('working', 'On track', '', due ? `Due ${sayDay(due)}, ${daysLeft(due, now).toLowerCase()}` : 'No deadline');
    case 'changes': return say('working', 'Fixing it', '', due ? `Making your changes, due ${sayDay(due)}` : 'Making your changes');
    case 'late': return due && addDays(due, 3) <= now ? say('needs', 'Late', 'warn', `It was due ${sayDay(due)}. You can wait, or give the place to someone else`, 'open') : say('working', 'Late', 'warn', `It was due ${sayDay(due)}. From ${sayDay(addDays(due!, 3))} you can give the place to someone else`, 'late');
    case 'soon': return say('working', 'Coming', '', 'Said yes');
    case 'checkin': return say('working', 'Coming', '', 'Hasn’t checked in yet');
    case 'here': return say('needs', 'Here', 'new', `Checked in at ${gigClock(place.checked_in_at)}. Confirm they came`, 'mark');
    case 'missed': return say('needs', 'Did they come?', 'warn', 'Didn’t check in. Say if they came', 'mark');
    case 'absent': return say('finished', 'Not there', '', 'You marked them as not there');
    default: return say('finished', 'Closed', '', '');
  }
};
