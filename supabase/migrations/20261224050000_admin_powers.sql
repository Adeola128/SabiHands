-- Lets a real admin do two things the HQ pages already offer: take down a gig, and open the documents
-- an organisation sent for verification. Changes no existing rows. Safe to run more than once.

ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

DROP POLICY IF EXISTS "Admins can update all gigs" ON public.gigs;
CREATE POLICY "Admins can update all gigs" ON public.gigs FOR UPDATE TO authenticated
  USING (public.get_user_role(auth.uid()) = 'admin') WITH CHECK (public.get_user_role(auth.uid()) = 'admin');

DROP POLICY IF EXISTS "Admins can view verification documents" ON storage.objects;
CREATE POLICY "Admins can view verification documents" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'verification_documents' AND public.get_user_role(auth.uid()) = 'admin');

-- An organisation cannot put a gig back up after an admin took it down
CREATE OR REPLACE FUNCTION public.keep_taken_down()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.status = 'rejected' AND auth.uid() IS NOT NULL
     AND public.get_user_role(auth.uid()) IS DISTINCT FROM 'admin' THEN
    NEW.status := OLD.status;
    NEW.rejection_reason := OLD.rejection_reason;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.keep_taken_down() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS keep_taken_down ON public.gigs;
CREATE TRIGGER keep_taken_down BEFORE UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.keep_taken_down();

NOTIFY pgrst, 'reload schema';
