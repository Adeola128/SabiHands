-- Run this after the old CVs have moved and the new pages are live. The open folder stops taking CVs.
DROP POLICY IF EXISTS "Authenticated users can upload images" ON storage.objects;
CREATE POLICY "Authenticated users can upload images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'public-images' AND split_part(name, '/', 1) NOT IN ('resumes', 'volunteer-resumes'));
