import { NIGERIA_STATES } from '../utils/constants';

export interface Choice { value: string; label: string }
// `value` is what is saved, and what older accounts already have. Only change `label`.
const list = (...rows: Array<string | [string, string]>): Choice[] => rows.map((row) => (typeof row === 'string' ? { value: row, label: row } : { value: row[0], label: row[1] }));

export const GOALS = list(
  ['Gain practical experience', 'Get experience'], ['Help my local community', 'Help my community'], ['Meet like-minded people', 'Meet people'], ['Build my professional portfolio', 'Build my portfolio'],
  'Learn a new skill', 'Get a certificate', ['Get closer to a job', 'Get closer to a job'], ['School or course hours', 'Hours for school or a course'], 'Get a reference', 'Give back', 'Use my free time well',
);
export const CAUSES = list(
  ['Education & Mentorship', 'Education'], ['Tech Empowerment', 'Tech'], ['Environment & Climate', 'Environment'], ['Health & Wellness', 'Health'], ['Poverty Alleviation', 'Poverty'], ['Arts & Culture', 'Arts and culture'],
  ['Children & Youth', 'Children and youth'], ['Women & Girls', 'Women and girls'], ['Food & Hunger', 'Food'], ['Community Development', 'Community'], ['Jobs & Skills', 'Jobs and skills'], ['Mental Health', 'Mental health'],
  ['Disability & Inclusion', 'Disability'], ['Older People', 'Older people'], ['Human Rights & Justice', 'Justice'], ['Farming & Agriculture', 'Farming'], 'Animals', 'Sports', ['Faith', 'Faith'], ['Disaster Relief', 'Emergencies'],
);
export const SKILLS = list(
  ['Physical Event Support', 'Events'], ['Teaching & Tutoring', 'Teaching'], ['Writing & Content', 'Writing'], ['Social Media & Marketing', 'Social media'], ['Design & UI/UX', 'Design'], ['Web/App Development', 'Websites and apps'],
  ['Data Entry & Admin', 'Admin'], ['Project Management', 'Running projects'], ['Public Speaking & Hosting', 'Speaking'], 'Photography', ['Video Editing', 'Video editing'], 'Fundraising', ['Research & Surveys', 'Research'],
  ['Bookkeeping & Finance', 'Bookkeeping'], ['Customer Service', 'Customer service'], ['Health & First Aid', 'First aid'], ['Cooking & Catering', 'Cooking'], ['Driving & Delivery', 'Driving'], ['Languages & Translation', 'Languages'],
  ['Data Analysis', 'Data'], ['Building & Repairs', 'Repairs'], ['Counselling & Listening', 'Listening'],
);
export const DOING = list('Student', 'NYSC corps member', 'Working', 'Running my own business', 'Looking for work', 'Just finished school');
export const HEARD = list('A friend', 'WhatsApp', 'Instagram', 'LinkedIn', 'TikTok', ['X', 'X (Twitter)'], 'Facebook', 'Google', ['School', 'My school'], 'An organisation', 'An event');
export const MODES = list(['any', 'Both are fine'], ['in_person', 'In person'], ['remote', 'From home']);
export const DAYS = list(['any', 'Any day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends']);

export const ORG_TYPES = list(
  'NGO', ['Community Initiative', 'Community group'], 'Foundation', ['Faith Group', 'Church, mosque or faith group'], ['Education', 'School or university'], ['Student Group', 'Student club'], ['Social Enterprise', 'Social enterprise'],
  'Company', 'Startup', ['Health', 'Hospital or clinic'], ['Government', 'Government agency'], ['International Organisation', 'International organisation'],
);
export const NEEDS = list(
  'People at our events', 'Teachers and mentors', 'Design and social media', 'Website and tech help', 'Writing and reports', 'Photos and video', 'Fundraising', 'Admin and data entry', 'Health workers', 'Drivers and delivery', 'People who stay for months',
);
/** What a gig is about. An organisation can also type its own. */
export const CATEGORIES = [
  'Education & Mentorship', 'Children & Youth', 'Health & Medical', 'Environment', 'Community & Social Work', 'Food & Relief', 'Technology', 'Design', 'Writing & Communications', 'Events & Logistics', 'Arts & Culture', 'Women & Girls',
  'Disability & Inclusion', 'Sports', 'Animals & Farming', 'Finance & Legal',
];

export const ABROAD = 'Outside Nigeria';
export const PLACES = [...NIGERIA_STATES, ABROAD];
/** "Ibadan" and "Oyo" are saved as "Ibadan, Oyo". The town comes first: matching starts there. */
export const joinPlace = (town: string, state: string) => {
  const own = town.replace(/\s+/g, ' ').replace(/[,\s]+$/, '').trim();
  if (state === ABROAD) return own || ABROAD; // "Accra, Ghana" says it already
  return !own || own.toLowerCase().replace(/ state$/, '') === state.toLowerCase() ? state || own : [own, state].filter(Boolean).join(', ');
};
export const splitPlace = (place: string) => {
  const parts = place.split(',').map((part) => part.trim()).filter(Boolean);
  const state = PLACES.find((one) => one.toLowerCase() === parts[parts.length - 1]?.toLowerCase().replace(/ state$/, '')) ?? '';
  return { state, town: (state ? parts.slice(0, -1) : parts).join(', ') };
};

const MOST = 5;
const LONGEST = 60;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** What someone typed, tidied. "tech, baking" becomes two answers, and "tech" becomes the choice we already have. */
export const typedAnswers = (text: string, options: Choice[], one = false): string[] => {
  const parts = (one ? [text] : text.split(/[,;\n]+/)).map((part) => part.replace(/\s+/g, ' ').trim().slice(0, LONGEST).trim()).filter((part) => /[\p{L}\p{N}]/u.test(part));
  const found = parts.map((part) => options.find((option) => same(option.label, part) || same(option.value, part))?.value ?? part);
  return found.filter((part, i) => found.findIndex((other) => same(other, part)) === i);
};
/** Everything chosen, with what is still in the box added */
export const withTyped = (picked: string[], typing: string, options: Choice[], one = false): string[] => {
  const typed = typedAnswers(typing, options, one);
  if (one) return typed.length ? typed.slice(0, 1) : picked;
  const known = (value: string) => options.some((option) => option.value === value);
  const all = [...picked, ...typed.filter((value) => !picked.some((other) => same(other, value)))];
  let own = 0;
  return all.filter((value) => known(value) || ++own <= MOST);
};

// The words people choose and the words gigs are filed under differ. Both are turned into one topic to compare them.
// The database has the same list in public.topic_of(). Change both together.
const TOPICS: Array<[string, RegExp]> = [
  ['technology', /tech|digital|coding|software|web\/app/], ['health', /health|medic|wellness|first aid/], ['education', /educat|mentor|school|teach|literacy|tutor|child|youth|young/], ['environment', /environ|climate|clean|recycl/],
  ['animals', /animal|agric|farm/], ['women', /women|girl|gender/], ['disability', /disab|inclusion/], ['relief', /food|hunger|poverty|relief|homeless/], ['community', /community|older|elder|peace|faith/], ['legal', /rights|justice|legal|governance/],
  ['arts', /arts|culture|music|film/], ['sport', /sport|fitness/], ['jobs', /jobs|career|business/], ['design', /design|creative/], ['writing', /writing|communication/], ['events', /event/],
];
export const topicOf = (words?: string | null): string | null => {
  const text = (words ?? '').trim().toLowerCase();
  if (!text || text === 'other' || text === 'not set') return null;
  return TOPICS.find(([, about]) => about.test(text))?.[0] ?? text;
};

/** Saved answers, in the words people chose them by */
export const inWords = (values: string[], options: Choice[]) => values.map((value) => options.find((option) => option.value === value)?.label ?? value);
