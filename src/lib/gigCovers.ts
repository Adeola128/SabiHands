import { img } from '../redesign/helpers';

export const GIG_COVERS = ['health', 'laptop', 'kids', 'friends'].map(img);
const [HEALTH, LAPTOP, KIDS, FRIENDS] = GIG_COVERS;

const BY_CATEGORY: Record<string, string> = {
  Technology: LAPTOP,
  'Writing & Communications': LAPTOP,
  Design: LAPTOP,
  'Finance & Legal': LAPTOP,
  'Education & Mentorship': KIDS,
  'Health & Medical': HEALTH,
};

/** The photo we start with. It follows the category, so a reading club doesn't show a vaccination. */
export const coverForCategory = (category: string) => BY_CATEGORY[category] ?? FRIENDS;
