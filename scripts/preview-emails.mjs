// Writes every email to email-previews/ with sample details, so you can look at them in a browser.
// Run: node scripts/preview-emails.mjs (Node 22.18 or newer)
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as e from '../supabase/functions/_shared/emails.ts';

const out = resolve('email-previews');
mkdirSync(out, { recursive: true });
const gig = { id: 'sample', title: 'Register children at a health outreach', orgName: 'Sample Health Initiative', type: 'physical', location: 'Bodija, Ibadan', dateStart: '2027-01-23T07:00:00Z', hours: 5, description: 'We are registering children at a free health outreach. You will greet families, write down names and ages, and show them where to go next. No medical skill needed. We will show you everything when you arrive.' };
const two = { ...gig, id: 'sample2', title: 'Read with children on Saturday mornings', orgName: 'Sample Reading Club', location: 'Mokola, Ibadan', dateStart: '2027-01-30T08:00:00Z' };
const three = { ...gig, id: 'sample3', title: 'Design a flyer for a food drive', orgName: 'Sample Food Bank', location: 'Remote', dateStart: '2027-02-03T08:00:00Z' };
const link = 'https://www.ralvo.com.ng/';
const o = { name: 'Ada', orgName: gig.orgName, gigTitle: gig.title, gigId: gig.id, volunteerName: 'Ada Sample' };

export const samples = {
  '01-confirm-email': e.confirmEmail('482913'),
  '02-sign-in-code': e.signInCode('705164', link),
  '03-reset-password': e.resetPassword(link),
  '04-change-email': e.changeEmail(link, 'ada@example.com'),
  '05-security-code': e.securityCode('319870'),
  '06-account-invite': e.accountInvite(link),
  '07-welcome': e.welcome('Ada'),
  '08-finish-profile': e.finishProfile('Ada'),
  '09-new-gig': e.newGig(gig),
  '10-weekly-gigs': e.weeklyGigs('Ada', [gig, two, three]),
  '11-invited-to-gig': e.invitedToGig('Ada', gig.orgName, gig.title),
  '12-application-accepted': e.applicationAccepted({ ...o, date: 'Saturday 23 January, 8am', location: gig.location }),
  '13-application-declined': e.applicationDeclined(o),
  '14-deadline-reminder': e.deadlineReminder({ ...o, hoursLeft: 24, ends: '2027-01-23T12:00:00Z' }),
  '15-work-approved': e.workReviewed({ ...o, approved: true }),
  '16-work-needs-changes': e.workReviewed({ ...o, approved: false, feedback: 'The flyer looks good. Please add the date and the phone number, then send it again.' }),
  '17-certificate': e.certificateIssued({ ...o, fullName: 'Ada Sample', date: '2027-01-24T09:00:00Z', certificateId: 'sample', code: 'SAMPLE-1234', count: 1 }),
  '18-new-application': e.newApplication(o),
  '19-work-received': e.workReceived(o),
  '20-gig-ended': e.gigEnded(o),
  '21-org-verified': e.orgVerified(gig.orgName),
  '22-org-not-verified': e.orgNotVerified(gig.orgName, 'The CAC certificate is too blurry to read. Please upload a clearer photo.'),
  '23-team-invite': e.teamInvite({ orgName: gig.orgName, role: 'coordinator', link }),
  '24-admin-invite': e.adminInvite(link),
  '26-confirm-reminder': e.nudge({ kind: 'confirm', step: 1, name: 'Ada', token: 't' }),
  '27-confirm-reminder-again': e.nudge({ kind: 'confirm', step: 2, name: 'Ada', token: 't' }),
  '28-profile': e.nudge({ kind: 'profile', step: 1, name: 'Ada Sample', token: 't', interests: true }),
  '29-profile-again': e.nudge({ kind: 'profile', step: 2, name: 'Ada Sample', token: 't' }),
  '30-first-gig': e.nudge({ kind: 'first_gig', step: 1, name: 'Ada', token: 't', gigs: [gig, two, three] }),
  '31-first-gig-again': e.nudge({ kind: 'first_gig', step: 2, name: 'Ada', token: 't', gigs: [two, three] }),
  '32-check-in': e.nudge({ kind: 'check_in', name: 'Ada', token: 't' }),
  '33-share-proof': e.nudge({ kind: 'share_proof', name: 'Ada', token: 't', certificateId: 'sample', gigTitle: gig.title, orgName: gig.orgName }),
  '34-come-back': e.nudge({ kind: 'come_back', name: 'Ada', token: 't', gigs: [gig, two] }),
  '35-org-verify': e.nudge({ kind: 'verify', step: 1, name: gig.orgName, token: 't' }),
  '36-org-verify-again': e.nudge({ kind: 'verify', step: 2, name: gig.orgName, token: 't' }),
  '37-org-post-gig': e.nudge({ kind: 'post_gig', step: 1, name: gig.orgName, token: 't', focus: 'Health' }),
  '38-org-post-gig-again': e.nudge({ kind: 'post_gig', step: 2, name: gig.orgName, token: 't', focus: 'Education' }),
  '39-org-draft': e.nudge({ kind: 'draft', step: 1, name: gig.orgName, token: 't', gigId: 'sample', gigTitle: gig.title }),
  '40-org-applicants': e.nudge({ kind: 'applicants', step: 1, name: gig.orgName, token: 't', gigId: 'sample', gigTitle: gig.title, count: 6, people: [{ name: 'Seyi Sample', days: 4 }, { name: 'Amaka Sample', days: 3 }, { name: 'Musa Sample', days: 2 }, { name: 'Tomi Sample', days: 2 }] }),
  '41-org-need-hands': e.nudge({ kind: 'need_hands', step: 1, name: gig.orgName, token: 't', gigTitle: gig.title }),
  '42-news': e.news({ subject: 'What changed on Ralvo this month', headline: 'Every gig has its own page now.', words: "Until now, one gig was spread over five pages. Now it's all in one place: what to do next, by when, the files and your messages.\n\nOpen a gig you've joined and you'll see it.", buttonLabel: 'See my gigs', buttonUrl: 'https://www.ralvo.com.ng/dashboard/volunteer/my-gigs', token: 't' }),
  '25-account-changed': e.accountChanged('password_changed_notification'),
};
for (const [name, email] of Object.entries(samples)) writeFileSync(`${out}/${name}.html`, email.html);
writeFileSync(`${out}/_list.json`, JSON.stringify(Object.entries(samples).map(([name, m]) => ({ name, subject: m.subject, kb: +(Buffer.byteLength(m.html) / 1024).toFixed(1), text: e.toText(m.html) })), null, 1));
console.log(`${Object.keys(samples).length} emails written to email-previews/`);

// The three emails Supabase can send by itself. Paste these into Authentication > Email templates.
const templates = {
  signup: e.confirmEmail('{{ .Token }}'),
  magic_link: e.signInCode('{{ .Token }}', '{{ .ConfirmationURL }}'),
  reset_password: e.resetPassword('{{ .ConfirmationURL }}'),
};
for (const [name, email] of Object.entries(templates)) writeFileSync(new URL(`../supabase/templates/${name}.html`, import.meta.url), email.html);
