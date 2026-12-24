-- One page per gig, from accepted to certificate. This holds the rules: saying yes, more time, versions of the work,
-- approving with the certificate in one step, leaving, cancelling, and an hourly clock for silence and lateness.
-- People already accepted are left alone: nobody is asked to say yes again and nobody gets an old reminder. Safe to run again.

-- 1. What we keep ------------------------------------------------------------------------------------------------
ALTER TABLE public.gigs
  ADD COLUMN IF NOT EXISTS done_when TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS brief_files JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'applications' AND column_name = 'confirmed_at') THEN
    ALTER TABLE public.applications ADD COLUMN confirmed_at TIMESTAMPTZ, ADD COLUMN confirm_by TIMESTAMPTZ, ADD COLUMN due_at TIMESTAMPTZ,
      ADD COLUMN more_time_until TIMESTAMPTZ, ADD COLUMN more_time_why TEXT, ADD COLUMN more_time_asked_at TIMESTAMPTZ,
      ADD COLUMN left_why TEXT, ADD COLUMN left_note TEXT, ADD COLUMN gig_change JSONB, ADD COLUMN help_at TIMESTAMPTZ,
      ADD COLUMN told JSONB NOT NULL DEFAULT '{}';
    ALTER TABLE public.applications DISABLE TRIGGER USER;
    UPDATE public.applications SET confirmed_at = coalesce(decided_at, now()), told = '{"late": true, "soon": true}' WHERE status = 'accepted';
    ALTER TABLE public.applications ENABLE TRIGGER USER;
  END IF;
END $$;

ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS rounds INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ralvo_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.submission_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  content TEXT, drive_link TEXT, file_urls TEXT[],
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'replaced', 'approved', 'rejected')),
  feedback TEXT, answered_at TIMESTAMPTZ,
  UNIQUE (submission_id, version)
);
ALTER TABLE public.submission_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.submission_versions FROM anon, authenticated;
GRANT SELECT ON public.submission_versions TO authenticated;
GRANT ALL ON public.submission_versions TO service_role;
DROP POLICY IF EXISTS "See versions of work you can see" ON public.submission_versions;
CREATE POLICY "See versions of work you can see" ON public.submission_versions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.submissions s WHERE s.id = submission_id));
INSERT INTO public.submission_versions (submission_id, version, content, drive_link, file_urls, sent_at, status, feedback, answered_at)
  SELECT s.id, 1, s.content, s.drive_link, s.file_urls, coalesce(s.submitted_at, now()), s.status, s.feedback, s.reviewed_at FROM public.submissions s
  WHERE NOT EXISTS (SELECT 1 FROM public.submission_versions v WHERE v.submission_id = s.id);

-- 2. Small helpers. Only the functions below use them -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_of_day(moment TIMESTAMPTZ) RETURNS TIMESTAMPTZ
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT ((moment AT TIME ZONE 'Africa/Lagos')::DATE + 1)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' - INTERVAL '1 second';
$$;

-- Everything the functions need about one place on a gig
CREATE OR REPLACE FUNCTION public.gig_place(application UUID) RETURNS TABLE (
  id UUID, gig_id UUID, volunteer UUID, status TEXT, confirmed_at TIMESTAMPTZ, due TIMESTAMPTZ, more_time_until TIMESTAMPTZ, more_time_asked_at TIMESTAMPTZ, checked_in_at TIMESTAMPTZ,
  title TEXT, type TEXT, hours INTEGER, cancelled_at TIMESTAMPTZ, owner UUID, org_name TEXT, volunteer_name TEXT, work UUID, work_status TEXT, has_change BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.id, a.gig_id, a.volunteer_id, a.status::TEXT, a.confirmed_at, coalesce(a.due_at, public.end_of_day(g.date_start)), a.more_time_until, a.more_time_asked_at, a.checked_in_at,
    g.title, g.type::TEXT, g.hours_required, g.cancelled_at, o.user_id, o.name, coalesce(v.full_name, 'Volunteer'), s.id, s.status, a.gig_change IS NOT NULL
  FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id JOIN public.organizations o ON o.id = g.organization_id
  LEFT JOIN public.volunteer_profiles v ON v.user_id = a.volunteer_id LEFT JOIN public.submissions s ON s.application_id = a.id
  WHERE a.id = application;
$$;

-- An alert in the app, and an email for the ones that can't wait. Neither may stop the thing it is about.
CREATE OR REPLACE FUNCTION public.tell(person UUID, kind TEXT, application UUID, gig UUID, details JSONB DEFAULT '{}', by_email BOOLEAN DEFAULT TRUE, in_app BOOLEAN DEFAULT TRUE) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE about JSONB;
BEGIN
  IF in_app THEN
    INSERT INTO public.notifications (user_id, type, channel, payload)
      VALUES (person, kind, 'in_app', jsonb_strip_nulls(jsonb_build_object('application_id', application, 'gig_id', gig) || details));
  END IF;
  IF by_email THEN
    SELECT jsonb_build_object('kind', kind, 'to', u.email, 'gigTitle', g.title, 'orgName', o.name, 'gigId', g.id, 'applicationId', application,
        'name', CASE WHEN o.user_id = person THEN o.name ELSE coalesce(v.full_name, 'Volunteer') END, 'volunteerName', av.full_name) || details INTO about
      FROM public.users u JOIN public.gigs g ON g.id = gig JOIN public.organizations o ON o.id = g.organization_id
      LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
      LEFT JOIN public.applications a ON a.id = application LEFT JOIN public.volunteer_profiles av ON av.user_id = a.volunteer_id
      WHERE u.id = person;
    IF about IS NOT NULL THEN PERFORM public.send_email('gig-notice', about); END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Could not tell someone about %: %', kind, SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.say_day(moment TIMESTAMPTZ) RETURNS TEXT
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT to_char(moment AT TIME ZONE 'Africa/Lagos', 'FMDay FMDD FMMonth') $$;

-- Puts something in the HQ inbox
CREATE OR REPLACE FUNCTION public.to_inbox(person UUID, words TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.contact_messages (name, email, topic, message)
  SELECT left(coalesce(o.name, v.full_name, 'Ralvo member'), 120), u.email, CASE WHEN o.id IS NULL THEN 'volunteer_support' ELSE 'org_support' END, left(words, 4000)
    FROM public.users u LEFT JOIN public.organizations o ON o.user_id = u.id LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id WHERE u.id = person LIMIT 1;
END $$;

-- 3. Nobody can change these by hand; only the functions below can. Being accepted starts the 3 days ---------------
CREATE OR REPLACE FUNCTION public.protect_gig_page() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE starts TIMESTAMPTZ;
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.confirmed_at := NULL; NEW.confirm_by := NULL; NEW.due_at := NULL; NEW.more_time_until := NULL; NEW.more_time_why := NULL; NEW.more_time_asked_at := NULL;
      NEW.left_why := NULL; NEW.left_note := NULL; NEW.gig_change := NULL; NEW.help_at := NULL; NEW.told := '{}';
    ELSE
      NEW.confirmed_at := OLD.confirmed_at; NEW.confirm_by := OLD.confirm_by; NEW.due_at := OLD.due_at; NEW.more_time_until := OLD.more_time_until; NEW.more_time_why := OLD.more_time_why;
      NEW.more_time_asked_at := OLD.more_time_asked_at; NEW.left_why := OLD.left_why; NEW.left_note := OLD.left_note; NEW.gig_change := OLD.gig_change; NEW.help_at := OLD.help_at; NEW.told := OLD.told;
    END IF;
  END IF;
  IF NEW.status = 'accepted' AND TG_OP = 'INSERT' THEN
    NEW.confirmed_at := now(); -- they said yes to an invitation
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted' THEN
    SELECT CASE WHEN g.type = 'skilled' THEN public.end_of_day(g.date_start) ELSE g.date_start END INTO starts FROM public.gigs g WHERE g.id = NEW.gig_id;
    NEW.confirmed_at := NULL; NEW.due_at := NULL; NEW.gig_change := NULL; NEW.left_why := NULL; NEW.left_note := NULL; NEW.told := '{}';
    NEW.more_time_until := NULL; NEW.more_time_why := NULL; NEW.more_time_asked_at := NULL;
    IF starts <= now() AND EXISTS (SELECT 1 FROM public.gigs g WHERE g.id = NEW.gig_id AND g.type = 'skilled') THEN
      NEW.due_at := public.end_of_day(now() + INTERVAL '7 days'); -- the first deadline is gone, so they get a week
    END IF;
    NEW.confirm_by := CASE WHEN starts > now() THEN least(now() + INTERVAL '3 days', starts) ELSE now() + INTERVAL '3 days' END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_gig_page ON public.applications;
CREATE TRIGGER protect_gig_page BEFORE INSERT OR UPDATE ON public.applications FOR EACH ROW EXECUTE FUNCTION public.protect_gig_page();

-- 4. What a volunteer can do -------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_place(application UUID, yes BOOLEAN) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p RECORD;
BEGIN
  PERFORM 1 FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR p.volunteer IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'We couldn''t find that gig.'; END IF;
  IF p.status <> 'accepted' THEN RAISE EXCEPTION 'This place isn''t open any more.'; END IF;
  IF p.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'They cancelled this gig.'; END IF;
  IF yes THEN
    UPDATE public.applications SET confirmed_at = coalesce(confirmed_at, now()), gig_change = NULL WHERE applications.id = p.id;
  ELSE
    UPDATE public.applications SET status = 'withdrawn', left_why = 'not_free' WHERE applications.id = p.id;
    PERFORM public.tell(p.owner, 'volunteer_left', p.id, p.gig_id, '{"reason": "not_free"}', TRUE, FALSE);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.ask_more_time(application UUID, until DATE, why TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p RECORD; wanted TIMESTAMPTZ := public.end_of_day(until::TIMESTAMP AT TIME ZONE 'Africa/Lagos');
BEGIN
  PERFORM 1 FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR p.volunteer IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'We couldn''t find that gig.'; END IF;
  IF p.status <> 'accepted' OR p.cancelled_at IS NOT NULL OR p.type <> 'skilled' OR coalesce(p.work_status, 'rejected') <> 'rejected' THEN RAISE EXCEPTION 'There''s nothing to ask for right now.'; END IF;
  IF wanted <= greatest(now(), coalesce(p.due, now())) THEN RAISE EXCEPTION 'Pick a day after the one you have now.'; END IF;
  IF wanted > now() + INTERVAL '61 days' THEN RAISE EXCEPTION 'Pick a day in the next 60 days.'; END IF;
  IF p.more_time_asked_at IS NOT NULL THEN RAISE EXCEPTION 'You''ve already asked. They have 2 days to answer.'; END IF;
  UPDATE public.applications SET confirmed_at = coalesce(confirmed_at, now()), more_time_until = wanted, more_time_why = nullif(left(trim(why), 500), ''), more_time_asked_at = now() WHERE applications.id = p.id;
  PERFORM public.tell(p.owner, 'time_asked', p.id, p.gig_id, jsonb_strip_nulls(jsonb_build_object('volunteer_id', p.volunteer, 'day', public.say_day(wanted), 'why', nullif(left(trim(why), 500), ''))));
END $$;

CREATE OR REPLACE FUNCTION public.leave_gig(application UUID, why TEXT, note TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p RECORD;
BEGIN
  IF why IS NULL OR why NOT IN ('no_time', 'not_well', 'not_expected', 'no_answers', 'unsafe') THEN RAISE EXCEPTION 'Tell them why.'; END IF;
  PERFORM 1 FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR p.volunteer IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'We couldn''t find that gig.'; END IF;
  IF p.status <> 'accepted' THEN RAISE EXCEPTION 'You''re not on this gig any more.'; END IF;
  IF p.work_status = 'approved' OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = p.id AND t.attended) THEN RAISE EXCEPTION 'This gig is already finished.'; END IF;
  -- The organisation can read this row, so a safety worry is never written there. Only Ralvo sees it.
  UPDATE public.applications SET status = 'withdrawn', left_why = CASE WHEN why = 'unsafe' THEN 'private' ELSE why END,
    left_note = CASE WHEN why <> 'unsafe' THEN nullif(left(trim(note), 1000), '') END WHERE applications.id = p.id;
  PERFORM public.tell(p.owner, 'volunteer_left', p.id, p.gig_id, jsonb_build_object('reason', CASE WHEN why = 'unsafe' THEN 'private' ELSE why END), TRUE, FALSE);
  IF why = 'unsafe' THEN
    PERFORM public.to_inbox(p.volunteer, 'SAFETY: ' || p.volunteer_name || ' left “' || p.title || '” (' || p.org_name || ') because something felt unsafe.' || coalesce(E'\n\nThey wrote: ' || nullif(trim(note), ''), ''));
  END IF;
END $$;

-- Either side can ask Ralvo to look
CREATE OR REPLACE FUNCTION public.ask_ralvo(application UUID, why TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p RECORD; last_time TIMESTAMPTZ;
BEGIN
  IF coalesce(trim(why), '') = '' THEN RAISE EXCEPTION 'Tell us what happened.'; END IF;
  SELECT a.help_at INTO last_time FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR auth.uid() IS NULL OR auth.uid() NOT IN (p.volunteer, p.owner) THEN RAISE EXCEPTION 'We couldn''t find that gig.'; END IF;
  IF last_time > now() - INTERVAL '1 day' THEN RAISE EXCEPTION 'We already have your message and we''re looking at it.'; END IF;
  UPDATE public.applications SET help_at = now() WHERE applications.id = p.id;
  PERFORM public.to_inbox(auth.uid(), 'About “' || p.title || '”: ' || p.volunteer_name || ' and ' || p.org_name || E'.\n\n' || left(trim(why), 2000)
    || CASE WHEN p.work IS NOT NULL THEN E'\n\nThe work is in HQ, under Submissions.' ELSE '' END);
END $$;

-- 5. What an organisation can do ---------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.answer_more_time(application UUID, yes BOOLEAN) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p RECORD;
BEGIN
  PERFORM 1 FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR p.owner IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'You can''t change this gig.' USING ERRCODE = '42501'; END IF;
  IF p.more_time_asked_at IS NULL OR p.status <> 'accepted' THEN RAISE EXCEPTION 'This was already answered.'; END IF;
  UPDATE public.applications SET due_at = CASE WHEN yes THEN p.more_time_until ELSE due_at END, told = CASE WHEN yes THEN told - 'late' - 'soon' ELSE told END,
    more_time_until = NULL, more_time_why = NULL, more_time_asked_at = NULL WHERE applications.id = p.id;
  PERFORM public.tell(p.volunteer, CASE WHEN yes THEN 'time_given' ELSE 'time_refused' END, p.id, p.gig_id, jsonb_build_object('day', public.say_day(CASE WHEN yes THEN p.more_time_until ELSE p.due END)));
END $$;

CREATE OR REPLACE FUNCTION public.give_new_date(application UUID, until DATE) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p RECORD; wanted TIMESTAMPTZ := public.end_of_day(until::TIMESTAMP AT TIME ZONE 'Africa/Lagos');
BEGIN
  PERFORM 1 FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR p.owner IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'You can''t change this gig.' USING ERRCODE = '42501'; END IF;
  IF p.status <> 'accepted' OR p.type <> 'skilled' OR p.work_status IN ('pending', 'approved') THEN RAISE EXCEPTION 'They''re not waiting for a date.'; END IF;
  IF wanted <= now() OR wanted > now() + INTERVAL '61 days' THEN RAISE EXCEPTION 'Pick a day in the next 60 days.'; END IF;
  UPDATE public.applications SET due_at = wanted, more_time_until = NULL, more_time_why = NULL, more_time_asked_at = NULL, told = told - 'late' - 'soon' WHERE applications.id = p.id;
  PERFORM public.tell(p.volunteer, 'time_given', p.id, p.gig_id, jsonb_build_object('day', public.say_day(wanted)));
END $$;

-- Give the place to someone else: 3 days after the deadline with nothing sent
CREATE OR REPLACE FUNCTION public.open_place(application UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p RECORD;
BEGIN
  PERFORM 1 FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR p.owner IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'You can''t change this gig.' USING ERRCODE = '42501'; END IF;
  IF p.status <> 'accepted' OR p.type <> 'skilled' OR p.work_status IN ('pending', 'approved') OR p.due IS NULL OR p.due + INTERVAL '3 days' > now() THEN
    RAISE EXCEPTION 'You can do this 3 days after the deadline, if nothing was sent.';
  END IF;
  UPDATE public.applications SET status = 'withdrawn', left_why = 'late' WHERE applications.id = p.id;
  PERFORM public.tell(p.volunteer, 'place_closed', p.id, p.gig_id, '{"reason": "late"}');
END $$;

CREATE OR REPLACE FUNCTION public.cancel_gig(gig UUID, why TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE g RECORD; one RECORD;
BEGIN
  SELECT x.id, x.status, x.cancelled_at, o.user_id AS owner INTO g FROM public.gigs x JOIN public.organizations o ON o.id = x.organization_id WHERE x.id = gig FOR UPDATE OF x;
  IF g.id IS NULL OR g.owner IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'You can''t change this gig.' USING ERRCODE = '42501'; END IF;
  IF g.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'This gig is already cancelled.'; END IF;
  IF length(coalesce(trim(why), '')) < 5 THEN RAISE EXCEPTION 'Tell them why. They gave you their time.'; END IF;
  UPDATE public.gigs SET status = 'closed', cancelled_at = now(), cancel_reason = left(trim(why), 500) WHERE id = gig;
  FOR one IN SELECT a.id, a.volunteer_id FROM public.applications a WHERE a.gig_id = gig AND a.status IN ('pending', 'accepted')
    AND NOT EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = a.id AND t.attended) LOOP
    PERFORM public.tell(one.volunteer_id, 'gig_cancelled', one.id, gig, jsonb_build_object('why', left(trim(why), 500)));
  END LOOP;
END $$;

-- 6. The work ----------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_submission() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE app RECORD;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> NEW.volunteer_id THEN RETURN NEW; END IF;
  SELECT a.gig_id, a.status::TEXT AS status, g.cancelled_at INTO app FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id
    WHERE a.id = CASE WHEN TG_OP = 'INSERT' THEN NEW.application_id ELSE OLD.application_id END AND a.volunteer_id = auth.uid();
  IF NOT FOUND OR app.status <> 'accepted' THEN RAISE EXCEPTION 'You can only send work for a gig that accepted you.'; END IF;
  IF app.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'They cancelled this gig.'; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.gig_id := app.gig_id;
    NEW.feedback := NULL;
    NEW.rounds := 0;
  ELSE
    IF OLD.status = 'approved' THEN RAISE EXCEPTION 'This work is already approved.'; END IF;
    NEW.application_id := OLD.application_id;
    NEW.gig_id := OLD.gig_id;
    NEW.volunteer_id := OLD.volunteer_id;
    NEW.feedback := OLD.feedback;
    NEW.rounds := OLD.rounds;
  END IF;
  NEW.status := 'pending';
  NEW.submitted_at := clock_timestamp();
  NEW.reviewed_at := NULL;
  NEW.reminded_at := NULL;
  NEW.ralvo_at := NULL;
  UPDATE public.applications SET confirmed_at = coalesce(confirmed_at, now()), gig_change = NULL, more_time_until = NULL, more_time_why = NULL, more_time_asked_at = NULL
    WHERE id = NEW.application_id;
  RETURN NEW;
END $$;

-- Every version is kept
CREATE OR REPLACE FUNCTION public.keep_versions() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR (NEW.status = 'pending' AND NEW.submitted_at IS DISTINCT FROM OLD.submitted_at) THEN
    UPDATE public.submission_versions SET status = 'replaced' WHERE submission_id = NEW.id AND status = 'pending';
    INSERT INTO public.submission_versions (submission_id, version, content, drive_link, file_urls, sent_at)
      SELECT NEW.id, coalesce(max(v.version), 0) + 1, NEW.content, NEW.drive_link, NEW.file_urls, coalesce(NEW.submitted_at, now()) FROM public.submission_versions v WHERE v.submission_id = NEW.id;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved', 'rejected') THEN
    UPDATE public.submission_versions SET status = NEW.status, feedback = NEW.feedback, answered_at = now()
      WHERE submission_id = NEW.id AND version = (SELECT max(v.version) FROM public.submission_versions v WHERE v.submission_id = NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS keep_versions ON public.submissions;
CREATE TRIGGER keep_versions AFTER INSERT OR UPDATE ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.keep_versions();

-- The certificate now comes with the approval and brings its own alert and email, so we don't send two
CREATE OR REPLACE FUNCTION public.invoke_email_submission_reviewed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.status = 'rejected' AND NEW.status = 'pending' THEN
    PERFORM public.send_email('submission-received', jsonb_build_object('type', 'INSERT', 'record', to_jsonb(NEW)));
  ELSIF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    PERFORM public.send_email('submission-reviewed', jsonb_build_object('type', 'UPDATE', 'record', to_jsonb(NEW), 'old_record', to_jsonb(OLD)));
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.alert_work() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE who UUID; what TEXT;
BEGIN
  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status <> 'pending') THEN
    what := 'work_submitted';
    SELECT o.user_id INTO who FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id WHERE g.id = NEW.gig_id;
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    what := 'work_returned';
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

-- Answers go through the functions below, so the hours, the rounds and the certificate always match
DROP POLICY IF EXISTS "Organizations can update submissions for their gigs" ON public.submissions;

-- Approve and give the certificate, or ask for changes. For the organisation that owns the gig, or a Ralvo admin.
CREATE OR REPLACE FUNCTION public.answer_work(submission UUID, approve BOOLEAN, comments TEXT DEFAULT NULL, hours INTEGER DEFAULT NULL, stars INTEGER DEFAULT NULL, send_by DATE DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE w RECORD; mine BOOLEAN; words TEXT := nullif(left(trim(comments), 2000), ''); given INTEGER; row_id UUID; new_code TEXT;
BEGIN
  SELECT s.id, s.application_id, s.volunteer_id, s.status, s.rounds, g.id AS gig, g.title, g.hours_required, o.user_id AS owner, coalesce(v.full_name, 'Volunteer') AS full_name INTO w
    FROM public.submissions s JOIN public.gigs g ON g.id = s.gig_id JOIN public.organizations o ON o.id = g.organization_id LEFT JOIN public.volunteer_profiles v ON v.user_id = s.volunteer_id
    WHERE s.id = submission FOR UPDATE OF s;
  mine := coalesce(w.owner = auth.uid(), FALSE);
  IF w.id IS NULL OR NOT (mine OR public.is_admin()) THEN RAISE EXCEPTION 'You can''t review this work.' USING ERRCODE = '42501'; END IF;
  IF w.status = 'approved' THEN RAISE EXCEPTION 'This work is already approved.'; END IF;
  IF w.status = 'rejected' AND NOT approve THEN RAISE EXCEPTION 'You''ve already asked for changes. Wait for the next version.'; END IF;
  IF NOT approve THEN
    IF words IS NULL THEN RAISE EXCEPTION 'Say what needs to change.'; END IF;
    IF mine AND w.rounds >= 2 THEN RAISE EXCEPTION 'You''ve asked for changes twice. Approve the work, or ask Ralvo to look.'; END IF;
    UPDATE public.submissions SET status = 'rejected', reviewed_at = now(), feedback = words, rounds = rounds + 1 WHERE id = w.id;
    UPDATE public.applications SET due_at = public.end_of_day(CASE WHEN send_by IS NOT NULL AND send_by >= (now() AT TIME ZONE 'Africa/Lagos')::DATE THEN send_by::TIMESTAMP AT TIME ZONE 'Africa/Lagos' ELSE now() + INTERVAL '4 days' END),
      told = told - 'late' - 'soon' WHERE id = w.application_id;
  ELSE
    given := least(greatest(coalesce(hours, w.hours_required, 0), 0), 500);
    UPDATE public.submissions SET status = 'approved', reviewed_at = now(), feedback = words WHERE id = w.id;
    UPDATE public.attendance t SET for_work = CASE WHEN t.attended THEN t.for_work ELSE TRUE END, attended = TRUE, hours = given WHERE t.application_id = w.application_id RETURNING t.id INTO row_id;
    IF row_id IS NULL THEN
      INSERT INTO public.attendance (application_id, confirmed_by, attended, hours, for_work) VALUES (w.application_id, auth.uid(), TRUE, given, TRUE) RETURNING id INTO row_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.certificates c WHERE c.gig_id = w.gig AND c.volunteer_id = w.volunteer_id) THEN
      LOOP
        new_code := 'SH-' || upper(substr(translate(encode(sha256(convert_to(gen_random_uuid()::TEXT, 'UTF8')), 'base64'), '+/=0OIl1', ''), 1, 6));
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.certificates c WHERE c.verification_code = new_code);
      END LOOP;
      INSERT INTO public.certificates (attendance_id, gig_id, volunteer_id, verification_code, recipient_name) VALUES (row_id, w.gig, w.volunteer_id, new_code, w.full_name);
    END IF;
    IF mine AND stars BETWEEN 1 AND 5 AND NOT EXISTS (SELECT 1 FROM public.reviews r WHERE r.gig_id = w.gig AND r.reviewee_id = w.volunteer_id AND r.reviewer_id = auth.uid()) THEN
      INSERT INTO public.reviews (reviewer_id, reviewee_id, gig_id, rating, comment) VALUES (auth.uid(), w.volunteer_id, w.gig, stars, coalesce(words, ''));
    END IF;
  END IF;
  IF NOT mine THEN
    PERFORM public.admin_log(CASE WHEN approve THEN 'work_approved' ELSE 'work_returned' END, 'gig', w.gig, w.title, jsonb_strip_nulls(jsonb_build_object('reason', words, 'submission', w.id)));
  END IF;
END $$;

-- HQ still calls this one
CREATE OR REPLACE FUNCTION public.review_work(submission UUID, approve BOOLEAN, comments TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT public.answer_work(submission, approve, comments) $$;

-- The file or link won't open. It goes back without using up a round of changes.
CREATE OR REPLACE FUNCTION public.cant_open(submission UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE w RECORD;
BEGIN
  SELECT s.id, s.application_id, s.status, o.user_id AS owner INTO w FROM public.submissions s JOIN public.gigs g ON g.id = s.gig_id JOIN public.organizations o ON o.id = g.organization_id WHERE s.id = submission FOR UPDATE OF s;
  IF w.id IS NULL OR w.owner IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'You can''t review this work.' USING ERRCODE = '42501'; END IF;
  IF w.status <> 'pending' THEN RAISE EXCEPTION 'This was already answered.'; END IF;
  UPDATE public.submissions SET status = 'rejected', reviewed_at = now(), feedback = 'They couldn’t open your file or link. Check that anyone with the link can see it, then send it again.' WHERE id = w.id;
  UPDATE public.applications a SET due_at = greatest(coalesce(a.due_at, now()), public.end_of_day(now() + INTERVAL '2 days')), told = told - 'late' - 'soon' WHERE a.id = w.application_id;
END $$;

-- 7. A gig that changes after people joined it --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gig_changed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE one RECORD; what JSONB;
BEGIN
  IF NEW.status NOT IN ('published', 'closed') OR NEW.cancelled_at IS NOT NULL THEN RETURN NEW; END IF;
  what := jsonb_strip_nulls(jsonb_build_object(
    'date', CASE WHEN date_trunc('minute', NEW.date_start) IS DISTINCT FROM date_trunc('minute', OLD.date_start) THEN jsonb_build_array(OLD.date_start, NEW.date_start) END,
    'place', CASE WHEN coalesce(NEW.location, '') <> coalesce(OLD.location, '') THEN jsonb_build_array(OLD.location, NEW.location) END,
    'brief', CASE WHEN trim(NEW.description) IS DISTINCT FROM trim(OLD.description) OR NEW.done_when IS DISTINCT FROM OLD.done_when THEN TRUE END));
  IF what = '{}' THEN RETURN NEW; END IF;
  FOR one IN SELECT a.id, a.volunteer_id FROM public.applications a WHERE a.gig_id = NEW.id AND a.status = 'accepted'
    AND NOT EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = a.id AND t.attended) AND NOT EXISTS (SELECT 1 FROM public.submissions s WHERE s.application_id = a.id AND s.status = 'approved') LOOP
    -- Keep the first old date and place, so two edits in a row still show what they said yes to
    UPDATE public.applications a SET gig_change = what
        || CASE WHEN a.gig_change ? 'date' THEN jsonb_build_object('date', jsonb_build_array(a.gig_change->'date'->0, to_jsonb(NEW.date_start))) ELSE '{}'::JSONB END
        || CASE WHEN a.gig_change ? 'place' THEN jsonb_build_object('place', jsonb_build_array(a.gig_change->'place'->0, to_jsonb(NEW.location))) ELSE '{}'::JSONB END
        || CASE WHEN a.gig_change ? 'brief' THEN '{"brief": true}'::JSONB ELSE '{}'::JSONB END,
      due_at = CASE WHEN what ? 'date' AND a.due_at < public.end_of_day(NEW.date_start) THEN NULL ELSE a.due_at END, told = CASE WHEN what ? 'date' THEN a.told - 'late' - 'soon' ELSE a.told END
      WHERE a.id = one.id;
    PERFORM public.tell(one.volunteer_id, 'gig_changed', one.id, NEW.id, jsonb_strip_nulls(jsonb_build_object('day', CASE WHEN what ? 'date' THEN public.say_day(NEW.date_start) END)));
  END LOOP;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS gig_changed ON public.gigs;
CREATE TRIGGER gig_changed AFTER UPDATE ON public.gigs FOR EACH ROW EXECUTE FUNCTION public.gig_changed();

-- 8. The clock. Runs every hour and deals with silence ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gig_clock() RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE one RECORD; done JSONB := '{"reminded_to_say_yes": 0, "opened": 0, "time_given": 0, "due_soon": 0, "late": 0, "work_reminded": 0, "stepped_in": 0}';
BEGIN
  -- Said nothing after being accepted: a reminder in the last day, then the place opens
  FOR one IN SELECT p.* FROM public.applications a, LATERAL public.gig_place(a.id) p
    WHERE a.status = 'accepted' AND a.confirmed_at IS NULL AND a.confirm_by IS NOT NULL AND a.checked_in_at IS NULL AND p.cancelled_at IS NULL AND p.work IS NULL AND a.confirm_by < now() + INTERVAL '1 day'
      AND NOT (p.type = 'physical' AND EXISTS (SELECT 1 FROM public.gigs g WHERE g.id = p.gig_id AND g.date_start <= now())) -- they may be at the door
    FOR UPDATE OF a SKIP LOCKED LOOP
    IF (SELECT a.confirm_by FROM public.applications a WHERE a.id = one.id) <= now() THEN
      UPDATE public.applications SET status = 'withdrawn', left_why = 'no_answer' WHERE applications.id = one.id;
      PERFORM public.tell(one.volunteer, 'place_closed', one.id, one.gig_id, '{"reason": "no_answer"}');
      done := jsonb_set(done, '{opened}', to_jsonb((done->>'opened')::INT + 1));
    ELSIF NOT (SELECT a.told ? 'confirm' FROM public.applications a WHERE a.id = one.id) THEN
      UPDATE public.applications SET told = told || '{"confirm": true}' WHERE applications.id = one.id;
      PERFORM public.tell(one.volunteer, 'confirm_soon', one.id, one.gig_id);
      done := jsonb_set(done, '{reminded_to_say_yes}', to_jsonb((done->>'reminded_to_say_yes')::INT + 1));
    END IF;
  END LOOP;

  -- Asked for more time and heard nothing for 2 days: they get it
  FOR one IN SELECT p.* FROM public.applications a, LATERAL public.gig_place(a.id) p WHERE a.status = 'accepted' AND a.more_time_asked_at < now() - INTERVAL '2 days' FOR UPDATE OF a SKIP LOCKED LOOP
    UPDATE public.applications SET due_at = one.more_time_until, more_time_until = NULL, more_time_why = NULL, more_time_asked_at = NULL, told = told - 'late' - 'soon' WHERE applications.id = one.id;
    PERFORM public.tell(one.volunteer, 'time_given', one.id, one.gig_id, jsonb_build_object('day', public.say_day(one.more_time_until)));
    done := jsonb_set(done, '{time_given}', to_jsonb((done->>'time_given')::INT + 1));
  END LOOP;

  -- Two days left and nothing came in
  FOR one IN SELECT p.* FROM public.applications a, LATERAL public.gig_place(a.id) p
    WHERE a.status = 'accepted' AND a.confirmed_at IS NOT NULL AND p.type = 'skilled' AND p.cancelled_at IS NULL AND p.due > now() AND p.due < now() + INTERVAL '2 days' AND coalesce(p.work_status, 'rejected') = 'rejected'
      AND a.more_time_asked_at IS NULL AND NOT a.told ? 'soon' AND NOT EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = a.id AND t.attended) FOR UPDATE OF a SKIP LOCKED LOOP
    UPDATE public.applications SET told = told || '{"soon": true}' WHERE applications.id = one.id;
    PERFORM public.tell(one.volunteer, 'work_due', one.id, one.gig_id, jsonb_build_object('day', public.say_day(one.due)));
    done := jsonb_set(done, '{due_soon}', to_jsonb((done->>'due_soon')::INT + 1));
  END LOOP;

  -- The deadline passed and nothing came in
  FOR one IN SELECT p.* FROM public.applications a, LATERAL public.gig_place(a.id) p
    WHERE a.status = 'accepted' AND a.confirmed_at IS NOT NULL AND p.type = 'skilled' AND p.cancelled_at IS NULL AND p.due < now() AND coalesce(p.work_status, 'rejected') = 'rejected' AND a.more_time_asked_at IS NULL AND NOT a.told ? 'late'
      AND NOT EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = a.id AND t.attended) FOR UPDATE OF a SKIP LOCKED LOOP
    UPDATE public.applications SET told = told || '{"late": true}' WHERE applications.id = one.id;
    PERFORM public.tell(one.volunteer, 'work_late', one.id, one.gig_id, jsonb_build_object('day', public.say_day(one.due)));
    PERFORM public.tell(one.owner, 'volunteer_late', one.id, one.gig_id, jsonb_build_object('volunteer_id', one.volunteer, 'day', public.say_day(one.due)), FALSE);
    done := jsonb_set(done, '{late}', to_jsonb((done->>'late')::INT + 1));
  END LOOP;

  -- Work nobody checked: a reminder on day 3, and Ralvo steps in on day 5
  FOR one IN SELECT s.id AS sub, s.submitted_at, s.reminded_at, p.* FROM public.submissions s, LATERAL public.gig_place(s.application_id) p
    WHERE s.status = 'pending' AND s.ralvo_at IS NULL AND p.status = 'accepted' AND p.cancelled_at IS NULL AND s.submitted_at < now() - INTERVAL '3 days' FOR UPDATE OF s SKIP LOCKED LOOP
    IF one.submitted_at < now() - INTERVAL '5 days' THEN
      UPDATE public.submissions SET ralvo_at = now(), reminded_at = coalesce(submissions.reminded_at, now()) WHERE submissions.id = one.sub;
      PERFORM public.tell(one.volunteer, 'ralvo_helping', one.id, one.gig_id);
      PERFORM public.tell(one.owner, 'work_overdue', one.id, one.gig_id, jsonb_build_object('volunteer_id', one.volunteer));
      PERFORM public.to_inbox(one.volunteer, 'WORK WAITING 5 DAYS: ' || one.org_name || ' hasn''t checked ' || one.volunteer_name || '''s work for “' || one.title || E'”.\n\nPlease contact them. If they don''t answer in 5 more days, check the work yourself in HQ, under Submissions. Approving it gives the certificate.');
      done := jsonb_set(done, '{stepped_in}', to_jsonb((done->>'stepped_in')::INT + 1));
    ELSIF one.reminded_at IS NULL THEN
      UPDATE public.submissions SET reminded_at = now() WHERE submissions.id = one.sub;
      PERFORM public.tell(one.owner, 'work_waiting', one.id, one.gig_id, jsonb_build_object('volunteer_id', one.volunteer, 'day', public.say_day(one.submitted_at + INTERVAL '5 days')));
      done := jsonb_set(done, '{work_reminded}', to_jsonb((done->>'work_reminded')::INT + 1));
    END IF;
  END LOOP;
  RETURN done;
END $$;

-- The "You're in" email opens the page where they say yes
CREATE OR REPLACE FUNCTION public.webhook_email_application_accepted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status::TEXT = 'pending' THEN
      PERFORM public.send_email('new-application', jsonb_build_object('type', 'INSERT', 'record', jsonb_build_object('gig_id', NEW.gig_id, 'volunteer_id', NEW.volunteer_id)));
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status::TEXT IN ('accepted', 'declined') THEN
    PERFORM public.send_email('application-' || NEW.status::TEXT, (
      SELECT jsonb_build_object('volunteer_email', u.email, 'volunteer_name', coalesce(v.full_name, 'Volunteer'), 'gig_title', g.title, 'org_name', o.name, 'gig_date', g.date_start, 'gig_location', g.location,
        'skilled', g.type = 'skilled', 'due', coalesce(NEW.due_at, public.end_of_day(g.date_start)), 'answer_by', NEW.confirm_by,
        'gig_url', 'https://www.ralvo.com.ng/dashboard/volunteer/' || CASE WHEN NEW.status = 'accepted' THEN 'my-gigs/' || NEW.id ELSE 'gigs' END)
      FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id JOIN public.users u ON u.id = NEW.volunteer_id LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id WHERE g.id = NEW.gig_id));
  END IF;
  RETURN NEW;
END $$;

-- 9. Who can call what --------------------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.end_of_day(TIMESTAMPTZ), public.gig_place(UUID), public.tell(UUID, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN), public.to_inbox(UUID, TEXT), public.say_day(TIMESTAMPTZ),
  public.keep_versions(), public.gig_changed(), public.gig_clock(), public.guard_submission() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.end_of_day(TIMESTAMPTZ) TO authenticated; -- used when an organisation accepts someone
REVOKE ALL ON FUNCTION public.confirm_place(UUID, BOOLEAN), public.ask_more_time(UUID, DATE, TEXT), public.leave_gig(UUID, TEXT, TEXT), public.ask_ralvo(UUID, TEXT), public.answer_more_time(UUID, BOOLEAN),
  public.give_new_date(UUID, DATE), public.open_place(UUID), public.cancel_gig(UUID, TEXT), public.answer_work(UUID, BOOLEAN, TEXT, INTEGER, INTEGER, DATE), public.review_work(UUID, BOOLEAN, TEXT), public.cant_open(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_place(UUID, BOOLEAN), public.ask_more_time(UUID, DATE, TEXT), public.leave_gig(UUID, TEXT, TEXT), public.ask_ralvo(UUID, TEXT), public.answer_more_time(UUID, BOOLEAN),
  public.give_new_date(UUID, DATE), public.open_place(UUID), public.cancel_gig(UUID, TEXT), public.answer_work(UUID, BOOLEAN, TEXT, INTEGER, INTEGER, DATE), public.review_work(UUID, BOOLEAN, TEXT), public.cant_open(UUID) TO authenticated;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('ralvo_gig_clock', '20 * * * *', 'SELECT public.gig_clock()');
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
