import { describe, expect, it } from 'vitest';
import { cacOk } from './cac';
import { dateProblem, nextOfEach, repeatDates } from './gigs';

const now = new Date('2026-12-27T10:00:00+01:00');
const form = (date: string, time = '', type = 'physical') => ({ date, time, type });

describe('dates of a gig', () => {
  it('stops a day that has passed', () => {
    expect(dateProblem(form('2026-12-26'), now)).toMatch(/has passed/);
    expect(dateProblem(form('2026-12-28'), now)).toBe('');
    expect(dateProblem(form('2036-12-28'), now)).toMatch(/Check the year/);
    expect(dateProblem(form(''), now)).toMatch(/Choose the day/);
  });
  it('lets work be due today, whatever the time', () => expect(dateProblem(form('2026-12-27', '08:00', 'skilled'), now)).toBe(''));
  it('repeats every week, and handles the 31st', () => {
    expect(repeatDates(new Date(2027, 0, 2, 9), 'week', 3).map((d) => d.getDate())).toEqual([2, 9, 16]);
    expect(repeatDates(new Date(2027, 0, 31, 9), 'month', 3).map((d) => `${d.getMonth() + 1}/${d.getDate()}`)).toEqual(['1/31', '2/28', '3/31']);
    expect(repeatDates(new Date(2027, 0, 2, 9), 'no', 6)).toHaveLength(1);
  });
  it('shows a repeating gig once, on its next date', () => {
    const list = nextOfEach([{ id: 'b', series_id: 's', date_start: '2027-01-09' }, { id: 'x', date_start: '2027-01-01' }, { id: 'a', series_id: 's', date_start: '2027-01-02' }]);
    expect(list.map((one) => [one.id, one.more_dates])).toEqual([['x', undefined], ['a', 1]]);
  });
});

describe('CAC numbers', () => {
  it('knows the real shapes', () => ['RC 1234567', 'BN1234567', 'CAC/IT/NO 12345', '1234567'].forEach((one) => expect(cacOk(one)).toBe(true)));
  it('says no to anything else', () => ['hello', 'RC', 'RC12', 'I will send it'].forEach((one) => expect(cacOk(one)).toBe(false)));
});
