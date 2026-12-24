/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as emails from '../../supabase/functions/_shared/emails';

const LINK = 'https://example.supabase.co/auth/v1/verify?token=abc&type=recovery';
const gig = { id: 'g1', title: 'Beach clean-up', orgName: 'Clean Lagos', location: 'Lekki', dateStart: '2027-01-23T07:00:00Z', hours: 4 };
const work = { name: 'Ada', gigTitle: gig.title, orgName: gig.orgName };
const received = { orgName: gig.orgName, volunteerName: 'Ada Obi', gigTitle: gig.title, gigId: 'g1' };

const all: Record<string, emails.Email> = {
  confirmEmail: emails.confirmEmail('482913'),
  signInCode: emails.signInCode('482913', LINK),
  resetPassword: emails.resetPassword(LINK),
  changeEmail: emails.changeEmail(LINK, 'new@example.com'),
  securityCode: emails.securityCode('482913'),
  accountChanged: emails.accountChanged('password_changed_notification'),
  accountInvite: emails.accountInvite(LINK),
  welcome: emails.welcome('Ada'),
  finishProfile: emails.finishProfile('Ada'),
  newGig: emails.newGig(gig),
  weeklyGigs: emails.weeklyGigs('Ada', [gig]),
  invitedToGig: emails.invitedToGig('Ada', gig.orgName, gig.title),
  applicationAccepted: emails.applicationAccepted(work),
  applicationDeclined: emails.applicationDeclined(work),
  deadlineReminder: emails.deadlineReminder({ name: 'Ada', gigTitle: gig.title, gigId: 'g1', hoursLeft: 24 }),
  workApproved: emails.workReviewed({ ...work, approved: true }),
  workNeedsChanges: emails.workReviewed({ ...work, approved: false, feedback: 'Add the date' }),
  certificateIssued: emails.certificateIssued({ fullName: 'Ada Obi', gigTitle: gig.title, orgName: gig.orgName, certificateId: 'c1', code: 'AB12' }),
  newApplication: emails.newApplication(received),
  workReceived: emails.workReceived(received),
  gigEnded: emails.gigEnded(received),
  orgVerified: emails.orgVerified(gig.orgName),
  orgNotVerified: emails.orgNotVerified(gig.orgName, 'The CAC number is not clear'),
  teamInvite: emails.teamInvite({ orgName: gig.orgName, role: 'manager', link: 'https://www.ralvo.com.ng/join-team?token=t' }),
  adminInvite: emails.adminInvite('https://www.ralvo.com.ng/join-team?admin_token=t'),
};

/** Every page address in the app, read from App.tsx, so an email can never link to a page that does not exist. */
const app = readFileSync('src/App.tsx', 'utf8');
const routes = (() => {
  const found: RegExp[] = [/^\/$/];
  let parent = '';
  for (const line of app.split('\n')) {
    const path = line.match(/<Route path="([^"*]+)"/)?.[1];
    if (!path) continue;
    const full = path.startsWith('/') ? path : `${parent}/${path}`;
    if (path.startsWith('/')) parent = /\/>\s*$/.test(line) && line.includes('element={<') && !line.includes('Layout') ? parent : path === '/' ? '' : path;
    found.push(new RegExp(`^${full.replace(/:\w+/g, '[^/]+')}$`));
  }
  return found;
})();

describe.each(Object.entries(all))('%s', (_name, { subject, html }) => {
  it('is complete, on brand and small enough for Gmail', () => {
    expect(subject.length).toBeGreaterThan(5);
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('alt="Ralvo"');
    expect(html).toContain('@media');
    expect(html.length).toBeLessThan(100_000);
  });

  it('has no leftovers', () => {
    expect(subject + html).not.toMatch(/undefined|\bnull\b|NaN|TBD|\$\{|\u00e2\u20ac/);
  });

  it('only links to pages that exist', () => {
    const links = [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    const ours = links.filter((link) => link.startsWith('https://www.ralvo.com.ng')).map((link) => new URL(link).pathname);
    expect(ours.length).toBeGreaterThan(0);
    for (const path of ours) expect(routes.some((route) => route.test(path)), path).toBe(true);
    expect(links.filter((link) => !link.startsWith('https://www.ralvo.com.ng') && !link.startsWith('https://example.supabase.co'))).toEqual([]);
  });

  it('uses a picture that exists', () => {
    for (const [, file] of html.matchAll(/ralvo\.com\.ng\/email\/([\w-]+\.\w+)"/g)) expect(readFileSync(`public/email/${file}`).length).toBeGreaterThan(500);
  });

  it('has a readable plain-text copy', () => {
    const text = emails.toText(html);
    expect(text.length).toBeGreaterThan(80);
    expect(text).not.toMatch(/<\w+|&\w+;/);
  });
});

describe('details that broke before', () => {
  it('sends a working link, not a code, for a password reset', () => {
    expect(all.resetPassword.html).toContain(LINK.replace(/&/g, '&amp;'));
  });

  it('leaves out rows it has no details for', () => {
    expect(all.applicationAccepted.html).not.toMatch(/>(When|Where)</);
    expect(emails.applicationAccepted({ ...work, date: 'Saturday 23 January, 8am' }).html).toContain('>When<');
  });

  it('treats names from the database as text, never as code', () => {
    const { html } = emails.newApplication({ ...received, volunteerName: '<script>x</script>' });
    expect(html).not.toContain('<script>');
  });

  it('greets people without a saved name normally', () => {
    expect(emails.firstName('Volunteer')).toBe('');
    expect(emails.welcome('').html).toContain('Come in.');
  });

  it('shows gig times in Nigerian time', () => {
    expect(emails.niceDate('2027-01-23T07:00:00Z', true)).toBe('Saturday 23 January, 8am');
  });
});

describe('check-ins', () => {
  const gig = { id: 'g1', title: 'Read <b>with</b> children', orgName: 'Reading Club', location: 'Bodija', dateStart: '2027-01-30T08:00:00Z' };
  const facts = { token: 't1', gigs: [gig], certificateId: 'c1', gigId: 'g1', gigTitle: 'Reading', orgName: 'Club', count: 1, people: [{ name: 'Seyi Bello', days: 3 }] };
  it.each(['confirm', 'profile', 'first_gig', 'check_in', 'find_me', 'share_proof', 'come_back', 'verify', 'post_gig', 'draft', 'applicants', 'need_hands'])('%s reads well both times and can be stopped', (kind) => {
    for (const step of [1, 2]) {
      const mail = emails.nudge({ ...facts, kind, step, name: 'Ada' })!;
      expect(mail.subject + mail.html).not.toMatch(/undefined|null|NaN|\[object/);
      expect(mail.html).toContain('/emails?t=t1&stop=tips');
      expect(mail.html).not.toContain('<b>with</b>');
    }
  });
  it('sends nothing when there is nothing to show', () => {
    for (const kind of ['first_gig', 'come_back', 'share_proof', 'draft', 'applicants', 'check_in', 'something']) expect(emails.nudge({ kind, name: 'Ada' })).toBeNull();
  });
  it('keeps news safe and only links to https', () => {
    const { html } = emails.news({ subject: 'S', headline: 'A <script>', words: 'One\n\nTwo & three', buttonLabel: 'Go', buttonUrl: 'javascript:alert(1)', token: 't1' });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('Two &amp; three');
  });
});
