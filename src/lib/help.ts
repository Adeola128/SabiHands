import { useCallback, useEffect, useState } from 'react';
import { lastTrouble } from './net';
import { Broke } from './plain';
import { supabase } from './supabase';
import { uploadable } from './uploadImage';

export type HelpKind = 'question' | 'broken' | 'unsafe' | 'chase' | 'when';
export interface Reply { id: string; from_ralvo: boolean; body: string; created_at: string }
export interface Question {
  id: string; kind: HelpKind; message: string; gig_title: string | null; application_id: string | null; page: string | null; problem: string | null; device: string | null;
  files: string[]; created_at: string; last_at: string; closed: boolean; fresh: boolean; replies: Reply[];
}

const call = async <T,>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
  const { data, error } = await supabase.rpc(name, args);
  if (!error) return data as T;
  if (error.code === 'P0001') throw new Error(error.message);
  throw new Broke(navigator.onLine === false ? 'You’re offline. Your words are still here, so send them when your data is back.' : 'That didn’t send. Your words are still here, so try again.');
};

/** "Android, Chrome". Enough to find a fault, and nothing that points to one person. */
export const deviceName = (agent = navigator.userAgent): string => {
  const system = /iPhone|iPad/.test(agent) ? 'iPhone' : /Android/.test(agent) ? 'Android' : /Windows/.test(agent) ? 'Windows' : /Mac/.test(agent) ? 'Mac' : /Linux|CrOS/.test(agent) ? 'Computer' : 'Another device';
  const browser = /OPR|Opera/.test(agent) ? 'Opera' : /SamsungBrowser/.test(agent) ? 'Samsung Internet' : /Edg/.test(agent) ? 'Edge' : /FxiOS|Firefox/.test(agent) ? 'Firefox' : /CriOS|Chrome/.test(agent) ? 'Chrome' : /Safari/.test(agent) ? 'Safari' : 'another browser';
  return `${system}, ${browser}`;
};

const PAGES: [RegExp, string][] = [
  [/\/gigs\/new$/, 'Post a gig'], [/\/gigs\/[^/]+\/edit$/, 'Edit a gig'], [/\/apply$/, 'Apply for a gig'], [/\/applicants$/, 'Applicants'], [/\/attendance$/, 'Who came'], [/\/certificates/, 'Certificates'],
  [/\/volunteers\/[^/]+$/, 'A volunteer’s work'], [/\/my-gigs\/[^/]+$/, 'My gig'], [/\/my-gigs$/, 'My Gigs'], [/\/check-in/, 'Check in'], [/\/applications$/, 'Applications'], [/\/gigs\/[^/]+$/, 'A gig'], [/\/gigs$/, 'Gigs'],
  [/\/messages$/, 'Messages'], [/\/community/, 'Community'], [/\/notifications$/, 'Notifications'], [/\/profile$/, 'Profile'], [/\/visibility$/, 'Who can see me'], [/\/settings$/, 'Settings'], [/\/team$/, 'Team'], [/\/impact$/, 'Impact'],
  [/\/invitations$/, 'Invitations'], [/\/help/, 'Help'], [/\/dashboard/, 'Home'],
];
export const pageName = (path: string) => PAGES.find(([shape]) => shape.test(path))?.[1] ?? 'Another page';

interface Ask { kind: 'question' | 'broken' | 'unsafe'; words: string; application?: string | null; page?: string; files?: string[]; problem?: string }
export const askForHelp = ({ kind, words, application, page, files, problem }: Ask) => call<string>('ask_for_help', {
  kind, words, application: application ?? null, page: page ?? null, files: files ?? [], device: deviceName(),
  // Only a fault carries what broke. A safety report never does.
  problem: kind === 'broken' ? problem || lastTrouble() || null : null,
});
export const askThem = (application: string, about: 'reply' | 'when') => call<string>('ask_them', { application, about });
export const addToHelp = (question: string, words: string) => call('add_to_help', { question, words });
export const closeHelp = (question: string) => call('close_help', { question });
export const seenHelp = (question: string) => call('seen_help', { question }).then(() => window.dispatchEvent(new Event('help-seen')), () => {});

export const useMyHelp = (person?: string) => {
  const [list, setList] = useState<Question[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    if (!person) return;
    try {
      setList(await call<Question[]>('my_help'));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [person]);
  useEffect(() => { void reload(); }, [reload]);
  return { list, failed, reload };
};

export const isAsk = (one: Question) => one.kind === 'chase' || one.kind === 'when';
const firstLine = (text: string) => {
  const line = text.trim().split('\n')[0];
  return line.length > 64 ? `${line.slice(0, 62).replace(/\s+\S*$/, '')}…` : line;
};
export const titleOf = (one: Pick<Question, 'kind' | 'message' | 'page'>) => (one.kind === 'unsafe' ? 'Something felt unsafe' : one.kind === 'broken' && one.page && /didn’t work\.$/.test(one.message.split('\n')[0]) ? `“${one.page}” didn’t work` : firstLine(one.message));

/** Private pictures. Only the person who added them and the Ralvo team can open them. */
export const addHelpPicture = async (person: string, file: File) => {
  const ready = await uploadable(file);
  if (!/^image\//.test(ready.type)) throw new Error('Choose a picture, like a photo or a screenshot.');
  if (ready.size > 10 * 1048576) throw new Error('That picture is too big. Keep it under 10 MB.');
  const path = `${person}/${crypto.randomUUID()}.${ready.type.split('/')[1].replace(/[^a-z0-9]/g, '') || 'jpg'}`;
  const { error } = await supabase.storage.from('help_files').upload(path, ready, { contentType: ready.type });
  if (error) throw new Broke('That picture didn’t upload. Try again, or send your words without it.');
  return path;
};
export const useHelpPictures = (paths: string[]) => {
  const [links, setLinks] = useState<string[]>([]);
  const key = paths.join('|');
  useEffect(() => {
    setLinks([]);
    if (!key) return;
    let on = true;
    void supabase.storage.from('help_files').createSignedUrls(key.split('|'), 3600).then(({ data }) => { if (on) setLinks((data ?? []).flatMap((one) => (one.signedUrl ? [one.signedUrl] : []))); });
    return () => { on = false; };
  }, [key]);
  return links;
};
