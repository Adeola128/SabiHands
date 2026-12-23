import React from 'react';

export const img = (name: string) => `/images/redesign/${name}.webp`;

const SPARE_PHOTOS = ['health', 'laptop', 'kids'];
const OLD_DEFAULT_COVER = '/images/hero_illustration.png';

/** The gig's own picture, or one of ours when it has none. */
export const gigPhoto = (own: string | null | undefined, spare = 0) =>
  own && own !== OLD_DEFAULT_COVER ? own : img(SPARE_PHOTOS[spare % SPARE_PHOTOS.length]);

/** True when the person has asked their device for less movement. */
export const prefersLessMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Calls `fn` once, the first time the element is well inside the screen. */
export const useSeen = (ref: React.RefObject<HTMLElement | null>, fn: () => void, threshold = 0.45) => {
  const saved = React.useRef(fn);
  React.useEffect(() => {
    saved.current = fn;
  });
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          watcher.disconnect();
          saved.current();
        }
      },
      { threshold },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [ref, threshold]);
};

/** How far the door opens as answers are completed: it only opens fully on success. */
export const doorOpen = (done: boolean[]) => (done.filter(Boolean).length / done.length) * 0.92;

/** Moves focus to the first answer with a problem. Returns true when there is one. */
export const focusFirstProblem = (form: HTMLFormElement, problems: Record<string, string>) => {
  const id = Object.keys(problems).find((key) => problems[key]);
  if (!id) return false;
  form.querySelector<HTMLElement>(`#${id}`)?.focus();
  return true;
};

/** A gig's cover inside the app. A gig without its own picture gets one of ours, always the same one for that gig. */
export const coverFor = (own: string | null | undefined, id: string | null | undefined = '') => {
  if (own && own !== OLD_DEFAULT_COVER) return own;
  const photos = [...SPARE_PHOTOS, 'friends', 'pair', 'women'];
  const sum = [...(id ?? '')].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return img(photos[sum % photos.length]);
};

/** A mint square with the first letter of a name, for people and organisations without a picture. */
export const letterMark = (name: string | null | undefined) => {
  const letter = ((name ?? '').trim().charAt(0) || 'R').toUpperCase().replace(/[<>&"]/g, 'R');
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#2BFFA0"/><text x="40" y="56" font-family="Archivo,Arial,sans-serif" font-weight="800" font-size="44" text-anchor="middle" fill="#0B1238">${letter}</text></svg>`,
  )}`;
};
