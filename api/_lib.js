// Shared by the pages and pictures the server makes. Files that start with _ are not addresses.
export const SITE = 'https://www.ralvo.com.ng';
const URL_ = process.env.VITE_SUPABASE_URL || '';
const KEY = process.env.VITE_SUPABASE_ANON_KEY || '';

/** Asks the database as a stranger, so nothing private can end up in a page */
export const ask = async (path) => {
  const answer = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(6000) });
  if (!answer.ok) throw new Error(`Database said ${answer.status}`);
  const text = await answer.text();
  return text ? JSON.parse(text) : null;
};
export const enc = encodeURIComponent;
export const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const cut = (text, most) => { const t = String(text ?? '').replace(/\s+/g, ' ').trim(); return t.length <= most ? t : `${t.slice(0, most - 1).replace(/\s+\S*$/, '')}…`; };
export const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
export const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const inState = (state) => (!state ? '' : state === 'Abuja' ? 'Abuja' : `${state} State`);
export const isId = (text) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text);
/** Only pictures people uploaded to Ralvo */
export const ownPicture = (url) => (typeof url === 'string' && URL_ && url.startsWith(`${URL_}/storage/v1/object/public/`) ? url : null);
