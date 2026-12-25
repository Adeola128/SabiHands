import { supabase } from './supabase';

/** What someone tells only the Ralvo team when they join. Joining never waits on it or fails because of it. */
export const keepJoining = async (userId: string, answers: { doing?: string; heard?: string; needs?: string[] }) => {
  const said = Object.fromEntries(Object.entries(answers).filter(([, answer]) => answer?.length));
  if (!Object.keys(said).length) return;
  try {
    const { error } = await supabase.from('joining_answers').upsert({ user_id: userId, ...said }, { onConflict: 'user_id' });
    if (error) console.error('Could not keep the last answers', error);
  } catch (error) {
    console.error('Could not keep the last answers', error);
  }
};
