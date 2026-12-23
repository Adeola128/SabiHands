-- Makes the emails really go out, and makes sure only Ralvo's own database can ask for them.
-- Safe to run more than once.

-- 1. A random key, made here and kept in the vault. Nobody types it or sees it.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'email_key') THEN
    PERFORM vault.create_secret(gen_random_uuid()::TEXT || gen_random_uuid()::TEXT, 'email_key');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_email_key(candidate TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'email_key' AND decrypted_secret = candidate);
$$;
REVOKE ALL ON FUNCTION public.is_email_key(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_email_key(TEXT) TO service_role;

-- 2. One way to send. A mail problem must never stop someone signing up or applying.
CREATE OR REPLACE FUNCTION public.send_email(email TEXT, details JSONB DEFAULT '{}'::JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://menijtrnjpdwevmpkvjx.supabase.co/functions/v1/emails/' || email,
    body := details,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ralvo-key',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'email_key')),
    timeout_milliseconds := 60000);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Could not queue the % email: %', email, SQLERRM;
END;
$$;
REVOKE ALL ON FUNCTION public.send_email(TEXT, JSONB) FROM PUBLIC, anon, authenticated;

-- 3. Remembers who got a reminder, so nobody gets the same one every day
CREATE TABLE IF NOT EXISTS public.email_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_log_user_kind ON public.email_log (user_id, kind);
ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_log FROM anon, authenticated;
GRANT SELECT, INSERT ON public.email_log TO service_role;

-- 4. The emails that already had a trigger, now sent with the key
CREATE OR REPLACE FUNCTION public.webhook_email_welcome() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
  PERFORM public.send_email('welcome', jsonb_build_object('type', TG_OP, 'record', to_jsonb(NEW)));
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.webhook_email_new_gig() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published') THEN
    PERFORM public.send_email('new-gig', jsonb_build_object('type', TG_OP, 'record', to_jsonb(NEW),
      'old_record', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END));
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.handle_org_verification_webhook() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
    PERFORM public.send_email('org-verification',
      jsonb_build_object('type', 'UPDATE', 'record', to_jsonb(NEW), 'old_record', to_jsonb(OLD)));
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.invoke_email_certificate_issued() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
  PERFORM public.send_email('certificate-issued', jsonb_build_object('type', 'INSERT', 'record', to_jsonb(NEW)));
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.invoke_email_submission_received() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
  PERFORM public.send_email('submission-received', jsonb_build_object('type', 'INSERT', 'record', to_jsonb(NEW)));
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.invoke_email_submission_reviewed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.send_email('submission-reviewed',
      jsonb_build_object('type', 'UPDATE', 'record', to_jsonb(NEW), 'old_record', to_jsonb(OLD)));
  END IF;
  RETURN NEW;
END $$;

-- 5. Accepted, declined, and the ones nothing ever sent: a new application, and an invitation
CREATE OR REPLACE FUNCTION public.webhook_email_application_accepted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status::TEXT = 'pending' THEN
      PERFORM public.send_email('new-application', jsonb_build_object('type', 'INSERT', 'record',
        jsonb_build_object('gig_id', NEW.gig_id, 'volunteer_id', NEW.volunteer_id)));
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status::TEXT IN ('accepted', 'declined') THEN
    PERFORM public.send_email('application-' || NEW.status::TEXT, (
      SELECT jsonb_build_object('volunteer_email', u.email, 'volunteer_name', coalesce(v.full_name, 'Volunteer'),
        'gig_title', g.title, 'org_name', o.name, 'gig_date', g.date_start, 'gig_location', g.location,
        'gig_url', 'https://www.ralvo.com.ng/dashboard/volunteer/gigs/' || g.id)
      FROM public.gigs g
      JOIN public.organizations o ON o.id = g.organization_id
      JOIN public.users u ON u.id = NEW.volunteer_id
      LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
      WHERE g.id = NEW.gig_id));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trigger_webhook_email_application_accepted ON public.applications;
CREATE TRIGGER trigger_webhook_email_application_accepted AFTER INSERT OR UPDATE ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.webhook_email_application_accepted();

CREATE OR REPLACE FUNCTION public.webhook_email_new_invitation() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
  PERFORM public.send_email('new-invitation', jsonb_build_object('type', 'INSERT', 'record', to_jsonb(NEW)));
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.webhook_email_new_invitation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trigger_webhook_email_new_invitation ON public.invitations;
CREATE TRIGGER trigger_webhook_email_new_invitation AFTER INSERT ON public.invitations
  FOR EACH ROW EXECUTE FUNCTION public.webhook_email_new_invitation();

-- 6. Leftovers that could never work: two pointed at a developer's laptop, one repeated the approval email
DROP TRIGGER IF EXISTS trigger_email_welcome ON public.volunteer_profiles;
DROP TRIGGER IF EXISTS trigger_email_new_gig ON public.gigs;
DROP TRIGGER IF EXISTS trigger_email_org_approved ON public.organizations;
DROP FUNCTION IF EXISTS public.invoke_email_welcome_webhook();
DROP FUNCTION IF EXISTS public.invoke_email_new_gig_webhook();
DROP FUNCTION IF EXISTS public.invoke_email_org_approved();

-- 7. The timetable (UTC; Nigeria is one hour ahead)
SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname IN ('email-onboarding-daily', 'email-recommendations-weekly',
  'daily_email_onboarding', 'daily_email_recommendations', 'daily_email_24hr_reminder');
SELECT cron.schedule('ralvo_finish_profile', '0 9 * * *', $$SELECT public.send_email('onboarding')$$);
SELECT cron.schedule('ralvo_weekly_gigs', '0 10 * * 1', $$SELECT public.send_email('recommendations')$$);
SELECT cron.schedule('ralvo_gig_ended', '0 8 * * *', $$SELECT public.send_email('gig-completed')$$);
SELECT cron.schedule('ralvo_deadline_reminder', '0 * * * *', $$SELECT public.send_email('deadline-reminder')$$);

NOTIFY pgrst, 'reload schema';
