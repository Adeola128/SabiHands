/** Each check returns a plain-words problem, or '' when the answer is fine. */
export const checkName = (value: string) => (value.trim() ? '' : 'Enter your full name.');

export const checkOrgName = (value: string) => (value.trim() ? '' : 'Enter your organisation’s name.');

export const checkEmail = (value: string) => {
  const email = value.trim();
  if (!email) return 'Enter your email address.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? '' : 'Enter a full email address, like you@email.com.';
};

export const checkNewPassword = (value: string) => {
  if (!value) return 'Enter a password.';
  return value.length < 8 ? `Use at least 8 characters. You have ${value.length}.` : '';
};

export const checkPassword = (value: string) => (value ? '' : 'Enter your password.');

export const cleanCode = (value: string) => value.replace(/\D/g, '');

export const checkCode = (value: string) => {
  if (!value.trim()) return 'Enter the code from your email.';
  return /^\d{6}$/.test(cleanCode(value)) ? '' : 'Enter all 6 digits.';
};

const SLIPS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
};

/** Spots common typing slips: ade@gmial.com gives ade@gmail.com. */
export const suggestEmail = (value: string) => {
  const [name, domain] = value.trim().toLowerCase().split('@');
  const better = SLIPS[domain];
  return name && better ? `${name}@${better}` : '';
};

/** Turns the messages we expect from the server into plain words. */
export const plainError = (error: unknown) => {
  const { message = '', status } = (error ?? {}) as { message?: string; status?: number };
  if (/invalid login credentials/i.test(message)) return 'That email and password don’t match. Check them, or reset your password.';
  if (/banned/i.test(message)) return 'This account is suspended. Write to us from the contact page if you think that’s a mistake.';
  if (status === 429 || /rate limit|security purposes/i.test(message)) return 'Too many tries. Wait a minute, then try again.';
  if (/expired|invalid.*(token|otp)|(token|otp).*invalid/i.test(message)) return 'That code is wrong or has expired. Check it, or send a new one.';
  if (/different from the old/i.test(message)) return 'Choose a password you haven’t used here before.';
  if (/failed to fetch|network/i.test(message)) return 'We couldn’t reach Ralvo. Check your connection and try again.';
  return message || 'Something went wrong. Try again.';
};
