import { createClient } from '@supabase/supabase-js';
import { onExpired, onReport, watchedFetch } from './net';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'Missing Supabase credentials. Please ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set in your .env.local file.'
  );
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key',
  { global: { fetch: watchedFetch } }
);

/** A sign-in that ran out is renewed quietly. If it can't be, they're signed out here and asked to sign in again. */
onExpired(async () => {
  const { data, error } = await supabase.auth.refreshSession();
  if (data.session) return data.session.access_token;
  if (error && error.name !== 'AuthRetryableFetchError') {
    window.dispatchEvent(new Event('ralvo:expired'));
    await supabase.auth.signOut({ scope: 'local' });
  }
  return null;
});

// Sent on its own, so a problem while reporting a problem goes no further
onReport(async ({ kind, page, detail }) => {
  const { data } = await supabase.auth.getSession();
  const answer = await fetch(`${supabaseUrl}/rest/v1/rpc/report_problem`, {
    method: 'POST',
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${data.session?.access_token ?? supabaseAnonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, page, detail }),
  });
  return answer.ok;
});
