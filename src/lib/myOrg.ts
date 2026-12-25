import { supabase } from './supabase';

/**
 * The organisation of the person who is signed in, private details included.
 * Nobody can read another organisation's email, phone or CAC number, so its own pages ask here.
 * Sent as a read, so a page that can't load says so instead of showing an empty form.
 */
export const myOrganisation = async (): Promise<{ data: any | null; error: { message: string; code?: string } | null }> => {
  const { data, error } = await supabase.rpc('my_organisation', {}, { get: true });
  return { data: data ?? null, error };
};
