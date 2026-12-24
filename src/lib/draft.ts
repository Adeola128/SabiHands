import { useCallback, useEffect, useRef } from 'react';

const START = 'ralvo:draft:';
const read = (key: string) => { try { return JSON.parse(localStorage.getItem(START + key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(START + key);
    else localStorage.setItem(START + key, JSON.stringify(value));
  } catch { /* storage is full or off: the words are still on screen */ }
};
/** Signing out on a shared phone takes the drafts with it */
export const forgetDrafts = () => {
  try { Object.keys(localStorage).filter((key) => key.startsWith(START) || key.startsWith('ralvo:gig:')).forEach((key) => localStorage.removeItem(key)); } catch { /* nothing kept */ }
};

/**
 * Keeps what someone is typing on their device until it is sent.
 * `key` is null until we know whose it is and the page has loaded. `value` is null when there is nothing worth keeping.
 */
export const useDraft = <T,>(key: string | null, value: T | null, put: (kept: T) => void) => {
  const ready = useRef<string | null>(null);
  const putRef = useRef(put);
  putRef.current = put;
  const text = JSON.stringify(value);
  useEffect(() => {
    if (!key) return;
    if (ready.current !== key) {
      ready.current = key;
      const kept = read(key) as T | null;
      if (kept !== null) { putRef.current(kept); return; }
    }
    write(key, JSON.parse(text));
  }, [key, text]);
  return useCallback(() => { if (key) write(key, null); }, [key]);
};
