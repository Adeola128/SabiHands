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

/** The answers from the posting form that the database can only save after the "make it real" migration. */
export const extraGigFields = (form: { category: string; skills: string; volunteers: string }) => {
  const count = parseInt(form.volunteers, 10);
  return {
    category: form.category || null,
    skills_required: form.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
    volunteers_needed: count > 0 ? count : null,
  };
};
