import { describe, expect, it } from 'vitest';
import { count, freeLines, inState, initialsOf, list, profileTitle } from '../lib/people';
import { volunteerStep } from '../lib/nextStep';

describe('public pages', () => {
  it('writes a title people can search for, whatever is missing', () => {
    expect(profileTitle({ name: 'Ife Balogun', skills: ['Canva'], state: 'Oyo' })).toBe('Ife Balogun: Canva, Oyo State | Ralvo');
    expect(profileTitle({ name: 'Ife Balogun', state: 'Abuja' })).toBe('Ife Balogun: Abuja | Ralvo');
    expect(profileTitle({ name: 'Ife Balogun' })).toBe('Ife Balogun | Ralvo');
  });
  it('says only what they chose about free days', () => {
    expect(freeLines({})).toEqual([]);
    expect(freeLines({ free: 'weekends', mode: 'hybrid', state: 'Oyo' })).toEqual(['Weekends', 'Remote, or in Oyo State']);
    expect(freeLines({ mode: 'in_person' })).toEqual(['In person']);
  });
  it('handles short and long names', () => {
    expect(initialsOf('ife')).toBe('I');
    expect(initialsOf('  Ife  Ade Balogun ')).toBe('IA');
    expect(initialsOf('')).toBe('R');
    expect([inState(''), count(1, 'gig'), list(['a', 'b', 'c'])]).toEqual(['', '1 gig', 'a, b and c']);
  });
  it('asks once, and only after something that can’t wait', () => {
    const base = { places: [], invites: [], waiting: [], done: 0, gig: null };
    expect(volunteerStep({ ...base, profile: { find_answered_at: null } })?.to).toBe('/find-me');
    expect(volunteerStep({ ...base, profile: { find_answered_at: '2026-12-25' } })?.to).not.toBe('/find-me');
    expect(volunteerStep({ ...base, invites: [{ org: 'X' }], profile: { find_answered_at: null } })?.to).toContain('invitations');
  });
});
