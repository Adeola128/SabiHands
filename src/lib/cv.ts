import toast from 'react-hot-toast';
import { asError, Broke } from './plain';
import { nameFile, readFile, sayBytes } from './place';
import { supabase } from './supabase';

const LIMIT = 5 * 1024 * 1024;
// Phones often don't know what a Word file is, so the ending decides
const KINDS: Record<string, string> = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const ending = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';

/** What's wrong with this file, or nothing */
export const cvProblem = (file: File): string =>
  !KINDS[ending(file.name)] ? 'Choose a PDF or a Word file.' : file.size > LIMIT ? `That file is ${sayBytes(file.size)}. Keep it under 5 MB.` : file.size === 0 ? 'That file is empty. Choose another one.' : '';

/** Older CVs were kept as open web addresses. New ones are "<person>/<file>.pdf", which opens nothing by itself. */
export const isPrivateCv = (address?: string | null) => !!address && /^[0-9a-f-]{36}\//i.test(address);
export const cvName = (address?: string | null) => (address && new URLSearchParams(address.split('#')[1] ?? '').get('name')) || 'CV';

export const uploadCv = async (person: string, file: File): Promise<string> => {
  const wrong = cvProblem(file);
  if (wrong) throw new Error(wrong);
  const kind = ending(file.name);
  const path = `${person}/${crypto.randomUUID()}.${kind}`;
  const { error } = await supabase.storage.from('cvs').upload(path, file, { contentType: KINDS[kind] });
  if (error) throw asError(error, 'Your CV didn’t upload. Try again.');
  return nameFile(path, file.name, file.size);
};

/** Goes quietly: the row no longer points to it, and nobody else can open it either way */
export const removeCv = async (address: string) => {
  if (isPrivateCv(address)) await supabase.storage.from('cvs').remove([readFile(address).url]).catch(() => {});
};

/** Opens a CV with a link that stops working after 5 minutes */
export const openCv = async (address: string) => {
  if (!isPrivateCv(address)) {
    if (/^https:\/\//i.test(address)) window.open(address, '_blank', 'noopener');
    return;
  }
  // Phones only allow a new tab at the moment of the tap, so it opens first and gets its address after
  const tab = window.open('', '_blank');
  if (tab) tab.opener = null;
  try {
    const { data, error } = await supabase.storage.from('cvs').createSignedUrl(readFile(address).url, 300);
    if (error || !data?.signedUrl) throw new Broke('We couldn’t open that CV. Try again.');
    if (tab) tab.location.replace(data.signedUrl);
    else window.location.assign(data.signedUrl);
  } catch (error) {
    tab?.close();
    toast.error((error as Error).message);
  }
};
