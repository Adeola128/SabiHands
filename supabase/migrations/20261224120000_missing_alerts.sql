-- Alerts inside the app for the moments that only sent an email before:
-- a certificate, work sent in, changes asked for, and work approved.
-- An alert that fails must never stop the thing it is about.

CREATE OR REPLACE FUNCTION public.alert_certificate_issued() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.volunteer_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, channel, payload)
    VALUES (NEW.volunteer_id, 'certificate_issued', 'in_app', jsonb_build_object('certificate_id', NEW.id, 'gig_id', NEW.gig_id));
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Certificate alert not saved: %', SQLERRM;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.alert_work() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE who UUID; what TEXT;
BEGIN
  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status <> 'pending') THEN
    what := 'work_submitted';
    SELECT o.user_id INTO who FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id WHERE g.id = NEW.gig_id;
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('approved', 'rejected') THEN
    what := CASE WHEN NEW.status = 'approved' THEN 'work_approved' ELSE 'work_returned' END;
    who := NEW.volunteer_id;
  END IF;
  IF who IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, channel, payload)
    VALUES (who, what, 'in_app', jsonb_build_object('application_id', NEW.application_id, 'gig_id', NEW.gig_id, 'volunteer_id', NEW.volunteer_id));
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Work alert not saved: %', SQLERRM;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.alert_certificate_issued(), public.alert_work() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS alert_certificate_issued ON public.certificates;
CREATE TRIGGER alert_certificate_issued AFTER INSERT ON public.certificates FOR EACH ROW EXECUTE FUNCTION public.alert_certificate_issued();

DROP TRIGGER IF EXISTS alert_work ON public.submissions;
CREATE TRIGGER alert_work AFTER INSERT OR UPDATE OF status ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.alert_work();
