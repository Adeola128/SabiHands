/** Ralvo itself failed, not the person. Only these offer to call the team. */
export class Broke extends Error {}

/** Turns any failure into words a person can use. Our own messages pass through; the server's technical ones don't. */
export const plain = (error: unknown, otherwise = 'That didn’t work. Try again.') => {
  const { message = '', code, name = '' } = (error ?? {}) as { message?: string; code?: string; name?: string };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You’re offline. Try again when your data is back.';
  if (/took too long/i.test(message)) return 'That took too long. Your network may be weak. Try again.';
  if (/failed to fetch|networkerror|load failed/i.test(message)) return 'We couldn’t reach Ralvo. Check your network and try again.';
  if (/jwt|session missing/i.test(message)) return 'You’ve been signed out. Sign in again to carry on.';
  if (/blocked/i.test(message)) return 'You can’t message this person.';
  if (/rate limit/i.test(message)) return 'You’ve done that a lot today. Try again tomorrow.';
  if (code === 'P0001') return message;
  if (code || /Storage|Postgrest|Functions/.test(name)) return otherwise;
  return error instanceof Error && error.constructor === Error && message ? message : otherwise;
};

/** The same words as an error, marked when the fault is ours and not the person's */
export const asError = (error: unknown, otherwise?: string): Error => {
  if (error instanceof Broke) return error;
  const { message = '', code } = (error ?? {}) as { message?: string; code?: string };
  const theirs = code === 'P0001' || /blocked|rate limit|jwt|session missing/i.test(message) || (typeof navigator !== 'undefined' && navigator.onLine === false) || (error instanceof Error && error.constructor === Error && !code);
  return new (theirs ? Error : Broke)(plain(error, otherwise));
};
