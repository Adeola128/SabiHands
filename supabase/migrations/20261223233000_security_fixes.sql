-- Closes three holes. Changes no existing accounts, gigs or applications. Safe to run more than once.

-- 1. Nobody can sign up as an admin. The browser may only ask for "organization"; anything else is a volunteer.
--    To make someone an admin, change their role in public.users from the Supabase dashboard.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  assigned_role public.user_role := CASE
    WHEN new.raw_user_meta_data->>'role' = 'organization' THEN 'organization'::public.user_role
    ELSE 'volunteer'::public.user_role END;
  raw_name TEXT := COALESCE(new.raw_user_meta_data->>'full_name', 'User');
BEGIN
  INSERT INTO public.users (id, email, role) VALUES (new.id, new.email, assigned_role);

  IF assigned_role = 'volunteer' THEN
    INSERT INTO public.volunteer_profiles (user_id, full_name, interests)
    VALUES (new.id, raw_name,
      ARRAY(SELECT jsonb_array_elements_text(COALESCE(new.raw_user_meta_data->'interests', '[]'::jsonb))));
  ELSE
    INSERT INTO public.organizations (user_id, name, org_type, cac_number)
    VALUES (new.id, raw_name, new.raw_user_meta_data->>'org_type', new.raw_user_meta_data->>'cac_number');
  END IF;
  RETURN new;
END;
$$;

-- 2. Only the organisation can accept an application. A volunteer can apply, or withdraw.
--    The one exception: the organisation that owns the gig invited them.
--    The name matters: this must run before on_application_status_change, which sends the notifications.
CREATE OR REPLACE FUNCTION public.guard_application()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  owns_gig BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF; -- the dashboard and server functions

  IF TG_OP = 'INSERT' THEN
    IF NEW.status::TEXT <> 'accepted' OR NOT EXISTS (
      SELECT 1 FROM public.invitations i JOIN public.gigs g ON g.id = i.gig_id AND g.organization_id = i.org_id
      WHERE i.gig_id = NEW.gig_id AND i.volunteer_id = NEW.volunteer_id AND i.status IN ('pending', 'accepted')
    ) THEN
      NEW.status := 'pending';
    END IF;
    RETURN NEW;
  END IF;

  NEW.gig_id := OLD.gig_id;
  NEW.volunteer_id := OLD.volunteer_id;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT EXISTS (
      SELECT 1 FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id
      WHERE g.id = OLD.gig_id AND o.user_id = auth.uid()
    ) INTO owns_gig;
    IF NOT owns_gig AND NEW.status::TEXT IS DISTINCT FROM 'withdrawn' THEN
      RAISE EXCEPTION 'Only the organisation can decide on this application.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_application() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_application ON public.applications;
CREATE TRIGGER guard_application BEFORE INSERT OR UPDATE ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.guard_application();

-- 3. An invitation must be for the organisation's own gig, and cannot be moved to another gig or person
CREATE OR REPLACE FUNCTION public.guard_invitation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM public.gigs g WHERE g.id = NEW.gig_id AND g.organization_id = NEW.org_id) THEN
      RAISE EXCEPTION 'You can only invite people to your own gigs.';
    END IF;
    NEW.status := 'pending';
  ELSE
    NEW.gig_id := OLD.gig_id;
    NEW.org_id := OLD.org_id;
    NEW.volunteer_id := OLD.volunteer_id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_invitation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_invitation ON public.invitations;
CREATE TRIGGER guard_invitation BEFORE INSERT OR UPDATE ON public.invitations
  FOR EACH ROW EXECUTE FUNCTION public.guard_invitation();

NOTIFY pgrst, 'reload schema';
