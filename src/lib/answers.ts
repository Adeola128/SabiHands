/** The common questions. The public page and the Help page inside Ralvo both read them from here. */
export type Answer = [question: string, answer: string];

export const VOLUNTEERS: Answer[] = [
  ['Do I need a CV to apply for gigs?', 'You can join and build a profile without a CV. Some gigs do ask for one, and they say so before you apply.'],
  ['Are the gigs paid?', 'Most gigs are unpaid. They give you real experience, people who know your work, and proof of what you did. Some organisations cover transport or lunch, and the gig says so.'],
  ['How do I get my certificate?', 'When the gig is done, the organisation confirms that you came. Your certificate then appears in your profile, with a code that employers can check.'],
  ['Does Ralvo cost anything?', 'No. Ralvo is free for volunteers.'],
];

export const ORGANISATIONS: Answer[] = [
  ['How much does it cost to post a gig?', 'Nothing. Posting gigs, choosing volunteers and giving certificates are all free.'],
  ['How do we get verified?', 'Register, then add your CAC number. No CAC? Send a letter from someone who knows your group, like a school, a church, a mosque or a local government office, and we’ll call you. We check everyone before they can post.'],
  ['How do I know a volunteer is reliable?', 'Open their profile. You can see the gigs they have finished, their certificates and what other organisations said about them.'],
];

/** For people who are signed in: what to do, and where the button is */
export const VOLUNTEER_HELP: Answer[] = [
  ['They haven’t replied to my application', 'Give them 2 days. After that, open Applications and choose “Ask them to answer”. We’ll remind them for you.'],
  VOLUNTEERS[2],
  ['I can’t make it any more', 'Open the gig under My Gigs, choose “Get help”, then “I can’t come any more”. Tell them early, so they can ask someone else.'],
  ['I need more time to finish', 'Open the gig under My Gigs and choose “I need more time”. If they don’t answer in 2 days, you get the new date.'],
  ['How do I check in?', 'Open the gig under My Gigs on the day. “I’m here” shows one hour before it starts.'],
  VOLUNTEERS[0],
  VOLUNTEERS[1],
  VOLUNTEERS[3],
];
export const ORGANISATION_HELP: Answer[] = [
  ['A volunteer isn’t replying', 'Open the gig under Manage Gigs, open the volunteer, then choose “Get help”. We’ll ask them to answer you.'],
  ['How do we give certificates?', 'Open the gig under Manage Gigs. For work they sent, approve it. For a day they came, say who came first. Then you can give the certificate.'],
  ['The work isn’t what we asked for', 'Open the volunteer’s work and choose “Ask for changes”. You can do that twice. After that, ask us to look.'],
  ['We need to cancel a gig', 'Open the gig under Manage Gigs and choose “Cancel this gig”. Everyone who was coming gets your reason by email.'],
  ORGANISATIONS[1],
  ORGANISATIONS[0],
  ORGANISATIONS[2],
];

const SMALL = new Set(['the', 'and', 'but', 'for', 'are', 'was', 'not', 'isn', 'don', 'can', 'won', 'didn', 'haven', 'hasn', 'have', 'has', 'how', 'what', 'when', 'where', 'why', 'who', 'does', 'did', 'you', 'your', 'they', 'them', 'there', 'this', 'that', 'with', 'from', 'get', 'got', 'still', 'any', 'more', 'please', 'help', 'need', 'want', 'ralvo']);
/** Words people use for the same thing */
const SAME: string[][] = [
  ['certificate', 'cert', 'proof'], ['reply', 'replied', 'replying', 'answer', 'answered', 'respond', 'response', 'silent', 'ignore', 'ignoring', 'waiting'], ['money', 'paid', 'pay', 'salary', 'stipend', 'transport'],
  ['cost', 'price', 'free', 'fee', 'charge'], ['cancel', 'leave', 'quit', 'withdraw', 'stop', 'come', 'make'], ['late', 'time', 'deadline', 'extension', 'finish'], ['check', 'checkin', 'attendance', 'present'],
  ['verified', 'verify', 'verification', 'cac', 'approve', 'approved'], ['cv', 'resume'], ['apply', 'application', 'applied'],
];
const stem = (word: string) => word.replace(/(ing|ed|es|s)$/, '');
const wordsOf = (text: string) => text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((word) => (word.length > 2 || word === 'cv') && !SMALL.has(word));
const reach = (word: string) => [word, ...(SAME.find((group) => group.some((one) => stem(one) === stem(word))) ?? [])].map(stem);

/** Best matches first. Nothing typed gives everything back. */
export const findAnswers = (typed: string, all: Answer[]): Answer[] => {
  const asked = [...new Set(wordsOf(typed))];
  if (!asked.length) return typed.trim() ? [] : all;
  return all
    .map((one, at) => {
      const title = wordsOf(one[0]).map(stem);
      const body = wordsOf(one[1]).map(stem);
      const score = asked.reduce((sum, word) => {
        const near = reach(word);
        return sum + (title.includes(near[0]) ? 4 : near.some((w) => title.includes(w)) ? 3 : body.includes(near[0]) ? 1 : 0);
      }, 0);
      return { one, at, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, 4)
    .map(({ one }) => one);
};
