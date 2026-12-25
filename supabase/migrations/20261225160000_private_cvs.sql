-- A CV holds a phone number and often a home address. Now only three can open one: the person it belongs to,
-- an organisation they applied to with it, and the Ralvo team.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('cvs', 'cvs', FALSE, 5242880, ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
  ON CONFLICT (id) DO UPDATE SET public = FALSE, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- A file sits in its owner's folder: "<person>/<file>.pdf". An application keeps that address, with the file's name after "#".
CREATE OR REPLACE FUNCTION public.may_open_cv(file TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    split_part(file, '/', 1) = auth.uid()::TEXT
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id JOIN public.organizations o ON o.id = g.organization_id
      WHERE o.user_id = auth.uid() AND a.status::TEXT <> 'withdrawn'
        AND a.volunteer_id::TEXT = split_part(file, '/', 1) AND split_part(a.resume_url, '#', 1) = file));
$$;
CREATE OR REPLACE FUNCTION public.cv_in_use(file TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.applications a WHERE a.volunteer_id = auth.uid() AND a.status::TEXT <> 'withdrawn' AND split_part(a.resume_url, '#', 1) = file);
$$;
REVOKE ALL ON FUNCTION public.may_open_cv(TEXT), public.cv_in_use(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.may_open_cv(TEXT), public.cv_in_use(TEXT) TO authenticated;

DROP POLICY IF EXISTS "Add your own CV" ON storage.objects;
CREATE POLICY "Add your own CV" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'cvs' AND split_part(name, '/', 1) = auth.uid()::TEXT);
DROP POLICY IF EXISTS "Open a CV you may see" ON storage.objects;
CREATE POLICY "Open a CV you may see" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'cvs' AND public.may_open_cv(name));
-- You can delete your CV, unless an organisation is still reading it with your application
DROP POLICY IF EXISTS "Delete your own CV" ON storage.objects;
CREATE POLICY "Delete your own CV" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'cvs' AND split_part(name, '/', 1) = auth.uid()::TEXT AND NOT public.cv_in_use(name));

-- An organisation may update applications to its gigs, so it could have pointed one at a CV it was never sent
CREATE OR REPLACE FUNCTION public.keep_cv() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM OLD.volunteer_id THEN
    NEW.resume_url := OLD.resume_url;
    NEW.cv_url := OLD.cv_url;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.keep_cv() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS keep_cv ON public.applications;
CREATE TRIGGER keep_cv BEFORE UPDATE OF resume_url, cv_url ON public.applications FOR EACH ROW EXECUTE FUNCTION public.keep_cv();
NOTIFY pgrst, 'reload schema';
