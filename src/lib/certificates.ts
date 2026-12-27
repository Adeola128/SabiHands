import { supabase } from './supabase';

export interface VerifiedCertificate {
  name: string;
  gig: string;
  org: string;
  date: string;
  code: string;
  /** Ralvo cancelled it, so it proves nothing any more */
  cancelled: boolean;
  hours: number | null;
  /** How the organisation knows the work was done */
  how: string;
}

const day = (value?: string | null) => (value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'long', year: 'numeric' }) : '');
const howConfirmed = (data: { org?: string; checked_in_at?: string | null; confirmed_at?: string | null; sent_work?: boolean | null }) => {
  const org = data.org || 'The organisation';
  if (data.sent_work) return `They sent their work on Ralvo and ${org} approved it${data.confirmed_at ? ` on ${day(data.confirmed_at)}` : ''}.`;
  if (data.checked_in_at) return `They checked in on Ralvo on ${day(data.checked_in_at)}, and ${org} confirmed they came.`;
  return data.confirmed_at ? `${org} confirmed they came, on ${day(data.confirmed_at)}.` : '';
};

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
    hours: data.hours ?? null,
    how: howConfirmed(data),
  };
};
