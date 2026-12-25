import { useSyncExternalStore } from 'react';

/**
 * Every request to the database goes through `watchedFetch`, so one place knows when something didn't load.
 * PageGate uses it to say so, instead of letting a page show zeros or "nothing here".
 */
export type Trouble = 'offline' | 'slow' | 'broken';
interface Page { key: string; loading: Set<symbol>; failed: Map<string, Trouble>; settled: boolean; touched: boolean; since: number }
interface View { trouble: Trouble | null; stale: Trouble | null; waiting: boolean; online: boolean }

const READ_LIMIT = 20000;
const WRITE_LIMIT = 45000;
const SLOW_AFTER = 8000;
const SETTLE = 300;
const MAYBE = 1500; // a network blip is tried again by itself, so give it a moment before saying anything

const fresh = (key: string): Page => ({ key, loading: new Set(), failed: new Map(), settled: false, touched: false, since: Date.now() });
let page = fresh('');
let stale: Trouble | null = null;
let shown: View = { trouble: null, stale: null, waiting: false, online: typeof navigator === 'undefined' || navigator.onLine !== false };
const listeners = new Set<() => void>();
const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

const tell = () => {
  const next: View = {
    trouble: [...page.failed.values()][0] ?? null,
    stale,
    waiting: page.loading.size > 0 && !page.settled && Date.now() - page.since > SLOW_AFTER,
    online: isOnline(),
  };
  if (next.trouble === shown.trouble && next.stale === shown.stale && next.waiting === shown.waiting && next.online === shown.online) return;
  shown = next;
  listeners.forEach((run) => run());
};
// A page can open while React is drawing, so listeners hear about it just after
const tellSoon = () => void Promise.resolve().then(tell);

/** Called while a page is drawn, before any of its requests start. The same key does nothing. */
export const openPage = (key: string) => {
  if (page.key === key) return;
  page = fresh(key);
  stale = null;
  tellSoon();
  setTimeout(tell, SLOW_AFTER + 100);
};
/** The page is on screen. If it asks for nothing, it counts as loaded, so a later failure won't replace it. */
export const pageReady = (key: string) => {
  setTimeout(() => {
    if (page.key === key && !page.loading.size && !page.failed.size) page.settled = true;
  }, MAYBE);
};
export const dismissStale = () => { stale = null; tell(); };
export const useNet = () => useSyncExternalStore((run) => { listeners.add(run); return () => { listeners.delete(run); }; }, () => shown, () => shown);

if (typeof window !== 'undefined') {
  window.addEventListener('online', tell);
  window.addEventListener('offline', tell);
  // Once they are typing, a page is never swapped for a message
  window.addEventListener('input', () => { page.touched = true; }, true);
}

/* Problems are kept for HQ. Nothing personal: no names, no words typed, no ids. */
type Report = { kind: string; page: string; detail: string };
let send: ((report: Report) => Promise<boolean>) | null = null;
const told = new Map<string, number>();
const queue: Report[] = [];
export const onReport = (how: typeof send) => { send = how; };
export const clean = (text: string) =>
  text
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ':email')
    .replace(/https?:\/\/\S+/g, (url) => url.replace(/[?#].*$/, ''))
    .replace(/(["'(=])[^"')]{0,200}(["')])/g, '$1…$2')
    .replace(/\d{6,}/g, ':number')
    .slice(0, 300);
const flush = async () => {
  while (send && queue.length && isOnline()) {
    const next = queue.shift()!;
    if (!(await send(next).catch(() => false))) return;
  }
};
/** Addresses hold names (a volunteer's public page), so only their shape is kept */
export const pageShape = (path: string) =>
  clean(path.replace(/^(\/(?:volunteer|org|organization|gig|verify|skills|locations))\/[^/]+/, '$1/:name'));
let last: { detail: string; at: number } | null = null;
/** What went wrong most recently, so a message to Ralvo can carry it. Already free of names and typed words. */
export const lastTrouble = () => (last && Date.now() - last.at < 600000 ? last.detail : '');
export const report = (kind: 'crash' | 'request' | 'update', detail: string) => {
  last = { detail: clean(detail), at: Date.now() };
  const one = { kind, page: pageShape(window.location.pathname), detail: clean(detail) };
  const key = Object.values(one).join('|');
  if (told.size > 20 || (told.get(key) ?? 0) > Date.now() - 600000) return;
  told.set(key, Date.now());
  queue.push(one);
  void flush();
};
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flush());
  window.addEventListener('unhandledrejection', ({ reason }) => {
    // Lost networks and stopped requests are not faults in Ralvo
    if (reason instanceof Error && !/fetch|network|abort|load failed/i.test(`${reason.name} ${reason.message}`)) report('crash', `${reason.name}: ${reason.message}`);
  });
}

/* Signing in again without losing the page */
let renew: (() => Promise<string | null>) | null = null;
let renewing: Promise<string | null> | null = null;
export const onExpired = (how: typeof renew) => { renew = how; };
const newToken = () => (renewing ??= (renew ? renew() : Promise.resolve(null)).finally(() => { renewing = null; }));

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
class TooSlow extends TypeError {
  // This name stops the database library from trying three more times, which would keep people waiting over a minute
  name = 'AbortError';
  constructor() { super('Failed to fetch: it took too long'); }
}

const once = async (input: RequestInfo | URL, init: RequestInit, limit: number) => {
  const stop = new AbortController();
  const theirs = init.signal;
  const pass = () => stop.abort(theirs?.reason);
  if (theirs?.aborted) pass();
  theirs?.addEventListener('abort', pass);
  let late = false;
  const timer = setTimeout(() => { late = true; stop.abort(); }, limit);
  try {
    return await fetch(input, { ...init, signal: stop.signal });
  } catch (error) {
    throw late ? new TooSlow() : error;
  } finally {
    clearTimeout(timer);
    theirs?.removeEventListener('abort', pass);
  }
};

export const watchedFetch: typeof fetch = async (input, init = {}) => {
  const url = String(input instanceof Request ? input.url : input);
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  const extra = headers.has('x-extra'); // something small the page can do without, like the dot on the bell
  headers.delete('x-extra');
  init = { ...init, headers };
  if (!url.includes('/rest/v1/')) {
    const files = url.includes('/storage/');
    try {
      const answer = await once(input, init, files || url.includes('/functions/') ? 180000 : READ_LIMIT);
      if (files && !answer.ok) last = { detail: `File: ${answer.status}`, at: Date.now() };
      return answer;
    } catch (error) {
      if (files) last = { detail: `File: ${error instanceof TooSlow ? 'no answer in time' : 'no connection'}`, at: Date.now() };
      throw error;
    }
  }

  const read = method === 'GET' || method === 'HEAD';
  const mine = page;
  const ticket = Symbol(url);
  const watched = read && !extra;
  const name = url.split('/rest/v1/')[1].split('?')[0];
  if (watched) mine.loading.add(ticket);

  const failed = (trouble: Trouble, now: boolean) => {
    if (!watched || mine !== page) return;
    if (mine.settled || mine.touched) { stale = trouble; tell(); return; }
    mine.failed.set(url, trouble);
    if (now) tell();
    else setTimeout(tell, MAYBE);
  };
  const limit = read ? READ_LIMIT : WRITE_LIMIT;
  try {
    let answer = await once(input, init, limit);
    if (read && answer.status >= 500) {
      await pause(600);
      answer = await once(input, init, limit);
    }
    if (answer.status === 401 && headers.get('authorization')?.split('.').length === 3) {
      const token = await newToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
        answer = await once(input, { ...init, headers }, limit);
      }
    }
    // Still refused for someone who is signed in: say so, never show it as nothing there
    const refused = answer.status === 401 && headers.get('authorization')?.split('.').length === 3;
    if (answer.status >= 500 || answer.status === 429 || answer.status === 408 || refused) failed('broken', true);
    else {
      mine.failed.delete(url);
      if (mine === page) tell();
    }
    // "No rows" (406) and rules that people run into are normal. The rest is a fault someone should hear about.
    if (answer.status >= 500 || [400, 404].includes(answer.status)) {
      const why = await answer.clone().json().catch(() => ({}));
      if (why?.code !== 'P0001' && !name.startsWith('rpc/report_problem')) report('request', `${method} ${name}: ${answer.status} ${why?.code ?? ''} ${why?.message ?? ''}`);
    }
    return answer;
  } catch (error) {
    if (error instanceof TooSlow || (error as Error)?.name !== 'AbortError') {
      failed(!isOnline() ? 'offline' : error instanceof TooSlow ? 'slow' : 'broken', !isOnline() || error instanceof TooSlow);
    }
    if ((error as Error)?.name !== 'AbortError' || error instanceof TooSlow) last = { detail: `${method} ${name}: ${error instanceof TooSlow ? 'no answer in time' : 'no connection'}`, at: Date.now() };
    throw error;
  } finally {
    if (watched) {
      mine.loading.delete(ticket);
      setTimeout(() => {
        if (!mine.loading.size && !mine.failed.size) mine.settled = true;
        if (mine === page) tell();
      }, SETTLE);
    }
  }
};
