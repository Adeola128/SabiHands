import { supabase } from './supabase';

export interface VerificationDoc {
  name: string;
  url: string;
}

/** The files an organisation sent us. They are private, so each link only works for an hour. */
export const getVerificationDocs = async (orgUserId: string): Promise<VerificationDoc[]> => {
  const files = supabase.storage.from('verification_documents');
  const { data, error } = await files.list(orgUserId);
  if (error) throw error;
  if (!data?.length) return [];

  const { data: links, error: linkError } = await files.createSignedUrls(data.map((file) => `${orgUserId}/${file.name}`), 3600);
  if (linkError) throw linkError;
  return data.map((file, i) => ({ name: file.name, url: links[i]?.signedUrl ?? '' }));
};
