import { supabase } from './supabase';

const ZONE = 'Africa/Lagos';
const HOUR = 60 * 60 * 1000;

interface GigDates {
  date_start?: string | null;
  date_end?: string | null;
}

/** When the gig finishes. A gig with a start but no end finishes at midnight in Nigeria. */
export const gigEnds = (gig: GigDates): Date | null => {
  if (gig.date_end) return new Date(gig.date_end);
  if (!gig.date_start) return null;
  const day = new Date(gig.date_start).toLocaleDateString('en-CA', { timeZone: ZONE });
  return new Date(`${day}T23:59:59+01:00`);
};

export const isOver = (gig: GigDates, now = new Date()) => {
  const ends = gigEnds(gig);
  return !!ends && ends < now;
};

export type CheckInState = 'no-date' | 'early' | 'open' | 'over';

/** Check-in opens an hour before the start and closes when the gig ends. The database keeps the same rule. */
export const checkInState = (gig: GigDates, now = new Date()): CheckInState => {
  if (!gig.date_start) return 'no-date';
  if (isOver(gig, now)) return 'over';
  return now.getTime() < new Date(gig.date_start).getTime() - HOUR ? 'early' : 'open';
};

export const gigDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString('en-GB', { timeZone: ZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(',', '')
    : 'Date to agree';

export const gigClock = (value?: string | null) =>
  value
    ? new Date(value).toLocaleTimeString('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' }).replace(':00', '').replace(/\s/g, '').toLowerCase()
    : '';

const lagosDay = (date: Date) => Date.parse(`${date.toLocaleDateString('en-CA', { timeZone: ZONE })}T00:00:00Z`);

export const postedAgo = (value?: string | null, now = new Date()) => {
  if (!value) return '';
  const days = Math.round((lagosDay(now) - lagosDay(new Date(value))) / (24 * HOUR));
  if (days <= 0) return 'Posted today';
  if (days === 1) return 'Posted yesterday';
  if (days < 14) return `Posted ${days} days ago`;
  if (days < 60) return `Posted ${Math.floor(days / 7)} weeks ago`;
  return `Posted ${Math.floor(days / 30)} months ago`;
};

export const isRemoteGig = (gig: { location?: string | null }) => gig.location?.trim().toLowerCase() === 'remote';

/** How many places are taken on each gig. Null when we could not find out, so nothing is shown. */
export const getPlaces = async (ids: string[]): Promise<Record<string, number> | null> => {
  if (!ids.length) return {};
  const { data, error } = await supabase.rpc('gig_places', { gig_ids: ids });
  if (error || !Array.isArray(data)) return null;
  return Object.fromEntries(data.map((row: { gig_id: string; taken: number }) => [row.gig_id, row.taken]));
};

/** "3 of 10 places left", or nothing when we do not know. */
export const placesLeft = (needed?: number | null, taken?: number | null) => {
  if (!needed || taken === null || taken === undefined) return '';
  const left = Math.max(0, needed - taken);
  return left === 0 ? 'All places taken' : `${left} of ${needed} ${needed === 1 ? 'place' : 'places'} left`;
};

/** True when the database does not have a column yet, because a migration has not been run. */
export const isMissingColumn = (error: { code?: string } | null) => error?.code === 'PGRST204' || error?.code === '42703';

/** What "done" means and the files volunteers need. Only gigs that end with work handed in have them. */
export const briefFields = (form: { type: string; doneWhen: string[]; briefFiles: string[] }) => ({
  done_when: form.type === 'skilled' ? form.doneWhen.map((one) => one.trim()).filter(Boolean) : [],
  brief_files: form.type === 'skilled' ? form.briefFiles : [],
});

/** The day someone picked, checked before a gig goes live. Says what is wrong, or nothing when it's fine. */
export const dateProblem = (form: { date: string; time: string; type: string }, now = new Date()): string => {
  if (!form.date) return form.type === 'skilled' ? 'Choose the day the work is due.' : 'Choose the day of the gig.';
  const today = lagosDay(now);
  const day = Date.parse(`${form.date}T00:00:00Z`);
  if (!(day >= today)) return `${gigDate(`${form.date}T12:00:00`)} has passed. Choose a day that is still coming.`;
  if (day > today + 730 * 24 * HOUR) return 'That is more than 2 years away. Check the year.';
  if (day === today && form.type !== 'skilled' && new Date(`${form.date}T${form.time || '09:00'}:00`) <= now) return `${form.time ? 'That time' : '9am'} has passed today. Choose a later time or another day.`;
  return '';
};

export type Repeat = 'no' | 'week' | 'two' | 'month';
/** Every date of a gig that repeats, the first one included. The 31st becomes the last day of a shorter month. */
export const repeatDates = (first: Date, repeat: Repeat, times: number): Date[] =>
  Array.from({ length: repeat === 'no' ? 1 : Math.min(12, Math.max(1, times || 1)) }, (_, i) => {
    const next = new Date(first);
    if (repeat === 'month') {
      next.setDate(1);
      next.setMonth(first.getMonth() + i);
      next.setDate(Math.min(first.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
    } else next.setDate(first.getDate() + i * (repeat === 'two' ? 14 : 7));
    return next;
  });

/** Lists show a repeating gig once, on its next date, and say how many more dates there are. */
export const nextOfEach = <T extends { id: string; series_id?: string | null; date_start?: string | null }>(gigs: T[]): (T & { more_dates?: number })[] => {
  const when = (gig: T) => (gig.date_start ? Date.parse(gig.date_start) : Infinity);
  const groups = new Map<string, T[]>();
  gigs.forEach((gig) => { if (gig.series_id) groups.set(gig.series_id, [...(groups.get(gig.series_id) ?? []), gig]); });
  const shown = new Map([...groups].map(([id, all]) => [id, all.reduce((a, b) => (when(b) < when(a) ? b : a))]));
  return gigs.filter((gig) => !gig.series_id || shown.get(gig.series_id) === gig).map((gig) => (gig.series_id && groups.get(gig.series_id)!.length > 1 ? { ...gig, more_dates: groups.get(gig.series_id)!.length - 1 } : gig));
};

/** The answers from the posting form that the database can only save after the "make it real" migration. */
export const extraGigFields = (form: { category: string; skills: string; volunteers: string; withChildren?: boolean }) => {
  const count = parseInt(form.volunteers, 10);
  return {
    category: form.category || null,
    skills_required: form.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
    volunteers_needed: count > 0 ? count : null,
    with_children: !!form.withChildren,
  };
};
