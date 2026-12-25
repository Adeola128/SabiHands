import { describe, expect, it, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabase: {} }));
import { ORGANISATION_HELP, VOLUNTEER_HELP, findAnswers } from './answers';
import { deviceName, pageName, titleOf } from './help';
import { asError, Broke } from './plain';

describe('findAnswers', () => {
  const first = (typed: string, list = VOLUNTEER_HELP) => findAnswers(typed, list)[0]?.[0];
  it('finds the right answer from everyday words', () => {
    expect(first('my certificate isn’t there')).toBe('How do I get my certificate?');
    expect(first('they are ignoring me')).toBe('They haven’t replied to my application');
    expect(first('I cant come again')).toBe('I can’t make it any more');
    expect(first('do you pay?')).toBe('Are the gigs paid?');
    expect(first('need cv')).toBe('Do I need a CV to apply for gigs?');
    expect(first('extension of deadline')).toBe('I need more time to finish');
    expect(first('cancel', ORGANISATION_HELP)).toBe('We need to cancel a gig');
    expect(first('CAC', ORGANISATION_HELP)).toBe('How do we get verified?');
  });
  it('shows everything for nothing, and nothing for what we haven’t written', () => {
    expect(findAnswers('  ', VOLUNTEER_HELP)).toHaveLength(VOLUNTEER_HELP.length);
    expect(findAnswers('zebra crossing', VOLUNTEER_HELP)).toHaveLength(0);
  });
});
describe('what a question carries', () => {
  it('names the page and the device without anything personal', () => {
    expect(pageName('/dashboard/volunteer/gigs/abc/apply')).toBe('Apply for a gig');
    expect(pageName('/dashboard/org/gigs/new')).toBe('Post a gig');
    expect(deviceName('Mozilla/5.0 (Linux; Android 13; TECNO KI5) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36')).toBe('Android, Chrome');
  });
  it('titles a question so it can be found again', () => {
    expect(titleOf({ kind: 'broken', page: 'Send your work', message: '“Send your work” didn’t work.\nIt said: x' })).toBe('“Send your work” didn’t work');
    expect(titleOf({ kind: 'unsafe', page: null, message: 'He followed me' })).toBe('Something felt unsafe');
  });
  it('only blames Ralvo for Ralvo’s own faults', () => {
    expect(asError({ code: 'XX000', message: 'boom' })).toBeInstanceOf(Broke);
    expect(asError({ code: 'P0001', message: 'Pick a day.' })).not.toBeInstanceOf(Broke);
    expect(asError({ code: 'P0001', message: 'Pick a day.' }).message).toBe('Pick a day.');
  });
});
