import { describe, expect, it } from 'vitest';
import { cleanLink, daysLeft, dueDate, nameFile, placeLine, placeState, readFile, toPlace } from './place';

const now = new Date('2026-12-28T09:00:00+01:00');
const row = (over: any = {}, gig: any = {}) => toPlace({
  id: 'a', status: 'accepted', confirmed_at: '2026-12-24T09:00:00Z', due_at: null, gig_change: null, submissions: null, attendance: [],
  gigs: { id: 'g', type: 'skilled', title: 'Flyer', date_start: '2027-01-02T09:00:00+01:00', date_end: '2027-01-02T13:00:00+01:00', organizations: { name: 'Bright Futures' }, ...gig }, ...over,
});
const key = (over?: any, gig?: any, at = now) => placeState(row(over, gig), at).key;
const work = (status: string, more = {}) => ({ submissions: { id: 's', status, submitted_at: '2026-12-28T08:00:00+01:00', ...more } });

describe('placeState', () => {
  it('follows a gig that needs work handed in', () => {
    expect(key({ confirmed_at: null })).toBe('confirm');
    expect(key()).toBe('work');
    expect(key(work('pending'))).toBe('checking');
    expect(key(work('pending', { ralvo_at: 'x' }))).toBe('ralvo');
    expect(key(work('rejected'))).toBe('changes');
    expect(key({ attendance: [{ attended: true, certificates: [{ id: 'c', verification_code: 'SH-1', revoked_at: null }] }] })).toBe('done');
  });
  it('is late only after the end of the last day, and not while they wait for an answer about more time', () => {
    expect(key({}, {}, new Date('2027-01-02T23:00:00+01:00'))).toBe('work');
    expect(key({}, {}, new Date('2027-01-03T00:30:00+01:00'))).toBe('late');
    expect(key({ more_time_asked_at: 'x' }, {}, new Date('2027-01-03T00:30:00+01:00'))).toBe('work');
    expect(key({ due_at: '2027-01-07T23:59:59+01:00' }, {}, new Date('2027-01-05T09:00:00+01:00'))).toBe('work');
  });
  it('never calls sent work late, or shows a cancelled gig as a task', () => {
    expect(key(work('pending'), {}, new Date('2027-01-04T09:00:00+01:00'))).toBe('checking');
    expect(key({}, { cancelled_at: 'x' })).toBe('cancelled');
    expect(key({ ...work('approved') }, { cancelled_at: 'x' })).toBe('approved');
    expect(key({ status: 'withdrawn' })).toBe('left');
    expect(key({ gigs: null })).toBe('gone');
  });
  it('follows an in-person gig', () => {
    const there = { type: 'physical', location: 'Bodija' };
    expect(key({}, there)).toBe('soon');
    expect(key({}, there, new Date('2027-01-02T08:30:00+01:00'))).toBe('checkin');
    expect(key({ checked_in_at: '2027-01-02T08:30:00+01:00' }, there, new Date('2027-01-02T10:00:00+01:00'))).toBe('here');
    expect(key({}, there, new Date('2027-01-03T10:00:00+01:00'))).toBe('missed');
    expect(key({ attendance: [{ attended: false, certificates: [] }] }, there, new Date('2027-01-03T10:00:00+01:00'))).toBe('absent');
    expect(key({ attendance: [{ attended: true, certificates: [] }] }, there, new Date('2027-01-03T10:00:00+01:00'))).toBe('approved');
  });
  it('asks again when the date moved, but never in the way of late work or someone at the door', () => {
    const moved = { gig_change: { date: ['x', 'y'] } };
    expect(key(moved)).toBe('changed');
    expect(key(moved, {}, new Date('2027-01-03T00:30:00+01:00'))).toBe('late');
    expect(key(moved, { type: 'physical' })).toBe('changed');
    expect(key(moved, { type: 'physical' }, new Date('2027-01-02T08:30:00+01:00'))).toBe('checkin');
    expect(key({ ...moved, checked_in_at: 'x' }, { type: 'physical' }, new Date('2027-01-02T09:30:00+01:00'))).toBe('here');
  });
  it('ignores a cancelled certificate', () => expect(key({ attendance: [{ attended: true, certificates: [{ id: 'c', revoked_at: 'x' }] }] })).toBe('approved'));
});

describe('dates and files', () => {
  it('uses the end of the day in Nigeria', () => expect(dueDate(row())!.toISOString()).toBe('2027-01-02T22:59:59.000Z'));
  it('counts days by the calendar', () => {
    expect(daysLeft('2027-01-02T22:59:59Z', now)).toBe('5 days left');
    expect(daysLeft('2026-12-28T22:59:59Z', now)).toBe('Today is the last day');
    expect(daysLeft('2026-12-27T22:59:59Z', now)).toBe('1 day late');
  });
  it('writes a plain line for the list', () => expect(placeLine(row(work('pending')))).toBe('Sent Mon 28 Dec. They answer by Sat 2 Jan'));
  it('keeps the name of a file', () => {
    expect(readFile(nameFile('https://x.co/a.pdf', 'Reading & club #2.pdf', 2516582))).toEqual({ url: 'https://x.co/a.pdf', name: 'Reading & club #2.pdf', size: '2.4 MB', image: false });
    expect(readFile('https://x.co/b.png', 1).name).toBe('File 2');
  });
  it('accepts links typed without https and refuses the rest', () => {
    expect(cleanLink('drive.google.com/file/1')).toBe('https://drive.google.com/file/1');
    expect(cleanLink('it is on my drive')).toBe('');
    expect(cleanLink('javascript:alert(1)')).toBe('');
  });
});
