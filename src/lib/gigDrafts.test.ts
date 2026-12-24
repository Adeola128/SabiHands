import { beforeEach, describe, expect, it } from 'vitest';
import { coverForCategory } from './gigCovers';
import { clearKeptGig, fromGigRow, hasContent, keepGig, readKeptGig, type GigForm } from './gigDrafts';

const form = { title: '', type: 'skilled', category: '', description: '', location: '', date: '', time: '', duration: '', volunteers: '', skills: '', remote: false, coverImage: 'x', coverPicked: false, requireResume: 'optional', requireLinkedin: 'optional', requirePortfolio: 'optional', requirePitch: 'optional', submissionFormats: ['text'], submissionNotes: '', doneWhen: [], briefFiles: [] } as GigForm;

describe('gig drafts', () => {
  beforeEach(() => localStorage.clear());

  it('keeps what was typed, per person and per draft, until it is cleared', () => {
    keepGig('u1', null, { form: { ...form, title: 'Reading club' }, questions: [], step: 2 });
    expect(readKeptGig('u1', null)).toMatchObject({ step: 2, form: { title: 'Reading club' } });
    expect(readKeptGig('u2', null)).toBeNull();
    expect(readKeptGig('u1', 'd1')).toBeNull();
    clearKeptGig('u1', null);
    expect(readKeptGig('u1', null)).toBeNull();
  });
  it('ignores an empty form and broken storage', () => {
    expect(hasContent(form)).toBe(false);
    localStorage.setItem('ralvo:gig:u1:new', '{oops');
    expect(readKeptGig('u1', null)).toBeNull();
  });
  it('fills the form from a saved draft', () => {
    const start = new Date('2027-01-16T09:30:00');
    const got = fromGigRow({ title: 'Untitled gig', location: 'Remote', date_start: start.toISOString(), hours_required: 4, volunteers_needed: 5, category: 'Education & Mentorship' });
    expect(got).toMatchObject({ title: '', remote: true, location: '', date: '2027-01-16', time: '09:30', duration: '4', volunteers: '5', coverImage: coverForCategory('Education & Mentorship') });
  });
  it('starts with a photo that suits the category', () => {
    expect(coverForCategory('Education & Mentorship')).toContain('kids');
    expect(coverForCategory('Health & Medical')).toContain('health');
    expect(coverForCategory('')).not.toContain('health');
  });
});
