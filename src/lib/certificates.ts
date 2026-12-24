import { supabase } from './supabase';

export interface VerifiedCertificate {
  name: string;
  gig: string;
  org: string;
  date: string;
  code: string;
  /** Ralvo cancelled it, so it proves nothing any more */
  cancelled: boolean;
}

const first = <T,>(value: T | T[] | null | undefined): T | null =>
  Array.isArray(value) ? (value[0] ?? null) : (value ?? null);

/** Looks a certificate up by its code. Returns null when there is no such certificate. */
export const findCertificate = async (code: string): Promise<VerifiedCertificate | null> => {
  const { data, error } = await supabase
    .from('certificates')
    .select(`
      *,
      gigs(title, type, organizations(name))
    `)
    .eq('verification_code', code.trim().toUpperCase())
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  let name = data.recipient_name;
  if (!name && data.volunteer_id) {
    const { data: profile } = await supabase
      .from('volunteer_profiles')
      .select('full_name')
      .eq('user_id', data.volunteer_id)
      .maybeSingle();
    name = profile?.full_name;
  }

  const gig = first<any>(data.gigs);
  const org = first<any>(gig?.organizations);
  const issued = data.issued_at || data.created_at;

  return {
    name: name || 'Volunteer',
    gig: gig?.title || 'Verified Gig',
    org: org?.name || 'Verified Organization',
    date: issued ? new Date(issued).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' }) : 'Recently',
    code: data.verification_code || code,
    cancelled: !!data.revoked_at,
  };
};
