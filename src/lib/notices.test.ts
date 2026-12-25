import { describe, expect, it, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabase: {} }));
import { describeNotice } from './notices';

describe('describeNotice', () => {
  it('tells an organisation who applied and opens that gig’s applicants', () => {
    const one = describeNotice('application_new', { application_id: 'a' }, { person: 'Seyi Balogun', gig: 'Reading club', gigId: 'g1' });
    expect(one.title).toBe('Seyi Balogun applied');
    expect(one.body).toContain('“Reading club”');
    expect(one.to).toBe('/dashboard/org/gigs/g1/applicants');
  });
  it('opens the certificate, the returned work and the right chat', () => {
    expect(describeNotice('certificate_issued', { certificate_id: 'c1' }).to).toBe('/dashboard/volunteer/certificates/c1');
    expect(describeNotice('work_returned', { application_id: 'a1' }).to).toBe('/dashboard/volunteer/my-gigs/a1');
    expect(describeNotice('new_message', { conversation_id: 'v1' }).to).toBe('/dashboard/messages?chat=v1');
  });
  it('says why a place opened again', () => {
    const facts = { person: 'Musa', gig: 'Flyer', gigId: 'g1' };
    expect(describeNotice('application_withdrawn', {}, { ...facts, left: 'no_answer' }).title).toBe('Musa didn’t answer');
    expect(describeNotice('application_withdrawn', {}, { ...facts, left: 'late' }).title).toBe('The place is open again');
    expect(describeNotice('time_asked', { application_id: 'a1', day: 'Thursday 7 January' }, facts)).toMatchObject({ to: '/dashboard/org/gigs/g1/volunteers/a1', body: expect.stringContaining('Thursday 7 January') });
  });
  it('still reads well when nothing is known, and never says “update to your application”', () => {
    for (const type of ['application_new', 'application_accepted', 'application_declined', 'application_withdrawn', 'work_submitted', 'work_returned', 'work_approved', 'certificate_issued', 'new_message', 'confirm_soon', 'place_closed', 'time_asked', 'time_given', 'time_refused', 'work_due', 'work_late', 'volunteer_late', 'work_waiting', 'work_overdue', 'ralvo_helping', 'gig_changed', 'gig_cancelled', 'asked_to_reply', 'asked_when', 'they_need_reply', 'tried_to_send', 'help_answer', 'something_else']) {
      const one = describeNotice(type);
      expect(`${one.title} ${one.body}`).not.toMatch(/undefined|null|update to your application/i);
      expect(one.to.startsWith('/dashboard')).toBe(true);
    }
  });
});
