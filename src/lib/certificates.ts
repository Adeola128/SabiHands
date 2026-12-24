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

/** Looks a certificate up by its code. Returns null when there is no such certificate. */
export const findCertificate = async (code: string): Promise<VerifiedCertificate | null> => {
  const { data, error } = await supabase.rpc('check_certificate', { code }, { get: true });
  if (error) throw error;
  if (!data) return null;
  return {
    name: data.name || 'Volunteer',
    gig: data.gig || 'Verified Gig',
    org: data.org || 'Verified Organization',
    date: data.issued_at ? new Date(data.issued_at).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' }) : 'Recently',
    code: data.code || code,
    cancelled: !!data.cancelled,
  };
};
