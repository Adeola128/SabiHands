const KEY = 'ralvo:next';

/** Remembers the page someone was on when we had to ask them to sign in */
export const saveNext = (path: string, expired = false) => {
  try { sessionStorage.setItem(KEY, JSON.stringify({ path, expired })); } catch { /* they land on Home instead */ }
};
export const peekNext = (): { path: string; expired: boolean } | null => {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; }
};
export const dropNext = () => { try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ } };

/** The page to go back to, only if it belongs to this kind of account */
export const takeNext = (role?: string | null): string | null => {
  const next = peekNext();
  dropNext();
  const path = next?.path ?? '';
  if (!/^\/(dashboard|hq)(\/|\?|$)/.test(path) || path === '/dashboard') return null;
  if (path.startsWith('/hq')) return role === 'admin' ? path : null;
  if (path.startsWith('/dashboard/org')) return role === 'organization' ? path : null;
  if (path.startsWith('/dashboard/volunteer')) return role === 'volunteer' ? path : null;
  return path;
};
