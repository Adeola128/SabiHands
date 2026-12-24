/** Visit counting (PostHog). It loads after the page is up, and only where a key is set, so nobody waits for it. */
type Counter = typeof import('posthog-js').default;
let counter: Promise<Counter> | null = null;

const start = () =>
  (counter ??= import('posthog-js').then(({ default: posthog }) => {
    posthog.init(import.meta.env.VITE_POSTHOG_KEY, { api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com' });
    return posthog;
  }));

export const countVisits = () => {
  if (!import.meta.env.VITE_POSTHOG_KEY) return;
  const later = () => setTimeout(() => void start().catch(() => { counter = null; }), 3000);
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
};
export const withCounter = (use: (posthog: Counter) => void) => {
  if (import.meta.env.VITE_POSTHOG_KEY) void start().then(use, () => { counter = null; });
};
