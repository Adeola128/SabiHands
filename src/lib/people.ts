import { toast } from 'react-hot-toast';
import { supabase } from './supabase';

export interface Work { gig: string; org: string; org_slug?: string; on?: string; hours?: number; code?: string }
export interface PublicProfile {
  slug: string; name: string; headline?: string; state?: string; photo?: string; cover?: string; joined?: string;
  about?: string; why?: string; education?: string; skills?: string[]; causes?: string[]; free?: string; mode?: string;
  work?: Work[]; comments?: { text: string; org: string; gig: string }[];
  open: boolean; listed: boolean; mine?: boolean;
  /** Only a verified organisation gets this. An invitation needs it. */
  id?: string;
}
export interface PersonCard { slug: string; name: string; headline?: string | null; state?: string | null; photo?: string | null; gigs: number; skills?: string[] }
export interface Visibility { open: boolean; answered: boolean; adult: boolean; slug: string | null; name: string; headline?: string | null; photo?: string | null; hidden: string[]; missing: string[] }

/** What a volunteer can hide. The database keeps the same names. */
export const PARTS: [key: string, label: string][] = [
  ['photo', 'Photo'],
  ['work', 'Confirmed work'],
  ['comments', 'What organisations said'],
  ['about', 'About me'],
  ['skills', 'Skills and causes'],
  ['education', 'Education'],
  ['free', 'When I’m free'],
];
/** What Google needs before a page is worth listing */
export const NEEDS: [key: string, label: string][] = [
  ['name', 'Your first and last name'],
  ['headline', 'A line on what you do'],
  ['state', 'Your state'],
  ['skills', 'Two skills or more'],
  ['about', 'A few lines about you, or one confirmed gig'],
];

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
export const initialsOf = (name: string) => name.trim().split(/\s+/).map((word) => word[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'R';
export const inState = (state?: string | null) => (!state ? '' : state === 'Abuja' ? 'Abuja' : `${state} State`);
export const profileUrl = (slug: string) => `https://www.ralvo.com.ng/volunteer/${slug}`;
export const monthOf = (when?: string) => (when ? new Date(when).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', month: 'long', year: 'numeric' }) : '');
export const hoursOf = (work: Work[]) => work.reduce((sum, one) => sum + (one.hours ?? 0), 0);
export const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

const FREE: Record<string, string> = { weekdays: 'Weekdays', weekends: 'Weekends', evenings: 'Evenings' };
/** Only what they chose. "Any" is what everyone starts with, so it says nothing about them. */
export const freeLines = ({ free, mode, state }: Pick<PublicProfile, 'free' | 'mode' | 'state'>) => {
  const where = state === 'Abuja' ? 'in Abuja' : state ? `in ${state} State` : 'in person';
  return [free && (FREE[free] ?? ''), mode === 'remote' ? 'Remote' : mode === 'hybrid' ? `Remote, or ${where}` : mode === 'in_person' ? where[0].toUpperCase() + where.slice(1) : ''].filter(Boolean) as string[];
};

/** The words Google and chat previews show. api/page.js says the same thing. */
export const profileTitle = (one: Pick<PublicProfile, 'name' | 'skills' | 'state'>) => `${[one.name, [one.skills?.[0], inState(one.state)].filter(Boolean).join(', ')].filter(Boolean).join(': ')} | Ralvo`;

/** The server puts the page's facts inside it, so strangers see it without a second wait. Used once, then asked fresh. */
let given: PublicProfile | null = (() => {
  try { return JSON.parse(document.getElementById('page-data')?.textContent ?? 'null'); } catch { return null; }
})();

export const getProfile = async (slug: string, signedIn = false): Promise<PublicProfile | null> => {
  const now = given;
  given = null;
  if (now && now.slug === slug && !signedIn) return now;
  const { data, error } = await supabase.rpc('public_profile', { who: slug }, { get: true });
  if (error) throw error;
  return data;
};

/** Opens the phone's own share sheet, or copies the link where there isn't one */
export const shareLink = async (url: string, title: string) => {
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
    }
  }
  await copyLink(url);
};
export const copyLink = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url);
    toast.success('Link copied');
  } catch {
    toast.error('We couldn’t copy it. Press and hold the link to copy it yourself.');
  }
};
