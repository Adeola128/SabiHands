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
    expect(describeNotice('work_returned', { application_id: 'a1' }).to).toBe('/dashboard/volunteer/gigs/a1/submit');
    expect(describeNotice('new_message', { conversation_id: 'v1' }).to).toBe('/dashboard/messages?chat=v1');
  });
  it('still reads well when nothing is known, and never says “update to your application”', () => {
    for (const type of ['application_new', 'application_accepted', 'application_declined', 'application_withdrawn', 'work_submitted', 'work_returned', 'work_approved', 'certificate_issued', 'new_message', 'something_else']) {
      const one = describeNotice(type);
      expect(`${one.title} ${one.body}`).not.toMatch(/undefined|null|update to your application/i);
      expect(one.to.startsWith('/dashboard')).toBe(true);
    }
  });
});
