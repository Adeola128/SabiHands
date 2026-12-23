import { supabase } from './supabase';

export interface PublicGig {
  id: string;
  slug: string | null;
  title: string;
  location: string | null;
  date_start: string | null;
  date_end?: string | null;
  hours_required: number | null;
  image_url: string | null;
  volunteers_needed?: number | null;
  organizations: { name: string; verification_status: string | null } | null;
}

/** The newest open gigs, from verified organisations only. */
export const getLatestGigs = async (limit = 3): Promise<PublicGig[]> => {
  const { data, error } = await supabase
    .from('gigs')
    .select('*, organizations!inner(name, verification_status)')
    .eq('status', 'published')
    .eq('organizations.verification_status', 'verified')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as unknown as PublicGig[];
};

export const isRemote = (gig: PublicGig) => gig.location?.trim().toLowerCase() === 'remote';

export const gigDay = (gig: PublicGig) =>
  gig.date_start
    ? new Date(gig.date_start)
        .toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short' })
        .replace(',', '')
    : 'Date to agree';

export const gigTime = (gig: PublicGig) => {
  const parts: string[] = [];
  if (gig.date_start) {
    parts.push(
      `From ${new Date(gig.date_start)
        .toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit', hour12: true })
        .replace(':00', '')
        .replace(' ', '')}`,
    );
  }
  if (gig.hours_required) parts.push(`${gig.hours_required} hour${gig.hours_required === 1 ? '' : 's'}`);
  return parts.join(', ');
};

/** True once a gig's last day has passed. */
export const hasEnded = (gig: { date_end?: string | null }) => !!gig.date_end && new Date(gig.date_end) < new Date();
