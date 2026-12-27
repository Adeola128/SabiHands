import { describe, expect, it } from 'vitest';
import { missingFrom, orgStep, volunteerStep } from './nextStep';
import { placeState, toPlace } from './place';

const full = { skills: ['Canva'], interests: ['Tech'], bio: 'Hi', avatar_url: 'x' };
const gig = { id: 'g1', slug: 'read', title: 'Help 20 children read', organizations: { name: 'Bright Futures' } };
const soonDay = new Date(Date.now() + 5 * 86400000).toISOString();
const on = (over: any = {}, its: any = {}) => {
  const place = toPlace({ id: 'p1', status: 'accepted', confirmed_at: 'x', attendance: [], submissions: null, gigs: { id: 'g', type: 'physical', title: 'Plant trees', location: 'Agodi', date_start: soonDay, date_end: null, organizations: { name: 'Green Kwara' }, ...its }, ...over });
  return { place, state: placeState(place) };
};
const ask = (over: any = {}) => volunteerStep({ places: [], invites: [], waiting: [], done: 0, profile: full, gig: null, ...over });

describe('A volunteer’s next step', () => {
  it('puts what only they can do before anything else', () => {
    const step = ask({ places: [on({ confirmed_at: null })], invites: [{ org: 'A' }], gig })!;
    expect(step.title).toBe('Are you still free?');
    expect(step.to).toBe('/dashboard/volunteer/my-gigs/p1');
    expect(ask({ invites: [{ org: 'Art For All', gig: 'Paint' }], places: [on()], gig })!.title).toBe('Art For All wants you');
  });
  it('shows a gig that is coming up, then suggests one, then the profile', () => {
    expect(ask({ places: [on()], gig, profile: {} })!.title).toBe('Plant trees');
    const first = ask({ gig, profile: { ...full, bio: '' } })!;
    expect([first.title, first.to, first.also?.label]).toEqual(['Help 20 children read', '/dashboard/volunteer/gigs/read', 'Finish your profile']);
    expect(ask({ profile: {} })!.text).toBe('Add your skills, causes you care about and a short bio. Organisations read it before they choose.');
  });
  it('says what they are waiting for, and nothing when nothing is needed', () => {
    expect(ask({ waiting: [{ org: 'Bright Futures', gig: 'Read' }], gig })!.title).toBe('Bright Futures has your application');
    expect(ask()).toBeNull();
  });
  it('knows what is missing', () => {
    expect(missingFrom({ ...full, skills: [], avatar_url: '' })).toEqual(['your skills', 'a photo']);
    expect(missingFrom(null)).toEqual([]);
  });
});

describe('An organisation’s next step', () => {
  const org = (over: any = {}) => orgStep({ org: { verification_status: 'verified', cac_number: 'RC1' }, work: [], applicants: { count: 0 }, unmarked: [], gigs: [], everPosted: true, ...over });
  const live = { id: 'g', title: 'Plant trees', date_start: soonDay };
  it('goes in order of who is waiting longest for them', () => {
    const applicants = { count: 3, first: { gig_id: 'g', gig: 'Plant trees' } };
    const work = [{ gig_id: 'g', application_id: 'a', name: 'Dami', gig: 'Flyer' }];
    expect(org({ work, applicants, gigs: [live] }).title).toBe('Dami sent you work');
    expect(org({ applicants, unmarked: [live], gigs: [live] })).toMatchObject({ title: '3 people want to help', to: '/dashboard/org/gigs/g/applicants' });
    expect(org({ unmarked: [live] }).title).toBe('Say who came');
  });
  it('asks for what is missing before the first gig', () => {
    expect(org({ org: { verification_status: 'rejected', rejection_reason: 'The number is wrong.' } }).text).toBe('The number is wrong.');
    expect(org({ org: { verification_status: 'pending' } }).button).toBe('Get checked');
    expect(org({ org: { verification_status: 'pending', proof: { leader: 'Ada' } } }).title).toBe('Write your first gig now');
    expect(org({ here: [{ gig_id: 'g', gig: 'Food boxes', names: ['Sade Bello'] }], applicants: { count: 3, first: { gig_id: 'g' } } }).title).toBe('Sade Bello checked in');
    expect(org({ org: { verification_status: 'pending', cac_number: 'RC1' } }).title).toBe('Write your first gig now');
    expect(org({ everPosted: false }).title).toBe('Post your first gig');
    expect(org().title).toBe('Need people again?');
    expect(org({ gigs: [live] })).toMatchObject({ title: 'Plant trees', button: 'Open the gig' });
  });
});
