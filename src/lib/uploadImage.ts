import { supabase } from './supabase';
import { plain } from './plain';

/** Phone photos can be 8 MB and lie on their side. This turns them upright and makes them small enough for a weak network. */
const lighter = async (file: File): Promise<File> => {
  if (!/^image\/(jpe?g|webp|heic|heif)$/i.test(file.type)) return file; // logos keep their see-through background
  try {
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
};

/** Upright, light, and something every browser can show */
export const uploadable = async (file: File): Promise<File> => {
  const ready = await lighter(file);
  if (/^image\/hei[cf]/i.test(ready.type) || /\.hei[cf]$/i.test(ready.name)) throw new Error('We couldn’t open that photo. Try a JPG or PNG.'); // most browsers can't show these
  return ready;
};

export const uploadImage = async (file: File, folder: string = 'general'): Promise<string> => {
  try {
    file = await uploadable(file);
    const fileExt = file.name.split('.').pop();
    const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
    const filePath = `${folder}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('public-images')
      .upload(filePath, file);

    if (uploadError) {
      throw uploadError;
    }

    const { data } = supabase.storage
      .from('public-images')
      .getPublicUrl(filePath);

    return data.publicUrl;
  } catch (error: any) {
    console.error('Error uploading image: ', error.message);
    throw new Error(plain(error, 'That didn’t upload. Try again.'));
  }
};
