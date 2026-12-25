/**
 * Every email Ralvo sends, in one place.
 *
 * Plain TypeScript with no Deno imports, so the same code runs in the Edge Functions,
 * in the tests and in scripts/preview-emails.mjs.
 *
 * Rules the layout keeps:
 *  - tables and inline styles, because Outlook and Gmail ignore most other CSS
 *  - words are always real text, so an email still works with pictures switched off
 *  - every value from the database goes through esc()
 *  - one main button per email
 */

const SITE = 'https://www.ralvo.com.ng';
const PICS = `${SITE}/email`;

const NAVY = '#0B1238';
const MINT = '#2BFFA0';
const PALE = '#F0FFF8';
const PAGE = '#E6F0EC';
const LINE = '#D6E8DF';
const SOFT = '#4B5273';

const HEAD = "font-family:Archivo,'Arial Black',Arial,Helvetica,sans-serif;font-weight:900;font-stretch:112%;";
const TEXT = 'font-family:Archivo,Arial,Helvetica,sans-serif;';

export interface Email {
  subject: string;
  html: string;
}

type Pic =
  | 'confirm' | 'reset' | 'signin' | 'welcome' | 'profile' | 'newgig' | 'weekly' | 'invited' | 'accepted'
  | 'firstgig' | 'proof' | 'comeback' | 'verify' | 'postgig' | 'hands' | 'news'
  | 'reminder' | 'approved' | 'certificate' | 'applicant' | 'submission' | 'ended' | 'orgverified' | 'team';

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Subjects are plain text, so they only need line breaks removed. */
const line = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

export function firstName(fullName?: string | null): string {
  const name = line(fullName).split(' ')[0];
  return name && !/^(volunteer|user)$/i.test(name) ? name : '';
}

const comma = (name: string) => (name ? `, ${esc(name)}` : '');

function shorten(value: unknown, max: number): string {
  const text = line(value);
  return text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}...`;
}

export function niceDate(value?: string | null, withTime = false): string {
  if (!value) return '';
  const date = new Date(value);
  if (isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' });
  if (!withTime) return day;
  const time = date
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' })
    .replace(':00', '')
    .replace(/\s/g, '')
    .toLowerCase();
  return `${day}, ${time}`;
}

/** Curly apostrophes in the words, leaving links and styles alone. */
const curly = (html: string) => `>${html}<`.replace(/>[^<]*</g, (words) => words.replace(/'|&#39;/g, '\u2019')).slice(1, -1);

/* ------------------------------------------------------------------ blocks */

const p = (html: string, top = 0) =>
  `<p style="margin:${top}px 0 0;${TEXT}font-size:17px;line-height:27px;color:${NAVY};">${html}</p>`;

const small = (html: string, top = 20) =>
  `<p style="margin:${top}px 0 0;${TEXT}font-size:15px;line-height:23px;color:${SOFT};">${html}</p>`;

const button = (label: string, url: string) => `
<table role="presentation" class="btn" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;">
  <tr><td align="center" bgcolor="${MINT}" style="background-color:${MINT};border-radius:16px;">
    <a href="${esc(url)}" style="display:block;padding:18px 32px;${TEXT}font-size:18px;line-height:22px;font-weight:800;color:${NAVY};text-decoration:none;">${label}</a>
  </td></tr>
</table>`;

/** Label and value rows. Rows with no value are left out, so nothing ever says "TBD". */
const facts = (rows: Array<[string, unknown]>, title?: string) => {
  const kept = rows.filter(([, value]) => line(value));
  if (!kept.length && !title) return '';
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;">
  <tr><td bgcolor="${PALE}" style="background-color:${PALE};border:1px solid ${LINE};border-radius:22px;padding:24px 26px;">
    ${title ? `<p style="margin:0;${HEAD}font-size:23px;line-height:27px;letter-spacing:-0.6px;color:${NAVY};">${title}</p>` : ''}
    ${kept.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${title ? ' style="margin-top:14px;"' : ''}>
    ${kept.map(([label, value], i) => `<tr>
      <td width="96" valign="top" style="${i || title ? `border-top:1px solid ${LINE};` : ''}padding:11px 12px 11px 0;${TEXT}font-size:15px;line-height:22px;color:${SOFT};">${label}</td>
      <td valign="top" style="${i || title ? `border-top:1px solid ${LINE};` : ''}padding:11px 0;${TEXT}font-size:16px;line-height:22px;font-weight:700;color:${NAVY};">${esc(value)}</td>
    </tr>`).join('')}</table>` : ''}
  </td></tr>
</table>`;
};

const note = (title: string, html: string) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;">
  <tr><td bgcolor="#FFF1EE" style="background-color:#FFF1EE;border-radius:22px;padding:22px 26px;">
    <p style="margin:0;${TEXT}font-size:16px;line-height:22px;font-weight:800;color:${NAVY};">${title}</p>
    <p style="margin:6px 0 0;${TEXT}font-size:16px;line-height:25px;color:${NAVY};">${html}</p>
  </td></tr>
</table>`;

const steps = (items: Array<[string, string]>) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;">
  ${items.map(([title, text], i) => `<tr>
    <td width="54" valign="top" style="padding-top:18px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="38" height="38" align="center" bgcolor="${NAVY}" style="background-color:${NAVY};border-radius:12px;${HEAD}font-size:18px;line-height:38px;color:${MINT};">${i + 1}</td></tr></table></td>
    <td valign="top" style="padding-top:18px;"><p style="margin:0;${TEXT}font-size:17px;line-height:22px;font-weight:800;color:${NAVY};">${title}</p><p style="margin:3px 0 0;${TEXT}font-size:16px;line-height:24px;color:${SOFT};">${text}</p></td>
  </tr>`).join('')}
</table>`;

interface Layout {
  subject: string;
  /** The grey line shown beside the subject in the inbox. */
  preview: string;
  headline: string;
  pic?: Pic;
  alt?: string;
  tone?: 'mint' | 'navy';
  /** Shown on the coloured top, under the headline. */
  code?: string;
  body: string;
  why: string;
}

function layout(o: Layout): Email {
  const navy = o.tone === 'navy';
  const bg = navy ? NAVY : MINT;
  const ink = navy ? '#FFFFFF' : NAVY;
  const code = o.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;"><tr><td align="center" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:22px;padding:22px 10px 24px;">
        <p class="code" style="margin:0;${HEAD}font-size:54px;line-height:58px;letter-spacing:9px;color:${NAVY};padding-left:9px;">${esc(o.code)}</p>
      </td></tr></table>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(o.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..900&display=swap" rel="stylesheet">
<!--[if mso]><style>*{font-family:Arial,sans-serif !important}</style><![endif]-->
<style>
:root{color-scheme:light only}
body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table{border-collapse:separate;mso-table-lspace:0;mso-table-rspace:0}
img{border:0;display:block;outline:none;text-decoration:none}
@media (max-width:620px){
.wrap{padding:0!important}
.card{border-radius:0!important}
.pad{padding-left:24px!important;padding-right:24px!important}
.h{font-size:40px!important;line-height:41px!important}
.code{font-size:44px!important;letter-spacing:6px!important}
.btn,.btn td,.btn a{width:100%!important;box-sizing:border-box!important}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(o.preview)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE}" style="background-color:${PAGE};">
<tr><td class="wrap" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:600px;background-color:#FFFFFF;border-radius:30px;overflow:hidden;">
<tr><td class="pad" bgcolor="${bg}" style="background-color:${bg};padding:34px 44px ${o.pic ? 26 : 44}px;">
  <a href="${SITE}" style="text-decoration:none;"><img src="${PICS}/logo-${navy ? 'light' : 'navy'}.png" width="106" height="30" alt="Ralvo" style="width:106px;height:30px;${HEAD}font-size:24px;line-height:30px;color:${ink};"></a>
  <h1 class="h" style="margin:34px 0 0;${HEAD}font-size:52px;line-height:52px;letter-spacing:-1.8px;color:${ink};">${curly(o.headline)}</h1>
  ${code}
</td></tr>
${o.pic ? `<tr><td bgcolor="${bg}" style="background-color:${bg};line-height:0;font-size:0;"><img src="${PICS}/${o.pic}.jpg" width="600" alt="${esc(o.alt ?? '')}" style="width:100%;max-width:600px;height:auto;"></td></tr>` : ''}
<tr><td class="pad" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:38px 44px 46px;">
  ${curly(o.body)}
</td></tr>
<tr><td class="pad" bgcolor="${NAVY}" style="background-color:${NAVY};padding:32px 44px 36px;">
  <img src="${PICS}/logo-light.png" width="85" height="24" alt="Ralvo" style="width:85px;height:24px;${HEAD}font-size:19px;line-height:24px;color:#FFFFFF;">
  <p style="margin:18px 0 0;${TEXT}font-size:14px;line-height:21px;color:#C3C9E3;">${curly(o.why)}</p>
  <p style="margin:14px 0 0;${TEXT}font-size:14px;line-height:21px;font-weight:700;color:#FFFFFF;"><a href="${SITE}/faq" style="color:#FFFFFF;text-decoration:underline;">Help</a> &nbsp;&nbsp; <a href="${SITE}/contact" style="color:#FFFFFF;text-decoration:underline;">Contact us</a></p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
  return { subject: line(o.subject), html };
}

/** A plain-text copy. Sending one beside the HTML helps emails stay out of spam. */
export function toText(html: string): string {
  return html
    .replace(/<head[\s\S]*?<\/head>/i, '')
    .replace(/<div style="display:none[\s\S]*?<\/div>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, url, label) => {
      const words = label.replace(/<[^>]+>/g, '').trim();
      return words ? `${words}: ${url}` : '';
    })
    .replace(/<\/(p|h1|tr|table)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');
}

const VOL_SETTINGS = `${SITE}/dashboard/volunteer/settings`;
const ORG_SETTINGS = `${SITE}/dashboard/org/settings`;
const gigPage = (id: string) => `${SITE}/dashboard/volunteer/gigs/${encodeURIComponent(id)}`;
const orgGig = (id: string, page: string) => `${SITE}/dashboard/org/gigs/${encodeURIComponent(id)}/${page}`;
const VOL_WHY = 'You got this because you have a volunteer account on Ralvo.';
const GIG_WHY = `${VOL_WHY} Don't want emails about new gigs? <a href="${SITE}/contact" style="color:#FFFFFF;text-decoration:underline;">Tell us</a> and we'll stop them.`;
const ORG_WHY = 'You got this because you manage an organisation on Ralvo.';
const IGNORE = "Didn't ask for this? You can ignore this email. Nobody can get in without it.";

/* ------------------------------------------------- signing up and signing in */

export const confirmEmail = (code: string) => layout({
  subject: `${code} is your Ralvo code`,
  preview: 'Type it on the page you left open and you are in.',
  headline: "Let's check<br>it's you.",
  code,
  pic: 'confirm',
  alt: 'A young man sitting outside, smiling at his phone',
  body: p('Type this code on the page where you were joining Ralvo. It works once, and only for a short time.')
    + small("Closed the page? Sign in with your email and password and we'll ask for the code again.")
    + small(`Ralvo will never call or message you to ask for this code. ${IGNORE}`),
  why: 'You got this because someone used this email address to join Ralvo.',
});

export const signInCode = (code: string, link?: string) => layout({
  subject: `${code} is your Ralvo sign-in code`,
  preview: 'Use it to sign in. No password needed.',
  headline: 'Come back in.',
  code,
  pic: 'signin',
  alt: 'A smiling carpenter in an apron holding his phone',
  body: p(link ? 'Type the code where you were signing in, or tap the button.' : 'Type the code where you were signing in. It works once, and only for a short time.')
    + (link ? button('Sign me in', link) : '')
    + small(IGNORE),
  why: 'You got this because someone asked to sign in to Ralvo with this email address.',
});

export const resetPassword = (link: string) => layout({
  subject: 'Set a new Ralvo password',
  preview: 'Tap the button to choose a new one.',
  headline: 'Forgot it?<br>It happens.',
  tone: 'navy',
  pic: 'reset',
  alt: 'Two friends under a tree, puzzling over a laptop',
  body: p('Tap the button, choose a new password, and carry on from where you stopped.')
    + button('Set a new password', link)
    + small('The link works once, and only for a short time. If it has expired, ask for a new one on the sign-in page.')
    + small("Didn't ask for this? Ignore this email and your password stays the same."),
  why: 'You got this because someone asked to reset the password for this email address.',
});

export const changeEmail = (link: string, newEmail?: string) => layout({
  subject: 'Confirm your new email address',
  preview: 'One tap and your Ralvo account uses the new address.',
  headline: 'New email?',
  body: p(newEmail
    ? `You asked to change your Ralvo email to <b>${esc(newEmail)}</b>. Tap the button to confirm.`
    : 'You asked to change the email on your Ralvo account. Tap the button to confirm.')
    + button('Confirm the change', link)
    + note("Wasn't you?", `Don't tap the button. <a href="${SITE}/forgot-password" style="color:${NAVY};font-weight:700;">Set a new password</a> so nobody else can use your account.`),
  why: 'You got this because someone asked to change the email address on a Ralvo account.',
});

export const securityCode = (code: string) => layout({
  subject: `${code} is your Ralvo security code`,
  preview: 'Type it to finish the change you started.',
  headline: 'One quick check.',
  tone: 'navy',
  code,
  body: p("You're changing something important on your account. Type this code to finish.")
    + small("Didn't start this? Don't share the code with anyone, and set a new password."),
  why: 'You got this because someone is making a change to your Ralvo account.',
});

const CHANGES: Record<string, string> = {
  password_changed_notification: 'Your password was changed.',
  email_changed_notification: 'The email address on your account was changed.',
  phone_changed_notification: 'The phone number on your account was changed.',
  identity_linked_notification: 'A new way to sign in was added to your account.',
  identity_unlinked_notification: 'A way to sign in was removed from your account.',
  mfa_factor_enrolled_notification: 'Two-step sign-in was turned on.',
  mfa_factor_unenrolled_notification: 'Two-step sign-in was turned off.',
};

export const accountChanged = (action: string) => layout({
  subject: 'Your Ralvo account was changed',
  preview: CHANGES[action] ?? 'Something on your account was changed.',
  headline: 'Was this you?',
  tone: 'navy',
  body: p(`<b>${CHANGES[action] ?? 'Something on your account was changed.'}</b> If that was you, there's nothing to do.`)
    + note("Wasn't you?", 'Set a new password now, then write to us so we can help.')
    + button('Set a new password', `${SITE}/forgot-password`),
  why: 'You got this to keep your Ralvo account safe.',
});

export const accountInvite = (link: string) => layout({
  subject: "You've been invited to Ralvo",
  preview: 'Accept the invite and choose a password.',
  headline: "You're invited.",
  pic: 'team',
  alt: 'Three young people working something out over a laptop',
  body: p('Someone at Ralvo has set up an account for you. Accept the invite, choose a password, and you are in.')
    + button('Accept the invite', link)
    + small("Weren't expecting this? You can ignore this email."),
  why: 'You got this because someone invited this email address to Ralvo.',
});

/* --------------------------------------------------------------- volunteers */

export const welcome = (name: string) => layout({
  subject: `Welcome to Ralvo${name ? `, ${name}` : ''}`,
  preview: 'Three steps from here to your first certificate.',
  headline: `Come in${comma(name)}.`,
  pic: 'welcome',
  alt: 'Three friends sitting on steps, laughing',
  body: p("They ask for experience, but nobody lets you in to get it. That's why we opened a door. Here's how it works:")
    + steps([
      ['Pick a gig', 'Each one comes from an organisation we check first.'],
      ['Show up and do the work', 'You meet people and learn how things really run.'],
      ['Leave with proof', 'A certificate that anyone can check online.'],
    ])
    + button('Find your first gig', `${SITE}/dashboard/volunteer/gigs`)
    + small("It's free for volunteers. If anyone asks you to pay for a Ralvo gig, tell us."),
  why: VOL_WHY,
});

export const finishProfile = (name: string) => layout({
  subject: `${name ? `${name}, your` : 'Your'} profile is half done`,
  preview: 'Add your interests and a short bio. Two minutes.',
  headline: 'Let them see you.',
  tone: 'navy',
  pic: 'profile',
  alt: 'A smiling student in a black hijab, typing on a laptop',
  body: p("When you apply for a gig, the organisation opens your profile first. Right now there isn't much to see.")
    + steps([
      ['Choose what you care about', 'Health, teaching, the environment, anything.'],
      ['Write two lines about yourself', "What you're studying or doing, and what you'd like to learn."],
    ])
    + button('Finish my profile', VOL_SETTINGS),
  why: VOL_WHY,
});

export interface GigInfo {
  id: string;
  title: string;
  orgName: string;
  type?: string | null;
  location?: string | null;
  dateStart?: string | null;
  hours?: number | null;
  description?: string | null;
}
const kind = (type?: string | null) => (type ? (type === 'skilled' ? 'Uses a skill' : 'Hands-on') : '');
const hoursOf = (hours?: number | null) => (hours ? `About ${hours} ${hours === 1 ? 'hour' : 'hours'}` : '');

export const newGig = (gig: GigInfo, token?: string | null) => layout({
  subject: `New gig: ${gig.title}`,
  preview: [gig.orgName, gig.location, niceDate(gig.dateStart)].filter(Boolean).join(', '),
  headline: 'New gig, just in.',
  pic: 'newgig',
  alt: 'A young woman in bright ankara lying on the grass, laughing at her phone',
  body: p(`<b>${esc(gig.orgName)}</b> needs people.`)
    + facts([['When', niceDate(gig.dateStart, true)], ['Where', gig.location], ['Time', hoursOf(gig.hours)], ['Kind', kind(gig.type)]], esc(gig.title))
    + (gig.description ? p(esc(shorten(gig.description, 260)), 24) : '')
    + button('See the gig', gigPage(gig.id))
    + small("Not for you? Send it to the friend it's for."),
  why: choices(token, 'gigs', 'You got this because you volunteer on Ralvo.'),
});

const gigCards = (gigs: GigInfo[]) => gigs.map((gig) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;"><tr><td bgcolor="${PALE}" style="background-color:${PALE};border:1px solid ${LINE};border-radius:22px;padding:22px 26px 24px;">
  <p style="margin:0;${HEAD}font-size:21px;line-height:25px;letter-spacing:-0.5px;color:${NAVY};">${esc(gig.title)}</p>
  <p style="margin:8px 0 0;${TEXT}font-size:15px;line-height:23px;color:${SOFT};">${[gig.orgName, gig.location, niceDate(gig.dateStart)].filter(Boolean).map(esc).join('<br>')}</p>
  <p style="margin:12px 0 0;${TEXT}font-size:16px;line-height:22px;font-weight:800;"><a href="${gigPage(gig.id)}" style="color:${NAVY};text-decoration:underline;">See this gig</a></p>
</td></tr></table>`).join('');

/** The line at the bottom of emails people can stop, with a link that works without signing in. */
const choices = (token: string | null | undefined, what: 'tips' | 'gigs' | 'news', because: string) => (token
  ? `${because} <a href="${SITE}/emails?t=${encodeURIComponent(token)}&stop=${what}" style="color:#FFFFFF;text-decoration:underline;">Stop these emails</a> or <a href="${SITE}/emails?t=${encodeURIComponent(token)}" style="color:#FFFFFF;text-decoration:underline;">choose what we send you</a>.`
  : GIG_WHY);

export const weeklyGigs = (name: string, gigs: GigInfo[], token?: string | null) => layout({
  subject: gigs.length === 1 ? 'A gig you can join' : `${gigs.length} gigs you can join`,
  preview: gigs.map((gig) => gig.title).slice(0, 3).join(', '),
  headline: 'Got a free<br>Saturday?',
  tone: 'navy',
  pic: 'weekly',
  alt: 'Two farmers laughing at what they see on a phone',
  body: p(`${name ? `Hi ${esc(name)}, these` : 'These'} are open right now. Pick one and go.`)
    + gigCards(gigs)
    + button('See all gigs', `${SITE}/dashboard/volunteer/gigs`),
  why: choices(token, 'gigs', 'You got this because you volunteer on Ralvo.'),
});

export const invitedToGig = (name: string, orgName: string, gigTitle: string) => layout({
  subject: `${orgName} wants you for ${gigTitle}`,
  preview: 'They saw your profile and asked for you by name.',
  headline: 'They asked<br>for you.',
  pic: 'invited',
  alt: 'A young man in a red native top, looking straight at you',
  body: p(`${name ? `${esc(name)}, <b>` : '<b>'}${esc(orgName)}</b> saw your profile and wants you for this gig:`)
    + facts([['From', orgName]], esc(gigTitle))
    + button('Answer the invite', `${SITE}/dashboard/volunteer/invitations`)
    + small("Can't make it? Say no early, so they can ask someone else."),
  why: VOL_WHY,
});

export const applicationAccepted = (o: { name: string; gigTitle: string; orgName: string; date?: string | null; location?: string | null; url?: string | null; skilled?: boolean; due?: string | null; answerBy?: string | null }) => layout({
  subject: `You're in: ${o.gigTitle}`,
  preview: `${o.orgName} picked you. Say yes to keep your place.`,
  headline: `You're in${comma(o.name)}!`,
  pic: 'accepted',
  alt: 'A young woman in a boat, smiling at good news on her phone',
  body: p(`<b>${esc(o.orgName)}</b> read your application and picked you. Are you still free?`)
    + facts([['Answer by', niceDate(o.answerBy)], ...(o.skilled ? [['Work due', niceDate(o.due)]] : [['When', o.date], ['Where', o.location]]) as Array<[string, string]>, ['With', o.orgName]], esc(o.gigTitle))
    + button('Say yes or no', o.url || `${SITE}/dashboard/volunteer/my-gigs`)
    + small("If you don't answer in time, your place goes to someone else. Not free any more? Say no, and they can ask the next person."),
  why: VOL_WHY,
});

/* ------------------------------------------------- the gig page, for both sides */

/** The short emails about a gig in progress. Null when we have nothing to say about it. */
export const gigNotice = (o: { kind: string; name: string; gigTitle: string; orgName: string; volunteerName?: string | null; gigId: string; applicationId: string; day?: string; why?: string; reason?: string; waiting?: string }) => {
  const mine = `${SITE}/dashboard/volunteer/my-gigs/${encodeURIComponent(o.applicationId)}`;
  const theirs = `${SITE}/dashboard/org/gigs/${encodeURIComponent(o.gigId)}`;
  const place = `${theirs}/volunteers/${encodeURIComponent(o.applicationId)}`;
  const gig = `<b>${esc(o.gigTitle)}</b>`;
  const org = `<b>${esc(o.orgName)}</b>`;
  const who = `<b>${esc(o.volunteerName || 'Your volunteer')}</b>`;
  const short = o.volunteerName ? firstName(o.volunteerName) : 'Your volunteer';
  const day = o.day ? esc(o.day) : '';
  const LEFT: Record<string, string> = { not_free: "They aren't free any more.", no_time: "They don't have the time now.", not_well: "They aren't well.", not_expected: "It wasn't what they expected.", no_answers: "They didn't get answers to their messages.", private: 'They kept the reason private.' };
  const say = (subject: string, headline: string, words: string, action: [string, string], extra = '', forOrg = false) => layout({
    subject, preview: words.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'), headline, tone: 'navy', body: p(words) + extra + button(action[0], action[1]), why: forOrg ? ORG_WHY : VOL_WHY,
  });
  switch (o.kind) {
    case 'confirm_soon': return say(`Are you still free? ${o.gigTitle}`, 'One day left to say yes.', `${org} is holding a place for you on ${gig}. Say yes today, or it goes to someone else.`, ['Say yes or no', mine]);
    case 'place_closed': return o.reason === 'late'
      ? say(`Your place on ${o.gigTitle}`, 'Your place went to someone else.', `Nothing came for ${gig} 3 days after the deadline, so ${org} gave your place to someone else. If something happened, you can still message them.`, ['Find another gig', `${SITE}/dashboard/volunteer/gigs`])
      : say(`Your place on ${o.gigTitle}`, 'Your place was given back.', `We didn't hear from you in 3 days, so ${org} can offer your place on ${gig} to someone else. Next time, one tap keeps it.`, ['Find another gig', `${SITE}/dashboard/volunteer/gigs`]);
    case 'time_asked': return say(`${short} needs more time: ${o.gigTitle}`, `${short} needs more time.`, `${who} wants until <b>${day}</b> to finish ${gig}. If you don't answer in 2 days, they get the new date.`, ['Answer them', place], line(o.why) ? note('What they said', esc(o.why)) : '', true);
    case 'time_given': return say(`You have until ${o.day}: ${o.gigTitle}`, 'You have more time.', `Send your work for ${gig} by <b>${day}</b>.`, ['Open the gig', mine]);
    case 'time_refused': return say(`About your new date: ${o.gigTitle}`, 'They need it on time.', `${org} can't move the date for ${gig}. It's still <b>${day}</b>. If you can't make it, tell them now so they can plan.`, ['Open the gig', mine]);
    case 'work_due': return say(`Due ${o.day}: ${o.gigTitle}`, 'Your work is due soon.', `Send your work for ${gig} by <b>${day}</b>. Need longer? Ask for more time before then.`, ['Send my work', mine]);
    case 'work_late': return say(`Your work is late: ${o.gigTitle}`, 'You can still send it.', `Your work for ${gig} was due on <b>${day}</b>. Send it now, or tell ${org} when it will come. After 3 days they can give your place to someone else.`, ['Send it or give a new date', mine]);
    case 'volunteer_left': return say(`${short} left ${o.gigTitle}`, `${short} can't do it.`, `${who} left ${gig}. ${LEFT[o.reason ?? ''] ?? ''} Their place is open again.`, ['Open the gig', theirs], '', true);
    case 'work_waiting': return say(`${short} is waiting: ${o.gigTitle}`, `${short} is waiting for you.`, `${who} sent work for ${gig} 3 days ago. Please check it by <b>${day}</b>.`, ['Check the work', place], '', true);
    case 'work_overdue': return say(`${short} has waited 5 days: ${o.gigTitle}`, 'Please check this work.', `${who} sent work for ${gig} more than 5 days ago and hasn't heard back. Our team is now helping. You can still answer yourself, and it only takes a minute.`, ['Check the work', place], '', true);
    case 'ralvo_helping': return say(`We're helping with ${o.gigTitle}`, "We've stepped in.", `${org} hasn't checked your work for ${gig} yet, so we're contacting them. If we can't reach them, our team checks it. If it's good, you still get your certificate.`, ['See your gig', mine]);
    case 'asked_to_reply': return o.waiting
      ? say(`${short} is waiting to hear from you: ${o.gigTitle}`, `${short} is still waiting.`, `${who} applied for ${gig} and asked us to check with you. Say yes or no, so they can plan.`, ['Answer them', `${theirs}/applicants`], '', true)
      : say(`${short} is waiting for your reply: ${o.gigTitle}`, `${short} is waiting for you.`, `${who} hasn't heard back from you about ${gig} and asked us to remind you. A short answer is enough.`, ['Reply to them', place], '', true);
    case 'asked_when': return say(`When and where? ${o.gigTitle}`, `${short} wants to be sure.`, `${who} isn't sure when or where ${gig} is. Send them the day, the time and the place.`, ['Tell them', place], '', true);
    case 'they_need_reply': return say(`${o.orgName} is waiting for your reply: ${o.gigTitle}`, 'They need your answer.', `${org} hasn't heard back from you about ${gig} and asked us to remind you. A short answer is enough. If you can't do it any more, tell them now.`, ['Reply to them', mine]);
    case 'gig_changed': return say(`Your gig changed: ${o.gigTitle}`, 'Is it still okay?', `${org} changed ${gig}.${day ? ` The new date is <b>${day}</b>.` : ''} See what's new and say if you can still do it.`, ['See what changed', mine]);
    case 'gig_cancelled': return say(`Cancelled: ${o.gigTitle}`, 'This gig was cancelled.', `${org} cancelled ${gig}. It doesn't count against you.`, ['Open the gig', mine], line(o.why) ? note('What they said', esc(o.why)) : '');
    default: return null;
  }
};

/** Ralvo's answer to a question asked in Help, and a call to the team when someone feels unsafe */
export const helpMail = (o: { kind: string; id: string; name?: string; org?: boolean; asked?: string; answer?: string }) => {
  if (o.kind === 'urgent') return layout({
    subject: 'Someone on Ralvo felt unsafe', preview: 'Please read it now.', headline: 'Please read this now.', tone: 'navy',
    body: p('Someone told us in private that something felt unsafe. What they wrote is only in HQ.') + button('Open the inbox', `${SITE}/hq/inbox?open=${encodeURIComponent(o.id)}`), why: 'You got this because you are on the Ralvo team.',
  });
  const open = button('Open it in Help', `${SITE}/dashboard/help/${encodeURIComponent(o.id)}`);
  return layout({
    subject: 'Ralvo answered your question', preview: o.answer ? shorten(o.answer, 120) : 'Open Ralvo to read it.', headline: 'We have an answer for you.', tone: 'navy',
    body: o.answer ? p(esc(o.answer).replace(/\n/g, '<br>')) + (o.asked ? note('You asked', esc(o.asked).replace(/\n/g, '<br>')) : '') + open + small('Still not sorted? Open it and tell us. Please don\'t reply to this email.') : p('Sign in to read it. We keep it inside Ralvo, so only you can see it.') + open,
    why: o.org ? ORG_WHY : VOL_WHY,
  });
};

export const applicationDeclined = (o: { name: string; gigTitle: string; orgName: string; url?: string | null }) => layout({
  subject: `About your application: ${o.gigTitle}`,
  preview: "It's a no this time. Other gigs are open.",
  headline: `Not this one${comma(o.name)}.`,
  tone: 'navy',
  body: p(`<b>${esc(o.orgName)}</b> chose other volunteers for <b>${esc(o.gigTitle)}</b>.`)
    + p("We know that's not the email you wanted. A gig only has so many places, and a no here doesn't count against you anywhere else on Ralvo.", 16)
    + button('See other open gigs', o.url || `${SITE}/dashboard/volunteer/gigs`)
    + small('One thing that helps: a finished profile with two honest lines about why you want to help.'),
  why: VOL_WHY,
});

export const deadlineReminder = (o: { name: string; gigTitle: string; gigId: string; hoursLeft: 24 | 48; ends?: string | null }) => layout({
  subject: `Less than ${o.hoursLeft} hours left: ${o.gigTitle}`,
  preview: "Finish what's left, or tell them if you need more time.",
  headline: o.hoursLeft === 24 ? 'One day left.' : 'Two days left.',
  tone: 'navy',
  pic: 'reminder',
  alt: 'Two students finishing their work together',
  body: p(`${o.name ? `Hi ${esc(o.name)}, your` : 'Your'} gig ends in less than ${o.hoursLeft} hours.`)
    + facts([['Ends', niceDate(o.ends, true)]], esc(o.gigTitle))
    + button('Open the gig', gigPage(o.gigId))
    + small('Need more time? Message the organisation now, not after it ends.'),
  why: 'You got this because you were accepted for this gig.',
});

export const workReviewed = (o: { name: string; gigTitle: string; orgName: string; approved: boolean; feedback?: string | null; applicationId?: string }) => o.approved
  ? layout({
    subject: `Approved: your work on ${o.gigTitle}`,
    preview: `${o.orgName} checked your work and said yes.`,
    headline: `Good work${comma(o.name)}.`,
    pic: 'approved',
    alt: 'Two people resting after farm work, laughing',
    body: p(`<b>${esc(o.orgName)}</b> checked your work on <b>${esc(o.gigTitle)}</b> and approved it.`)
      + p("Your certificate comes next. We'll email you as soon as they issue it.", 16)
      + button('See my gigs', `${SITE}/dashboard/volunteer/my-gigs`),
    why: VOL_WHY,
  })
  : layout({
    subject: `Your work on ${o.gigTitle} needs changes`,
    preview: 'Read what they said, fix it and send it again.',
    headline: 'Almost there.',
    tone: 'navy',
    body: p(`${o.name ? `${esc(o.name)}, <b>` : '<b>'}${esc(o.orgName)}</b> looked at your work on <b>${esc(o.gigTitle)}</b> and asked for changes.`)
      + (line(o.feedback)
        ? note('What they said', esc(o.feedback))
        : note("They didn't leave a note", 'Send them a message and ask what to change before you send it again.'))
      + button('Fix it and send again', `${SITE}/dashboard/volunteer/my-gigs${o.applicationId ? `/${encodeURIComponent(o.applicationId)}` : ''}`),
    why: VOL_WHY,
  });

export const certificateIssued = (o: { fullName: string; gigTitle: string; orgName: string; date?: string | null; certificateId: string; code?: string | null; count?: number }) => {
  const verify = o.code ? `${SITE}/verify/${encodeURIComponent(o.code)}` : '';
  const given = o.date && !isNaN(new Date(o.date).getTime())
    ? new Date(o.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' }) : '';
  return layout({
    subject: `Your certificate is ready: ${o.gigTitle}`,
    preview: `${o.orgName} confirmed it. Anyone can check it online.`,
    headline: "You showed up.<br>Here's the proof.",
    tone: 'navy',
    pic: 'certificate',
    alt: 'Two women in wrappers standing in a field, smiling, one with a hoe on her shoulder',
    body: p(`<b>${esc(o.orgName)}</b> confirmed that you finished <b>${esc(o.gigTitle)}</b>.`)
      + `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;"><tr><td bgcolor="${MINT}" style="background-color:${MINT};border-radius:24px;padding:28px 28px 26px;">
  <p style="margin:0;${TEXT}font-size:15px;line-height:20px;font-weight:700;color:${NAVY};">Certificate of volunteering</p>
  <p style="margin:16px 0 0;${HEAD}font-size:32px;line-height:34px;letter-spacing:-1px;color:${NAVY};">${esc(o.fullName || 'Ralvo volunteer')}</p>
  <p style="margin:12px 0 0;${TEXT}font-size:16px;line-height:24px;color:${NAVY};">${esc(o.gigTitle)}<br>${esc(o.orgName)}${given ? `<br>${given}` : ''}</p>
  ${verify ? `<p style="margin:18px 0 0;padding-top:16px;border-top:2px solid ${NAVY};${TEXT}font-size:15px;line-height:21px;font-weight:700;color:${NAVY};">Anyone can check it here:<br><a href="${verify}" style="color:${NAVY};text-decoration:underline;word-break:break-all;">ralvo.com.ng/verify/${esc(o.code)}</a></p>` : ''}
</td></tr></table>`
      + button('Open my certificate', `${SITE}/dashboard/volunteer/certificates/${encodeURIComponent(o.certificateId)}`)
      + small(`${o.count && o.count > 1 ? `That's ${o.count} certificates now. ` : 'Your first one. '}Put it on your CV and add the link, so an employer can check it in seconds.`),
    why: VOL_WHY,
  });
};

/* ------------------------------------------------------------ organisations */

export const newApplication = (o: { orgName: string; volunteerName: string; gigTitle: string; gigId: string }) => layout({
  subject: `${o.volunteerName} applied for ${o.gigTitle}`,
  preview: 'Read the application and reply while they are still keen.',
  headline: 'Someone<br>wants to help.',
  pic: 'applicant',
  alt: 'A smiling volunteer with her arms folded, her team busy behind her',
  body: p(`<b>${esc(o.volunteerName)}</b> applied to volunteer with ${esc(o.orgName)}.`)
    + facts([['From', o.volunteerName]], esc(o.gigTitle))
    + button('Read the application', orgGig(o.gigId, 'applicants'))
    + small('A quick yes or no is kind. People plan their weekend around your answer.'),
  why: ORG_WHY,
});

export const workReceived = (o: { orgName: string; volunteerName: string; gigTitle: string; gigId: string }) => layout({
  subject: `${o.volunteerName} finished ${o.gigTitle}`,
  preview: 'Check the work, then approve it or ask for changes.',
  headline: 'Work is in.',
  tone: 'navy',
  pic: 'submission',
  alt: 'A young man and woman looking at work on a laptop',
  body: p(`<b>${esc(o.volunteerName)}</b> sent in their work. It needs your eyes.`)
    + facts([['From', o.volunteerName]], esc(o.gigTitle))
    + button('Check the work', orgGig(o.gigId, 'submissions'))
    + small("If something needs fixing, say exactly what. They'll see your note."),
  why: ORG_WHY,
});

export const gigEnded = (o: { orgName: string; gigTitle: string; gigId: string }) => layout({
  subject: `${o.gigTitle} is over. Who showed up?`,
  preview: 'Mark who came and give them their certificates.',
  headline: 'Now, say<br>thank you.',
  pic: 'ended',
  alt: 'Two friends in native wear, one with his arm around the other',
  body: p(`<b>${esc(o.gigTitle)}</b> has ended. Your volunteers gave you their time, and the certificate is what they take home.`)
    + steps([
      ['Mark who came', 'Only the people who really showed up.'],
      ['Issue the certificates', 'Each volunteer gets theirs by email.'],
    ])
    + button('Issue certificates', orgGig(o.gigId, 'certificates')),
  why: ORG_WHY,
});

export const orgVerified = (orgName: string) => layout({
  subject: `${orgName} is verified on Ralvo`,
  preview: 'You can post your first gig now.',
  headline: "You're verified.",
  tone: 'navy',
  pic: 'orgverified',
  alt: 'A woman in a coral hijab and two boys smiling at a laptop',
  body: p(`We checked <b>${esc(orgName)}</b> and everything is in order. You can post gigs, choose volunteers and give certificates.`)
    + p('<b>Want good volunteers?</b> Tell them the work, the place, the time and who to ask for at the gate.', 16)
    + button('Post your first gig', `${SITE}/dashboard/org/gigs/new`),
  why: ORG_WHY,
});

export const orgNotVerified = (orgName: string, reason?: string | null) => layout({
  subject: `We couldn't verify ${orgName} yet`,
  preview: "Here's what to fix, then send it again.",
  headline: 'One thing to fix.',
  tone: 'navy',
  body: p(`Thank you for sending your details. We couldn't verify <b>${esc(orgName)}</b> with what we have, so you can't post gigs yet.`)
    + note('What we need', line(reason) ? esc(reason) : `The reviewer didn't leave a note. <a href="${SITE}/contact" style="color:${NAVY};font-weight:700;">Ask us</a> and a person will explain.`)
    + button('Update my details', ORG_SETTINGS)
    + small(`Think we got it wrong? <a href="${SITE}/contact" style="color:${NAVY};font-weight:700;">Tell us</a> and we'll look again.`),
  why: ORG_WHY,
});

const role = (value: string) => line(value).replace(/_/g, ' ').toLowerCase();
const an = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

export const teamInvite = (o: { orgName: string; role: string; link: string }) => layout({
  subject: `Join ${o.orgName} on Ralvo`,
  preview: 'Your team is waiting for you.',
  headline: 'Your team<br>wants you in.',
  pic: 'team',
  alt: 'Three young people working something out over a laptop',
  body: p(`You've been invited to join <b>${esc(o.orgName)}</b> on Ralvo as ${an(role(o.role))} <b>${esc(role(o.role))}</b>.`)
    + p("You'll help run gigs, choose volunteers and give certificates.", 16)
    + button('Join the team', o.link)
    + small("Sign in with this email address, because the invite only works for it. Weren't expecting this? You can ignore it."),
  why: `You got this because someone at ${esc(o.orgName)} invited you.`,
});

export const adminInvite = (link: string) => layout({
  subject: "You've been invited to run Ralvo",
  preview: 'This gives you admin access. Please read before you accept.',
  headline: 'Keys to<br>the building.',
  tone: 'navy',
  body: p("You've been invited to be a <b>platform admin</b> on Ralvo. You'll be able to see people's details, verify organisations and remove gigs.")
    + button('Accept the invite', link)
    + note('Before you accept', "Don't forward this email or share the link. Whoever opens it could get admin access."),
  why: 'You got this because a Ralvo admin invited you.',
});

/* ----------------------------------------------------------------- staying in touch */

const card = (inner: string, bg = PALE) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;"><tr><td bgcolor="${bg}" style="background-color:${bg};border:1px solid ${LINE};border-radius:24px;padding:24px 26px;">${inner}</td></tr></table>`;

/** What is done and what is left, with a bar on top */
const progress = (title: string, items: Array<[string, boolean]>) => {
  const done = items.filter(([, ok]) => ok).length;
  const part = Math.round((done / items.length) * 100);
  return card(`
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="${TEXT}font-size:17px;line-height:22px;font-weight:800;color:${NAVY};">${title}</td>
    <td align="right" style="${TEXT}font-size:15px;line-height:22px;font-weight:700;color:${NAVY};">${done} of ${items.length} done</td>
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;"><tr>
    ${part ? `<td width="${part}%" height="12" bgcolor="${MINT}" style="background-color:${MINT};border-radius:${part === 100 ? '8px' : '8px 0 0 8px'};font-size:0;line-height:12px;">&nbsp;</td>` : ''}
    ${part < 100 ? `<td height="12" bgcolor="#C9DFD5" style="background-color:#C9DFD5;border-radius:${part ? '0 8px 8px 0' : '8px'};font-size:0;line-height:12px;">&nbsp;</td>` : ''}
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;">
  ${items.map(([label, ok]) => `<tr>
    <td width="38" valign="middle" style="padding:7px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="24" height="24" align="center" bgcolor="${ok ? '#0B7A49' : '#FFFFFF'}" style="background-color:${ok ? '#0B7A49' : '#FFFFFF'};border:${ok ? `2px solid #0B7A49` : '2px solid #9DBFB0'};border-radius:14px;${TEXT}font-size:15px;line-height:24px;font-weight:800;color:#FFFFFF;">${ok ? '&#10003;' : '&nbsp;'}</td></tr></table></td>
    <td valign="middle" style="padding:7px 0;${TEXT}font-size:16px;line-height:22px;font-weight:${ok ? 500 : 800};color:${ok ? SOFT : NAVY};">${label}</td>
  </tr>`).join('')}</table>`);
};

/** Answers you can tap. Each one is a link, so they work in every inbox. */
const taps = (items: Array<[string, string]>) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;">
${items.map(([label, href]) => `<tr><td style="padding-bottom:10px;"><a href="${href}" style="display:block;padding:17px 22px;border:2px solid ${NAVY};border-radius:18px;${TEXT}font-size:17px;line-height:22px;font-weight:700;color:${NAVY};text-decoration:none;">${label}</a></td></tr>`).join('')}
</table>`;

const people = (list: Array<{ name: string; days: number }>, more: number) => card(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${list.map((one, i) => `<tr>
  <td width="58" valign="middle" style="padding:${i ? '12px' : '0'} 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="44" height="44" align="center" bgcolor="${NAVY}" style="background-color:${NAVY};border-radius:22px;${TEXT}font-size:15px;line-height:44px;font-weight:800;color:#FFFFFF;">${esc(line(one.name).split(' ').slice(0, 2).map((word) => word[0] ?? '').join('').toUpperCase())}</td></tr></table></td>
  <td valign="middle" style="padding:${i ? '12px' : '0'} 0 0;${TEXT}font-size:17px;line-height:22px;font-weight:800;color:${NAVY};">${esc(one.name)}<br><span style="font-size:15px;font-weight:500;color:${SOFT};">Applied ${one.days <= 1 ? 'yesterday' : `${one.days} days ago`}</span></td>
</tr>`).join('')}</table>${more > 0 ? `<p style="margin:14px 0 0;${TEXT}font-size:15px;line-height:22px;font-weight:700;color:${NAVY};">and ${more} more</p>` : ''}`);

/** Three gig ideas an organisation could post today, picked by what it does */
const IDEAS: Array<[RegExp, Array<[string, string]>]> = [
  [/health|medic|well/i, [['Register people at a health outreach', '4 people, one morning'], ['Design a poster for a free check-up day', '1 person, from home'], ['Call people to remind them of the date', '2 people, from home']]],
  [/educat|child|youth|teach|school|mentor/i, [['Read with children on a Saturday', '4 people, one morning'], ['Design a flyer for your reading club', '1 person, from home'], ['Mark practice tests', '2 people, from home']]],
  [/environ|climate|clean|agric/i, [['Clean up a street or a drainage', '10 people, one morning'], ['Take photos at a tree planting', '1 person, one morning'], ['Write captions for your posts', '1 person, from home']]],
];
const ANY: Array<[string, string]> = [['Welcome people at your next event', '4 people, one morning'], ['Design a flyer', '1 person, from home'], ['Write captions for your posts', '1 person, from home']];

export interface Nudge {
  kind: string; step?: number; name?: string | null; token?: string | null;
  interests?: boolean; bio?: boolean; photo?: boolean; gigs?: GigInfo[]; focus?: string | null;
  certificateId?: string; code?: string; gigTitle?: string; orgName?: string; gigId?: string;
  count?: number; people?: Array<{ name: string; days: number }>;
}

/** The emails that check up on people. Null when there is nothing useful to say, so nothing is sent. */
export const nudge = (o: Nudge): Email | null => {
  const first = firstName(o.name);
  const again = (o.step ?? 1) > 1;
  const link = (path: string) => `${SITE}${path}`;
  const vol = choices(o.token, 'tips', 'You got this because you joined Ralvo to volunteer.');
  const org = choices(o.token, 'tips', 'You got this because you manage an organisation on Ralvo.');
  const team = `<b>${esc(o.name || 'Your organisation')}</b>`;

  switch (o.kind) {
    case 'confirm': return layout({
      subject: again ? 'Still want your Ralvo account?' : 'One code and your account is open',
      preview: again ? "We won't ask again after this." : 'You signed up but never typed the code we sent.',
      headline: again ? 'Shall we keep your place?' : 'Your door is<br>still closed.',
      pic: again ? undefined : 'confirm', alt: 'A young man outdoors with earphones, smiling at his phone',
      body: p(`${first ? `Hi ${esc(first)}, you` : 'You'} signed up for Ralvo, but the last step isn't done. We sent a 6-digit code to this address and it was never used.`)
        + p("Old codes stop working, so tap the button and choose <b>Send a new code</b>. It takes a minute.", 16)
        + button('Get a new code', link('/verify-contact'))
        + small(again ? "This is the last time we'll remind you. If you changed your mind, you don't need to do anything." : "Didn't sign up? You can ignore this email."),
      why: o.token ? choices(o.token, 'tips', 'You got this because someone signed up to Ralvo with this address.') : IGNORE,
    });

    case 'profile': {
      const list: Array<[string, boolean]> = [['Your name', true], ['What you care about', !!o.interests], ['Two lines about you', !!o.bio], ['A photo', !!o.photo]];
      const left = [!o.interests && 'what you care about', !o.bio && 'two lines about you'].filter(Boolean).join(' and ');
      return again ? layout({
        subject: `${first ? `${first}, this` : 'This'} is what organisations would see`,
        preview: 'Two empty spaces are standing between you and a yes.',
        headline: 'It looks a bit<br>empty in here.',
        tone: 'navy',
        body: p('If you applied for a gig today, this is what the organisation would see:')
          + card(`<p style="margin:0;${HEAD}font-size:24px;line-height:28px;letter-spacing:-0.5px;color:${NAVY};">${esc(line(o.name) || 'Your name')}</p>
            <p style="margin:14px 0 0;${TEXT}font-size:15px;line-height:22px;font-weight:700;color:${SOFT};">About</p>
            <p style="margin:2px 0 0;${TEXT}font-size:16px;line-height:24px;color:${o.bio ? NAVY : '#A33A2A'};">${o.bio ? 'Written' : 'Nothing here yet'}</p>
            <p style="margin:12px 0 0;${TEXT}font-size:15px;line-height:22px;font-weight:700;color:${SOFT};">Cares about</p>
            <p style="margin:2px 0 0;${TEXT}font-size:16px;line-height:24px;color:${o.interests ? NAVY : '#A33A2A'};">${o.interests ? 'Chosen' : 'Nothing here yet'}</p>`)
          + p("You don't need experience to fill it in. Try this: <b>“I'm studying Accounting at Unilorin. I'm good with people and I want to learn how events are run.”</b>", 24)
          + button('Fill it in', VOL_SETTINGS),
        why: vol,
      }) : layout({
        subject: `${first ? `${first}, your` : 'Your'} profile is nearly there`,
        preview: `Left to do: ${left}. Two minutes.`,
        headline: 'Let them see you.',
        tone: 'navy', pic: 'profile', alt: 'A smiling student in a black hijab, typing on a laptop',
        body: p('When you apply for a gig, the organisation opens your profile first. Here is where yours is:')
          + progress('Your profile', list)
          + button('Finish my profile', VOL_SETTINGS)
          + small("The photo is up to you. The other two are what they read before they say yes."),
        why: vol,
      });
    }

    case 'first_gig': {
      const gigs = o.gigs ?? [];
      if (!gigs.length) return null;
      return layout({
        subject: again ? `Still looking? ${gigs[0].title}` : `${first ? `${first}, you're` : "You're"} ready for your first gig`,
        preview: gigs.map((gig) => gig.title).join(', '),
        headline: again ? 'One small yes.' : "You're ready.<br>Pick one.",
        pic: again ? undefined : 'firstgig', alt: 'A smiling man pointing at gigs near him on his phone',
        body: p(again ? 'Your first gig is the hardest one to say yes to. After that, you know how it goes. These are open now:' : `Your profile is done, so you can apply in two minutes. ${gigs.length === 1 ? 'This one is' : 'These are'} open now:`)
          + gigCards(gigs)
          + button('See all gigs', link('/dashboard/volunteer/gigs'))
          + small("You don't need experience. They'll show you what to do when you arrive."),
        why: vol,
      });
    }

    case 'check_in': {
      if (!o.token) return null;
      const say = (answer: string) => link(`/emails?t=${encodeURIComponent(o.token ?? '')}&a=${answer}`);
      return layout({
        subject: `${first ? `${first}, how` : 'How'} is it going?`,
        preview: 'One question. Tap your answer.',
        headline: first ? `Hi ${esc(first)}.` : 'Hi there.',
        body: p("I'm Adeola, and I started Ralvo. You joined a little while ago and I noticed you haven't been on a gig yet.")
          + p("That's fine. I just want to know if something got in the way, so we can fix it. Which one is closest?", 16)
          + taps([["I'm ready, show me gigs", say('ready')], ["There's nothing near me", say('near')], ["I don't know how to start", say('unsure')], ["I'm busy, ask me later", say('later')]])
          + p('Thank you for being here early.<br><b>Adeola</b>, Ralvo', 16),
        why: vol,
      });
    }

    case 'find_me': return layout({
      subject: `${first ? `${first}, can` : 'Can'} people find you?`,
      preview: 'One question. You decide, and you can change it any time.',
      headline: 'Let people<br>find you?',
      pic: 'firstgig', alt: 'A smiling man pointing at gigs near him on his phone',
      body: p('Ralvo pages can now come up when someone searches your name, or when an organisation looks for what you do. Yours is private. It stays that way unless you say yes.')
        + steps([['If you say yes', 'People see your name, photo, state, skills and the gigs organisations confirmed. You can hide parts of it.'], ['Never shown', 'Your phone number, email and CV.'], ['If you say no', 'Nothing changes. Only organisations you apply to can see you.']])
        + button('Decide now', link('/find-me'))
        + small("You need to be 18 or older to open your page."),
      why: vol,
    });

    case 'share_proof': return o.certificateId ? layout({
      subject: 'Did you show anyone yet?',
      preview: 'Your certificate has a link anyone can check. Use it.',
      headline: 'You earned it.<br>Now use it.',
      tone: 'navy', pic: 'proof', alt: 'A young man in a red cap holding up a card that says verified volunteer',
      body: p(`${first ? `${esc(first)}, you` : 'You'} have proof that you did <b>${esc(o.gigTitle)}</b> with ${esc(o.orgName)}. Three places it helps:`)
        + steps([['On LinkedIn', 'It goes under Licenses and certifications, with the link.'], ['On your CV', 'Write the role, the hours and the link under it.'], ['In your next application', "Anyone who doubts it can check it in seconds."]])
        + button('Share my certificate', link(`/dashboard/volunteer/certificates/${encodeURIComponent(o.certificateId)}`))
        + small(`Ready for another? <a href="${link('/dashboard/volunteer/gigs')}" style="color:${NAVY};font-weight:700;">See open gigs</a>`),
      why: vol,
    }) : null;

    case 'come_back': {
      const gigs = o.gigs ?? [];
      if (!gigs.length) return null;
      return layout({
        subject: gigs.length === 1 ? `New since you left: ${gigs[0].title}` : `${gigs.length} new gigs since you left`,
        preview: gigs.map((gig) => gig.title).join(', '),
        headline: "It's been a while.",
        pic: 'comeback', alt: 'Two friends back to back with their phones, laughing',
        body: p(`${first ? `${esc(first)}, here's` : "Here's"} what opened since you were last here:`) + gigCards(gigs) + button('See all gigs', link('/dashboard/volunteer/gigs')),
        why: vol,
      });
    }

    case 'verify': return layout({
      subject: again ? 'Is something stopping you?' : `One number and ${line(o.name) || 'you'} can post`,
      preview: 'We need your CAC number before you can post a gig.',
      headline: again ? 'Stuck on the<br>CAC number?' : 'One number left.',
      tone: 'navy', pic: again ? undefined : 'verify', alt: 'A woman in a patterned wrap with her arms folded, looking at the camera',
      body: (again
        ? p(`${team} is one step from posting. If the CAC number is what's holding you up, here's what helps:`)
          + steps([['Look on your certificate', 'It starts with IT, RC or BN, then numbers.'], ["Can't find the paper?", 'Search your name on the CAC public search. It shows the number.'], ['Not registered yet?', "Tell us. We'll explain what you can do for now."]])
        : p(`Volunteers go to strangers' places because we check every organisation first. ${team} is nearly through. The one thing we still need from you is your CAC number.`)
          + progress('Getting verified', [['Your account', true], ['Your organisation', true], ['Your CAC number', false], ['We check it', false]]))
        + button('Add my CAC number', ORG_SETTINGS)
        + small(again ? `Need a person? <a href="${SITE}/contact" style="color:${NAVY};font-weight:700;">Write to us</a>.` : "You can write your first gig now and save it as a draft. It's ready to post the moment you're verified."),
      why: org,
    });

    case 'post_gig': {
      const ideas = IDEAS.find(([about]) => about.test(o.focus ?? ''))?.[1] ?? ANY;
      return layout({
        subject: again ? 'Start with something small' : "You're verified. What do you need done?",
        preview: ideas.map(([title]) => title).join(', '),
        headline: again ? 'Start with one<br>small thing.' : 'What do you<br>need done?',
        pic: again ? undefined : 'postgig', alt: 'Three women in bright clothes, smiling with their thumbs up',
        body: p(again ? `${team} can post any time. A small gig with a clear end is the easiest first one. Like these:` : `${team} is verified, so volunteers can see what you post. Not sure where to start? Any of these takes five minutes to post:`)
          + ideas.map(([title, size]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr><td bgcolor="${PALE}" style="background-color:${PALE};border:1px solid ${LINE};border-radius:18px;padding:16px 20px;"><p style="margin:0;${TEXT}font-size:17px;line-height:23px;font-weight:800;color:${NAVY};">${title}</p><p style="margin:2px 0 0;${TEXT}font-size:15px;line-height:22px;color:${SOFT};">${size}</p></td></tr></table>`).join('')
          + button('Post a gig', link('/dashboard/org/gigs/new'))
          + small('You read every application, and you choose who you accept.'),
        why: org,
      });
    }

    case 'draft': return o.gigId ? layout({
      subject: `Still a draft: ${line(o.gigTitle)}`,
      preview: "Nobody can see it yet. It's saved where you stopped.",
      headline: again ? 'Post it or<br>let it go?' : 'So close.',
      tone: 'navy',
      body: p(`You started <b>${esc(o.gigTitle)}</b> and stopped before posting. Everything you wrote is saved, but volunteers can't see it.`)
        + button('Finish and post it', link(`/dashboard/org/gigs/new?draft=${encodeURIComponent(o.gigId)}`))
        + small(again ? "Don't need it any more? Delete it from Manage gigs and we'll stop asking." : 'Not sure about the date or the number of people? Put your best guess. You can change it after.'),
      why: org,
    }) : null;

    case 'applicants': {
      const list = o.people ?? [];
      const count = o.count ?? list.length;
      if (!count || !o.gigId) return null;
      const who = count === 1 ? firstName(list[0]?.name) || 'Someone' : `${count} people`;
      return layout({
        subject: `${who} ${count === 1 ? 'is' : 'are'} waiting for your answer`,
        preview: "They applied and haven't heard back.",
        headline: `${esc(who)} ${count === 1 ? 'is' : 'are'} waiting.`,
        body: p(`${count === 1 ? 'They' : 'They all'} offered their time${count === 1 ? ` for <b>${esc(o.gigTitle)}</b>` : ''} and don't know if they should keep the day free.`)
          + people(list.slice(0, 4), count - Math.min(4, list.length))
          + button(count === 1 ? 'Answer them' : 'Answer them now', orgGig(o.gigId, 'applicants'))
          + small('A no is fine too. It lets them take another gig.'),
        why: org,
      });
    }

    case 'need_hands': return layout({
      subject: `Need people again${line(o.name) ? `, ${line(o.name)}` : ''}?`,
      preview: 'Your last gig is over. The next one takes five minutes.',
      headline: 'Same again?',
      tone: 'navy', pic: 'hands', alt: 'Five friends laughing around a phone',
      body: p(`Your last gig${o.gigTitle ? `, <b>${esc(o.gigTitle)}</b>,` : ''} is over and nothing is open now. If you have something coming up, post it two weeks before. That gives people time to plan.`)
        + button('Post the next one', link('/dashboard/org/gigs/new'))
        + small('Worked with someone good last time? You can invite them from their profile.'),
      why: org,
    });
    default: return null;
  }
};

/** News that someone at Ralvo writes in HQ. Blank lines start a new paragraph. */
export const news = (o: { subject: string; headline: string; words: string; buttonLabel?: string | null; buttonUrl?: string | null; token?: string | null; test?: boolean }) => layout({
  subject: `${o.test ? 'Test: ' : ''}${line(o.subject)}`,
  preview: shorten(o.words, 90),
  headline: esc(line(o.headline)),
  pic: 'news',
  alt: 'Five friends sitting on a wall, laughing and taking a picture',
  body: String(o.words ?? '').split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean).map((part, i) => p(esc(part).replace(/\n/g, '<br>'), i ? 16 : undefined)).join('')
    + (o.buttonLabel && /^https:\/\//i.test(o.buttonUrl ?? '') ? button(esc(line(o.buttonLabel)), String(o.buttonUrl)) : ''),
  why: choices(o.token, 'news', 'You got this because you asked for Ralvo news.'),
});
