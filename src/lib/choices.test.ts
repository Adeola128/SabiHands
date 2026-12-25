import { describe, expect, it } from 'vitest';
import { CAUSES, CATEGORIES, DOING, joinPlace, splitPlace, topicOf, withTyped } from './choices';

describe('answers people type themselves', () => {
  it('turns a word we already have into that choice, and never adds it twice', () => {
    expect(withTyped(['Tech Empowerment'], ' tech ,  Road   safety, road safety,', CAUSES)).toEqual(['Tech Empowerment', 'Road safety']);
  });
  it('keeps one answer whole, commas and all', () => expect(withTyped(['Student'], 'Farmer, and a mother', DOING, true)).toEqual(['Farmer, and a mother']));
  it('ignores an empty box and stops at five', () => {
    expect(withTyped(['Animals'], '  ,. ', CAUSES)).toEqual(['Animals']);
    expect(withTyped([], 'a,b,c,d,e,f,g', CAUSES)).toHaveLength(5);
  });
});
describe('places', () => {
  it.each([['Ibadan', 'Oyo', 'Ibadan, Oyo'], ['Lagos', 'Lagos', 'Lagos'], ['', 'Kano', 'Kano'], ['Edo state', 'Edo', 'Edo'], ['Ilorin ', '', 'Ilorin'], ['Accra, Ghana', 'Outside Nigeria', 'Accra, Ghana'], ['', '', '']])('%s and %s', (town, state, saved) => expect(joinPlace(town, state)).toBe(saved));
  it('reads back what older accounts typed', () => {
    expect(splitPlace('Ikorodu, Lagos ')).toEqual({ state: 'Lagos', town: 'Ikorodu' });
    expect(splitPlace('Kwara State ')).toEqual({ state: 'Kwara', town: '' });
    expect(splitPlace('Ilorin')).toEqual({ state: '', town: 'Ilorin' });
  });
});
describe('matching', () => {
  it.each([['Health & Wellness', 'Health & Medical'], ['Environment & Climate', 'Environment'], ['Tech Empowerment', 'Technology'], ['Children & Youth', 'Education & Mentorship'], ['Poverty Alleviation', 'Food & Relief'], ['Arts & Culture', 'Arts & Culture']])('%s meets %s', (cause, gig) => expect(topicOf(cause)).toBe(topicOf(gig)));
  it('never matches on "Other"', () => expect(topicOf('Other')).toBeNull());
  it('gives every gig category a topic', () => CATEGORIES.forEach((one) => expect(topicOf(one)).toBeTruthy()));
});
