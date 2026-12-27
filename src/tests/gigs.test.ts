import { describe, expect, it, vi } from 'vitest';
vi.mock('../lib/supabase', () => ({ supabase: {} }));
import { checkInState, extraGigFields, gigClock, isOver, placesLeft, postedAgo } from '../lib/gigs';

const gig = { date_start: '2027-01-23T07:00:00Z', date_end: '2027-01-23T12:00:00Z' };
const at = (time: string) => new Date(time);

describe('gig dates', () => {
  it('opens check-in an hour before the start and closes it at the end', () => {
    expect(checkInState(gig, at('2027-01-23T05:59:00Z'))).toBe('early');
    expect(checkInState(gig, at('2027-01-23T06:00:00Z'))).toBe('open');
    expect(checkInState(gig, at('2027-01-23T12:00:01Z'))).toBe('over');
    expect(checkInState({}, at('2027-01-23T12:00:01Z'))).toBe('no-date');
  });
  it('keeps a gig with no end time open until midnight in Nigeria', () => {
    const open = { date_start: gig.date_start };
    expect(isOver(open, at('2027-01-23T22:30:00Z'))).toBe(false);
    expect(isOver(open, at('2027-01-23T23:30:00Z'))).toBe(true);
    expect(isOver({}, at('2027-01-23T23:30:00Z'))).toBe(false);
  });
  it('shows Nigerian time', () => {
    expect(gigClock(gig.date_start)).toBe('8am');
  });
  it('says when a gig was posted', () => {
    const now = at('2027-01-23T12:00:00Z');
    expect(postedAgo('2027-01-23T01:00:00Z', now)).toBe('Posted today');
    expect(postedAgo('2027-01-22T20:00:00Z', now)).toBe('Posted yesterday');
    expect(postedAgo('2027-01-02T20:00:00Z', now)).toBe('Posted 3 weeks ago');
  });
});

describe('places', () => {
  it('says nothing when it does not know', () => {
    expect(placesLeft(null, 3)).toBe('');
    expect(placesLeft(10, null)).toBe('');
  });
  it('counts what is left', () => {
    expect(placesLeft(10, 3)).toBe('7 of 10 places left');
    expect(placesLeft(2, 5)).toBe('All places taken');
  });
  it('cleans the posting form', () => {
    expect(extraGigFields({ category: '', skills: ' Design, , Writing ', volunteers: 'x' })).toEqual({ category: null, skills_required: ['Design', 'Writing'], volunteers_needed: null, with_children: false });
  });
});
