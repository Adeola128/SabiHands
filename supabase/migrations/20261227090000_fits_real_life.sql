-- Making Ralvo fit real life: groups without a CAC number, gigs that repeat, work with children, no past dates, and stronger proof.
-- Nothing is removed. Every column is new, and existing rows keep working as they are.

-- 1. GIGS --------------------------------------------------------------------
-- The dates of a repeating gig share a series. The first date carries its own id as the series.
ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS series_id UUID;
ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS with_children BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS gigs_series ON public.gigs (series_id) WHERE series_id IS NOT NULL;

-- A gig goes live only for a checked organisation, and only while people can still go to it
CREATE OR REPLACE FUNCTION public.require_verified_org() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status::TEXT <> 'published' THEN RETURN NEW; END IF;
  IF (TG_OP = 'INSERT' OR OLD.status::TEXT IS DISTINCT FROM 'published') AND NOT EXISTS (
    SELECT 1 FROM public.organizations o WHERE o.id = NEW.organization_id AND o.verification_status::TEXT = 'verified'
  ) THEN RAISE EXCEPTION 'We need to verify your organisation before you can publish a gig.'; END IF;
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() AND NEW.date_start IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.status::TEXT IS DISTINCT FROM 'published' OR NEW.date_start IS DISTINCT FROM OLD.date_start)
     AND greatest(NEW.date_end, public.end_of_day(NEW.date_start)) < now()
  THEN RAISE EXCEPTION 'That date has passed. Choose a day that is still coming.'; END IF;
  RETURN NEW;
END $$;

-- One email for a repeating gig, not one for each date
CREATE OR REPLACE FUNCTION public.webhook_email_new_gig() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR coalesce(OLD.status, 'draft') = 'draft') AND (NEW.series_id IS NULL OR NEW.series_id = NEW.id) THEN
    PERFORM public.send_email('new-gig', jsonb_build_object('type', TG_OP, 'record', to_jsonb(NEW), 'old_record', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END));
  END IF;
  RETURN NEW;
END $$;

-- Emails that suggest gigs show only the next date of a repeating one
DO $do$
DECLARE body TEXT := pg_get_functiondef('public.gigs_for'::regproc); was TEXT := 'AND g.created_at > opened_after AND NOT EXISTS';
BEGIN
  IF position('g.series_id' IN body) > 0 THEN RETURN; END IF;
  IF position(was IN body) = 0 THEN RAISE EXCEPTION 'gigs_for is not the version this was written for'; END IF;
  EXECUTE replace(body, was, 'AND g.created_at > opened_after
      AND NOT EXISTS (SELECT 1 FROM public.gigs e WHERE e.series_id = g.series_id AND e.status = ''published'' AND e.date_start > now() AND e.date_start < g.date_start) AND NOT EXISTS');
END $do$;

-- 2. WORK WITH CHILDREN IS FOR ADULTS ----------------------------------------
CREATE OR REPLACE FUNCTION public.i_am_adult() RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.volunteer_profiles SET adult_at = coalesce(adult_at, now()) WHERE user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.i_am_adult() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_am_adult() TO authenticated;

CREATE OR REPLACE FUNCTION public.adults_only() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.gigs g WHERE g.id = NEW.gig_id AND g.with_children)
     AND NOT EXISTS (SELECT 1 FROM public.volunteer_profiles v WHERE v.user_id = NEW.volunteer_id AND v.adult_at IS NOT NULL)
  THEN RAISE EXCEPTION 'This gig is with children, so it is only for people who are 18 or older.'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS adults_only ON public.applications;
CREATE TRIGGER adults_only BEFORE INSERT ON public.applications FOR EACH ROW EXECUTE FUNCTION public.adults_only();

-- 3. GROUPS WITHOUT A CAC NUMBER ---------------------------------------------
-- How we checked them. Only Ralvo sets it. 'group' means a letter and a call.
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS checked_as TEXT CHECK (checked_as IN ('cac', 'group'));
GRANT SELECT (checked_as) ON public.organizations TO anon, authenticated;

-- Who leads the group and who can speak for it. Private: only them and the Ralvo team.
CREATE TABLE IF NOT EXISTS public.organization_proof (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  leader TEXT NOT NULL, role TEXT NOT NULL, phone TEXT NOT NULL, backer TEXT NOT NULL, link TEXT, sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.organization_proof ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_proof FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.cac_ok(number TEXT) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT upper(regexp_replace(coalesce(number, ''), '[^A-Za-z0-9]', '', 'g')) ~ '^(CAC)?(RC|BN|IT|LP|LLP)?(NO)?[0-9]{4,9}$';
$$;

CREATE OR REPLACE FUNCTION public.protect_verification() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verification_status := 'pending';
      NEW.verified_at := NULL;
      NEW.checked_as := NULL;
    ELSE
      NEW.verified_at := OLD.verified_at;
      NEW.checked_as := OLD.checked_as;
      -- Sent back, then fixed: it goes to the front desk again instead of staying "sent back" for ever
      IF OLD.verification_status = 'rejected' AND (nullif(trim(NEW.cac_number), '') IS DISTINCT FROM nullif(trim(OLD.cac_number), '') AND public.cac_ok(NEW.cac_number) OR current_setting('ralvo.proof_sent', TRUE) = 'yes') THEN
        NEW.verification_status := 'pending';
        NEW.rejection_reason := NULL;
      ELSE
        NEW.verification_status := OLD.verification_status;
        NEW.rejection_reason := OLD.rejection_reason;
      END IF;
    END IF;
    IF nullif(trim(NEW.cac_number), '') IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.cac_number IS DISTINCT FROM OLD.cac_number) AND NOT public.cac_ok(NEW.cac_number)
    THEN RAISE EXCEPTION 'That doesn’t look like a CAC number. It looks like RC 1234567, BN 1234567 or IT 12345.'; END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.send_group_proof(leader TEXT, role TEXT, phone TEXT, backer TEXT, link TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_variable
DECLARE org UUID; one TEXT;
BEGIN
  SELECT o.id INTO org FROM public.organizations o WHERE o.user_id = auth.uid();
  IF org IS NULL THEN RAISE EXCEPTION 'Finish setting up your organisation first.'; END IF;
  IF length(trim(coalesce(leader, ''))) < 3 THEN RAISE EXCEPTION 'Tell us who leads the group.'; END IF;
  IF length(trim(coalesce(role, ''))) < 2 THEN RAISE EXCEPTION 'Tell us what they do in the group.'; END IF;
  IF length(regexp_replace(coalesce(phone, ''), '\D', '', 'g')) NOT BETWEEN 10 AND 15 THEN RAISE EXCEPTION 'Check the phone number. We call it before we say yes.'; END IF;
  IF length(trim(coalesce(backer, ''))) < 3 THEN RAISE EXCEPTION 'Tell us who wrote the letter.'; END IF;
  FOREACH one IN ARRAY ARRAY[leader, role, phone, backer, link] LOOP
    IF length(one) > 300 THEN RAISE EXCEPTION 'Keep each answer under 300 letters.'; END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM storage.objects f WHERE f.bucket_id = 'verification_documents' AND f.name LIKE auth.uid()::TEXT || '/%') THEN RAISE EXCEPTION 'Add the letter first.'; END IF;
  INSERT INTO public.organization_proof AS p (organization_id, leader, role, phone, backer, link)
    VALUES (org, trim(leader), trim(role), trim(phone), trim(backer), nullif(trim(link), ''))
    ON CONFLICT (organization_id) DO UPDATE SET leader = excluded.leader, role = excluded.role, phone = excluded.phone, backer = excluded.backer, link = excluded.link, sent_at = now();
  PERFORM set_config('ralvo.proof_sent', 'yes', TRUE);
  UPDATE public.organizations o SET name = o.name WHERE o.id = org AND o.verification_status = 'rejected';
  PERFORM set_config('ralvo.proof_sent', '', TRUE);
END $$;
REVOKE ALL ON FUNCTION public.send_group_proof(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_group_proof(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_organisation() RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT to_jsonb(o) || jsonb_build_object('proof', (SELECT to_jsonb(p) - 'organization_id' FROM public.organization_proof p WHERE p.organization_id = o.id))
  FROM public.organizations o WHERE o.user_id = auth.uid() LIMIT 1;
$$;

-- HQ: who sent a letter instead of a CAC number, and how each one was checked
CREATE OR REPLACE FUNCTION public.admin_organisations()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.joined DESC), '[]'::JSONB) FROM (
    SELECT o.id, o.user_id, o.name, o.slug, o.org_type, o.cac_number, o.location, o.website, o.logo_url, o.focus_area,
      coalesce(o.contact_email, u.email) AS email, o.contact_phone AS phone, o.verification_status::TEXT AS status, o.verified_at, o.rejection_reason, o.checked_as, p.sent_at AS proof_at,
      u.created_at AS joined, greatest(a.last_sign_in_at, (SELECT max(d.day)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' FROM public.active_days d WHERE d.user_id = u.id)) AS last_seen, u.suspended_at,
      array_remove(ARRAY[CASE WHEN coalesce(o.org_type, '') = '' THEN 'type' END, CASE WHEN coalesce(o.cac_number, '') = '' AND p.sent_at IS NULL THEN 'CAC number' END,
        CASE WHEN coalesce(o.location, '') = '' THEN 'location' END, CASE WHEN coalesce(o.bio, '') = '' THEN 'description' END,
        CASE WHEN coalesce(o.logo_url, '') = '' THEN 'logo' END], NULL) AS missing,
      (SELECT count(*) FROM storage.objects f WHERE f.bucket_id = 'verification_documents' AND f.name LIKE o.user_id::TEXT || '/%') AS documents,
      (SELECT count(*) FROM public.gigs g WHERE g.organization_id = o.id) AS gigs,
      (SELECT count(*) FROM public.gigs g WHERE g.organization_id = o.id AND public.gig_state(g.status, g.date_start, g.date_end) = 'open') AS open_gigs,
      (SELECT count(*) FROM public.organization_followers f WHERE f.organization_id = o.id) AS followers, n.*
    FROM public.organizations o
    JOIN public.users u ON u.id = o.user_id
    JOIN auth.users a ON a.id = u.id
    LEFT JOIN public.organization_proof p ON p.organization_id = o.id
    LEFT JOIN LATERAL (
      SELECT count(*) AS applied, count(*) FILTER (WHERE status = 'pending') AS waiting, count(*) FILTER (WHERE status = 'accepted') AS accepted,
        count(*) FILTER (WHERE came) AS showed_up, count(work_id) AS handed_in, count(*) FILTER (WHERE work = 'pending') AS to_review, count(*) FILTER (WHERE work = 'approved') AS work_approved,
        round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM decided_at - applied_at)) / 3600)::NUMERIC, 1) AS reply_hours
      FROM public.admin_progress WHERE org_id = o.id) n ON TRUE
    ORDER BY u.created_at DESC LIMIT 5000) x);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_organisation(org UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT p FROM jsonb_array_elements(public.admin_organisations()) p WHERE (p->>'id')::UUID = org)
    || public.admin_about(org)
    || jsonb_build_object(
      'bio', (SELECT o.bio FROM public.organizations o WHERE o.id = org),
      'proof', (SELECT to_jsonb(p) - 'organization_id' FROM public.organization_proof p WHERE p.organization_id = org),
      'gig_list', (SELECT coalesce(jsonb_agg(g), '[]'::JSONB) FROM jsonb_array_elements(public.admin_gigs()) g WHERE (g->>'org_id')::UUID = org),
      'team', (SELECT coalesce(jsonb_agg(jsonb_build_object('email', m.invited_email, 'role', m.role, 'status', m.status, 'user_id', m.user_id)), '[]'::JSONB)
        FROM public.organization_members m WHERE m.organization_id = org));
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_organisation(org UUID, new_status TEXT, reason TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD; how TEXT;
BEGIN
  PERFORM public.admin_guard();
  SELECT * INTO was FROM public.organizations WHERE id = org;
  IF NOT FOUND THEN RAISE EXCEPTION 'That organisation no longer exists.'; END IF;
  IF new_status = 'rejected' AND coalesce(trim(reason), '') = '' THEN RAISE EXCEPTION 'Say what they need to fix.'; END IF;
  how := CASE WHEN new_status <> 'verified' THEN NULL WHEN public.cac_ok(was.cac_number) THEN 'cac' WHEN EXISTS (SELECT 1 FROM public.organization_proof p WHERE p.organization_id = org) THEN 'group' END;
  UPDATE public.organizations SET verification_status = new_status::public.verification_status, checked_as = how,
    verified_at = CASE WHEN new_status = 'verified' THEN now() END,
    rejection_reason = CASE WHEN new_status = 'rejected' THEN trim(reason) END WHERE id = org;
  PERFORM public.admin_log('organisation_' || new_status, 'organisation', org, was.name, jsonb_strip_nulls(jsonb_build_object('from', was.verification_status, 'reason', nullif(trim(reason), ''), 'checked_as', how)));
END $$;

-- 4. WHO IS APPLYING ---------------------------------------------------------
-- What each applicant has finished before, for the organisation they applied to. Same proof as their public page.
CREATE OR REPLACE FUNCTION public.applicants_done(gig UUID) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_object_agg(x.volunteer_id, jsonb_build_object('gigs', x.gigs, 'hours', x.hours)), '{}') FROM (
    SELECT a.volunteer_id, count(*) AS gigs, coalesce(sum(t.hours), 0) AS hours
    FROM (SELECT DISTINCT b.volunteer_id FROM public.applications b JOIN public.gigs g ON g.id = b.gig_id JOIN public.organizations o ON o.id = g.organization_id
          WHERE b.gig_id = applicants_done.gig AND o.user_id = auth.uid()) who
    JOIN public.applications a ON a.volunteer_id = who.volunteer_id AND a.status = 'accepted'
    JOIN public.attendance t ON t.application_id = a.id AND t.attended
    JOIN public.gigs g2 ON g2.id = a.gig_id JOIN public.organizations o2 ON o2.id = g2.organization_id AND o2.verification_status = 'verified'
    LEFT JOIN public.certificates c ON c.attendance_id = t.id WHERE c.revoked_at IS NULL GROUP BY a.volunteer_id) x;
$$;
REVOKE ALL ON FUNCTION public.applicants_done(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.applicants_done(UUID) TO authenticated;

-- 5. STRONGER PROOF ----------------------------------------------------------
-- An employer sees how the work was confirmed, not only that it was
CREATE OR REPLACE FUNCTION public.check_certificate(code TEXT) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('name', coalesce(nullif(trim(c.recipient_name), ''), v.full_name, 'Volunteer'), 'gig', g.title, 'org', o.name, 'issued_at', c.issued_at, 'code', c.verification_code, 'cancelled', c.revoked_at IS NOT NULL,
    'hours', nullif(t.hours, 0), 'checked_in_at', a.checked_in_at, 'confirmed_at', t.confirmed_at, 'sent_work', t.for_work, 'org_checked', o.verification_status = 'verified', 'org_slug', o.slug)
  FROM public.certificates c LEFT JOIN public.gigs g ON g.id = c.gig_id LEFT JOIN public.organizations o ON o.id = g.organization_id LEFT JOIN public.volunteer_profiles v ON v.user_id = c.volunteer_id
  LEFT JOIN public.attendance t ON t.id = c.attendance_id LEFT JOIN public.applications a ON a.id = t.application_id
  WHERE c.verification_code = upper(trim(check_certificate.code)) LIMIT 1;
$$;

NOTIFY pgrst, 'reload schema';
