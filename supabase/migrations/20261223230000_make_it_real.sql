-- Gives the app real information to show, and makes "Verified" mean something.
-- Safe to run more than once.

-- 1. What organisations already type when they post a gig, but the app could not save
ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS skills_required TEXT[];
ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS volunteers_needed INTEGER CHECK (volunteers_needed > 0);

-- 2. How many places are taken. Only the number is shared, never who applied.
CREATE OR REPLACE FUNCTION public.gig_places(gig_ids UUID[])
RETURNS TABLE (gig_id UUID, taken INTEGER)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.gig_id, count(*)::INTEGER
  FROM public.applications a
  WHERE a.gig_id = ANY (gig_ids) AND a.status::TEXT IN ('accepted', 'completed', 'certified')
  GROUP BY a.gig_id;
$$;
REVOKE ALL ON FUNCTION public.gig_places(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gig_places(UUID[]) TO anon, authenticated;

-- 3. Real check-in: only the accepted volunteer, only from an hour before the start until the end
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.check_in(application UUID)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  mine RECORD;
  closes TIMESTAMPTZ;
BEGIN
  SELECT a.id, a.status::TEXT AS status, a.checked_in_at, g.date_start, g.date_end
    INTO mine
    FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id
    WHERE a.id = application AND a.volunteer_id = auth.uid();

  IF NOT FOUND OR mine.status <> 'accepted' THEN
    RAISE EXCEPTION 'You can only check in to a gig that accepted you.';
  END IF;
  IF mine.checked_in_at IS NOT NULL THEN
    RETURN mine.checked_in_at;
  END IF;
  IF mine.date_start IS NULL THEN
    RAISE EXCEPTION 'This gig has no date yet.';
  END IF;

  -- With no end time, check-in closes at midnight in Nigeria
  closes := coalesce(mine.date_end,
    (date_trunc('day', mine.date_start AT TIME ZONE 'Africa/Lagos') + INTERVAL '1 day') AT TIME ZONE 'Africa/Lagos');
  IF now() < mine.date_start - INTERVAL '1 hour' THEN
    RAISE EXCEPTION 'Check-in opens one hour before the gig starts.';
  END IF;
  IF now() > closes THEN
    RAISE EXCEPTION 'Check-in has closed. Ask the organiser to mark you present.';
  END IF;

  UPDATE public.applications SET checked_in_at = now() WHERE id = mine.id;
  RETURN now();
END;
$$;
REVOKE ALL ON FUNCTION public.check_in(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_in(UUID) TO authenticated;

-- Nobody can write the check-in time by hand, except through check_in() or the dashboard
CREATE OR REPLACE FUNCTION public.protect_check_in()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    NEW.checked_in_at := CASE WHEN TG_OP = 'UPDATE' THEN OLD.checked_in_at END;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_check_in ON public.applications;
CREATE TRIGGER protect_check_in BEFORE INSERT OR UPDATE ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.protect_check_in();

-- 4. An organisation starts as "pending" and cannot verify itself
CREATE OR REPLACE FUNCTION public.protect_verification()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() = NEW.user_id THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verification_status := 'pending';
      NEW.verified_at := NULL;
    ELSE
      NEW.verification_status := OLD.verification_status;
      NEW.verified_at := OLD.verified_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_verification ON public.organizations;
CREATE TRIGGER protect_verification BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.protect_verification();

-- 5. Only a verified organisation can publish a gig
CREATE OR REPLACE FUNCTION public.require_verified_org()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status::TEXT = 'published' AND (TG_OP = 'INSERT' OR OLD.status::TEXT IS DISTINCT FROM 'published')
     AND NOT EXISTS (
       SELECT 1 FROM public.organizations o
       WHERE o.id = NEW.organization_id AND o.verification_status::TEXT = 'verified'
     ) THEN
    RAISE EXCEPTION 'We need to verify your organisation before you can publish a gig.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS require_verified_org ON public.gigs;
CREATE TRIGGER require_verified_org BEFORE INSERT OR UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.require_verified_org();

NOTIFY pgrst, 'reload schema';
