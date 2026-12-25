import { describe, expect, it } from 'vitest';
import { fitOf, isPicked } from './fit';

const person = { interests: ['Health & Wellness'], skills: ['Writing & Content'], location: 'Ibadan, Oyo', pref_availability: 'weekends', pref_work_mode: 'in_person' };
describe('how well a gig fits', () => {
  it('gives the reasons in their own terms', () =>
    expect(fitOf(person, { category: 'Health & Medical', location: 'Bodija, Ibadan', date_start: '2027-01-09T09:00:00Z' }).reasons).toEqual(['You care about health', 'It’s in Bodija, Ibadan', 'It’s on a weekend']));
  it('puts a gig near them above one from home when they want to be there in person', () =>
    expect(fitOf(person, { location: 'Oyo' }).score).toBeGreaterThan(fitOf(person, { location: 'Remote' }).score));
  it('doesn’t call a gig picked just because of the day', () => {
    const { reasons } = fitOf(person, { category: 'Sports', location: 'Kano', date_start: '2027-01-09T09:00:00Z' });
    expect(reasons).toEqual(['It’s on a weekend']);
    expect(isPicked(reasons)).toBe(false);
  });
  it('says nothing for someone who told us nothing', () => expect(fitOf({}, { category: 'Other', location: 'Kano' })).toEqual({ score: 0, reasons: [] }));
});
