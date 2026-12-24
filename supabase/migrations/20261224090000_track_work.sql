-- Handing in work and showing up are two different things. This keeps them apart, lets volunteers send work again
-- when changes are asked for, and shows both in HQ. Changes no existing people, gigs or applications. Safe to run again.

-- 1. A certificate needs an attendance row, even for work done from home. This says the row stands for approved work.
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS for_work BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE public.attendance t SET for_work = TRUE FROM public.applications a, public.submissions s
  WHERE a.id = t.application_id AND s.application_id = a.id AND s.status = 'approved' AND a.checked_in_at IS NULL AND NOT t.for_work;

-- 2. What volunteers may do with their own submission ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_submission() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE app RECORD;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> NEW.volunteer_id THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT gig_id, status::TEXT AS status INTO app FROM public.applications WHERE id = NEW.application_id AND volunteer_id = auth.uid();
    IF NOT FOUND OR app.status <> 'accepted' THEN RAISE EXCEPTION 'You can only send work for a gig that accepted you.'; END IF;
    NEW.gig_id := app.gig_id;
    NEW.feedback := NULL;
  ELSE
    IF OLD.status = 'approved' THEN RAISE EXCEPTION 'This work is already approved.'; END IF;
    NEW.application_id := OLD.application_id;
    NEW.gig_id := OLD.gig_id;
    NEW.volunteer_id := OLD.volunteer_id;
    NEW.feedback := OLD.feedback;
  END IF;
  NEW.status := 'pending';
  NEW.submitted_at := now();
  NEW.reviewed_at := NULL;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_submission() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_submission ON public.submissions;
CREATE TRIGGER guard_submission BEFORE INSERT OR UPDATE ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.guard_submission();

DROP POLICY IF EXISTS "Volunteers can update own pending submissions" ON public.submissions;
DROP POLICY IF EXISTS "Volunteers can send their work again" ON public.submissions;
CREATE POLICY "Volunteers can send their work again" ON public.submissions FOR UPDATE TO authenticated
  USING (auth.uid() = volunteer_id AND status IN ('pending', 'rejected')) WITH CHECK (auth.uid() = volunteer_id AND status = 'pending');

-- Work sent again after changes tells the organisation, the same as the first time
CREATE OR REPLACE FUNCTION public.invoke_email_submission_reviewed() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.status = 'rejected' AND NEW.status = 'pending' THEN
    PERFORM public.send_email('submission-received', jsonb_build_object('type', 'INSERT', 'record', to_jsonb(NEW)));
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.send_email('submission-reviewed', jsonb_build_object('type', 'UPDATE', 'record', to_jsonb(NEW), 'old_record', to_jsonb(OLD)));
  END IF;
  RETURN NEW;
END $$;

-- 3. Approving work, or asking for changes. For the organisation that owns the gig, or a Ralvo admin.
CREATE OR REPLACE FUNCTION public.review_work(submission UUID, approve BOOLEAN, comments TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE w RECORD; mine BOOLEAN;
BEGIN
  SELECT s.id, s.application_id, s.status, g.id AS gig, g.title, g.hours_required, o.user_id AS owner INTO w
    FROM public.submissions s JOIN public.gigs g ON g.id = s.gig_id JOIN public.organizations o ON o.id = g.organization_id
    WHERE s.id = submission FOR UPDATE OF s;
  mine := w.owner = auth.uid();
  IF w.id IS NULL OR NOT (coalesce(mine, FALSE) OR public.is_admin()) THEN RAISE EXCEPTION 'You can''t review this work.' USING ERRCODE = '42501'; END IF;
  IF w.status = 'approved' THEN RAISE EXCEPTION 'This work is already approved.'; END IF;
  IF NOT approve AND coalesce(trim(comments), '') = '' THEN RAISE EXCEPTION 'Say what needs to change.'; END IF;
  UPDATE public.submissions SET status = CASE WHEN approve THEN 'approved' ELSE 'rejected' END, reviewed_at = now(),
    feedback = CASE WHEN approve THEN nullif(trim(comments), '') ELSE trim(comments) END WHERE id = w.id;
  IF approve THEN
    UPDATE public.attendance SET for_work = CASE WHEN attended THEN for_work ELSE TRUE END, attended = TRUE WHERE application_id = w.application_id;
    IF NOT FOUND THEN
      INSERT INTO public.attendance (application_id, confirmed_by, attended, hours, for_work) VALUES (w.application_id, auth.uid(), TRUE, coalesce(w.hours_required, 0), TRUE);
    END IF;
  END IF;
  IF NOT coalesce(mine, FALSE) THEN
    PERFORM public.admin_log(CASE WHEN approve THEN 'work_approved' ELSE 'work_returned' END, 'gig', w.gig, w.title, jsonb_strip_nulls(jsonb_build_object('reason', nullif(trim(comments), ''), 'submission', w.id)));
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.review_work(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_work(UUID, BOOLEAN, TEXT) TO authenticated;

-- 4. How far each application got. Only the admin functions read this.
CREATE OR REPLACE VIEW public.admin_progress WITH (security_invoker = on) AS
  SELECT a.id, a.gig_id, a.volunteer_id, g.organization_id AS org_id, a.status::TEXT AS status, a.applied_at, a.decided_at,
    g.type = 'skilled' AS needs_work, g.date_start, public.gig_state(g.status, g.date_start, g.date_end) AS gig_state,
    a.checked_in_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = a.id AND t.attended AND NOT t.for_work) AS came,
    s.id AS work_id, s.status AS work, s.submitted_at, s.reviewed_at
  FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id LEFT JOIN public.submissions s ON s.application_id = a.id;
REVOKE ALL ON public.admin_progress FROM PUBLIC, anon, authenticated;

-- 5. HQ, now with work and attendance apart --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_people() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.joined DESC), '[]'::JSONB) FROM (
    SELECT u.id, u.email, coalesce(v.full_name, o.name, split_part(u.email, '@', 1)) AS name, v.avatar_url AS avatar,
      CASE WHEN u.role = 'admin' THEN 'admin' WHEN o.id IS NOT NULL THEN 'organisation' ELSE 'volunteer' END AS kind,
      v.location, v.phone, u.created_at AS joined, greatest(a.last_sign_in_at, (SELECT max(d.day)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' FROM public.active_days d WHERE d.user_id = u.id)) AS last_seen, a.email_confirmed_at IS NOT NULL AS confirmed,
      u.suspended_at, u.suspended_reason, coalesce(a.raw_app_meta_data->>'provider', 'email') AS signs_in_with,
      (coalesce(cardinality(v.interests), 0) > 0 AND coalesce(v.bio, '') <> '') AS profile_done,
      o.id AS org_id, o.name AS org_name, o.verification_status::TEXT AS org_status, p.*,
      (SELECT count(*) FROM public.certificates c WHERE c.volunteer_id = u.id AND c.revoked_at IS NULL) AS certificates
    FROM public.users u
    JOIN auth.users a ON a.id = u.id
    LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
    LEFT JOIN public.organizations o ON o.user_id = u.id
    LEFT JOIN LATERAL (
      SELECT count(*) AS applied, count(*) FILTER (WHERE status = 'accepted') AS accepted, count(*) FILTER (WHERE came) AS showed_up,
        count(work_id) AS handed_in, count(*) FILTER (WHERE work = 'approved') AS work_approved
      FROM public.admin_progress WHERE volunteer_id = u.id) p ON TRUE
    ORDER BY u.created_at DESC LIMIT 5000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_organisations() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.joined DESC), '[]'::JSONB) FROM (
    SELECT o.id, o.user_id, o.name, o.slug, o.org_type, o.cac_number, o.location, o.website, o.logo_url, o.focus_area,
      coalesce(o.contact_email, u.email) AS email, o.contact_phone AS phone, o.verification_status::TEXT AS status, o.verified_at, o.rejection_reason,
      u.created_at AS joined, greatest(a.last_sign_in_at, (SELECT max(d.day)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' FROM public.active_days d WHERE d.user_id = u.id)) AS last_seen, u.suspended_at,
      array_remove(ARRAY[CASE WHEN coalesce(o.org_type, '') = '' THEN 'type' END, CASE WHEN coalesce(o.cac_number, '') = '' THEN 'CAC number' END,
        CASE WHEN coalesce(o.location, '') = '' THEN 'location' END, CASE WHEN coalesce(o.bio, '') = '' THEN 'description' END,
        CASE WHEN coalesce(o.logo_url, '') = '' THEN 'logo' END], NULL) AS missing,
      (SELECT count(*) FROM storage.objects f WHERE f.bucket_id = 'verification_documents' AND f.name LIKE o.user_id::TEXT || '/%') AS documents,
      (SELECT count(*) FROM public.gigs g WHERE g.organization_id = o.id) AS gigs,
      (SELECT count(*) FROM public.gigs g WHERE g.organization_id = o.id AND public.gig_state(g.status, g.date_start, g.date_end) = 'open') AS open_gigs,
      (SELECT count(*) FROM public.organization_followers f WHERE f.organization_id = o.id) AS followers, n.*
    FROM public.organizations o
    JOIN public.users u ON u.id = o.user_id
    JOIN auth.users a ON a.id = u.id
    LEFT JOIN LATERAL (
      SELECT count(*) AS applied, count(*) FILTER (WHERE status = 'pending') AS waiting, count(*) FILTER (WHERE status = 'accepted') AS accepted,
        count(*) FILTER (WHERE came) AS showed_up, count(work_id) AS handed_in, count(*) FILTER (WHERE work = 'pending') AS to_review, count(*) FILTER (WHERE work = 'approved') AS work_approved,
        round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM decided_at - applied_at)) / 3600)::NUMERIC, 1) AS reply_hours
      FROM public.admin_progress WHERE org_id = o.id) n ON TRUE
    ORDER BY u.created_at DESC LIMIT 5000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_gigs() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]'::JSONB) FROM (
    SELECT g.id, g.title, g.slug, g.status, public.gig_state(g.status, g.date_start, g.date_end) AS state, g.rejection_reason,
      o.id AS org_id, o.name AS org_name, o.verification_status::TEXT AS org_status, g.type::TEXT AS type, g.type = 'skilled' AS needs_work, g.category, g.location,
      g.date_start, g.date_end, g.hours_required, g.volunteers_needed, g.created_at, n.*,
      (SELECT count(*) FROM public.certificates c WHERE c.gig_id = g.id) AS certificates
    FROM public.gigs g
    JOIN public.organizations o ON o.id = g.organization_id
    LEFT JOIN LATERAL (
      SELECT count(*) AS applied, count(*) FILTER (WHERE status = 'pending') AS waiting, count(*) FILTER (WHERE status = 'accepted') AS accepted,
        count(*) FILTER (WHERE came) AS showed_up, count(work_id) AS handed_in, count(*) FILTER (WHERE work = 'pending') AS to_review, count(*) FILTER (WHERE work = 'approved') AS work_approved
      FROM public.admin_progress WHERE gig_id = g.id) n ON TRUE
    ORDER BY g.created_at DESC LIMIT 5000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_applications() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.applied_at DESC), '[]'::JSONB) FROM (
    SELECT p.id, p.status, p.applied_at, p.decided_at, ap.pitch, p.came, p.needs_work, p.gig_state, p.work, p.work_id, p.submitted_at, p.reviewed_at,
      s.content AS work_text, s.drive_link AS work_link, s.file_urls AS work_files, s.feedback AS work_feedback,
      p.volunteer_id, coalesce(v.full_name, u.email) AS volunteer, u.email, p.gig_id, g.title AS gig, p.org_id, o.name AS org_name
    FROM public.admin_progress p
    JOIN public.applications ap ON ap.id = p.id
    JOIN public.users u ON u.id = p.volunteer_id
    LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
    JOIN public.gigs g ON g.id = p.gig_id
    JOIN public.organizations o ON o.id = p.org_id
    LEFT JOIN public.submissions s ON s.id = p.work_id
    ORDER BY p.applied_at DESC LIMIT 5000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_overview() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE today DATE := (now() AT TIME ZONE 'Africa/Lagos')::DATE;
BEGIN
  PERFORM public.admin_guard();
  RETURN jsonb_build_object(
    'people', (SELECT count(*) FROM public.users),
    'new_week', (SELECT count(*) FROM public.users WHERE created_at >= now() - INTERVAL '7 days'),
    'new_before', (SELECT count(*) FROM public.users WHERE created_at >= now() - INTERVAL '14 days' AND created_at < now() - INTERVAL '7 days'),
    'active_week', (SELECT count(DISTINCT user_id) FROM public.active_days WHERE day > today - 7),
    'active_month', (SELECT count(DISTINCT user_id) FROM public.active_days WHERE day > today - 30),
    'organisations', (SELECT count(*) FROM public.organizations),
    'verified', (SELECT count(*) FROM public.organizations WHERE verification_status = 'verified'),
    'open_gigs', (SELECT count(*) FROM public.gigs g WHERE public.gig_state(g.status, g.date_start, g.date_end) = 'open'),
    'gigs', (SELECT count(*) FROM public.gigs),
    'applications', (SELECT count(*) FROM public.applications),
    'showed_up', (SELECT count(*) FROM public.admin_progress WHERE came),
    'handed_in', (SELECT count(*) FROM public.submissions),
    'work_approved', (SELECT count(*) FROM public.submissions WHERE status = 'approved'),
    'certificates', (SELECT count(*) FROM public.certificates WHERE revoked_at IS NULL),
    'hours', (SELECT coalesce(sum(hours), 0) FROM public.attendance WHERE attended),
    'todo', jsonb_build_object(
      'verify', (SELECT count(*) FROM public.organizations o JOIN public.users u ON u.id = o.user_id WHERE o.verification_status = 'pending' AND u.suspended_at IS NULL),
      'inbox', (SELECT count(*) FROM public.contact_messages WHERE status = 'new'),
      'reports', (SELECT count(*) FROM public.message_reports),
      'waiting', (SELECT count(*) FROM public.admin_progress WHERE status = 'pending' AND applied_at < now() - INTERVAL '3 days' AND gig_state = 'open'),
      'empty_soon', (SELECT count(*) FROM public.gigs g WHERE public.gig_state(g.status, g.date_start, g.date_end) = 'open' AND g.date_start < now() + INTERVAL '3 days'
        AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.gig_id = g.id AND a.status = 'accepted')),
      'unmarked', (SELECT count(*) FROM (SELECT gig_id FROM public.admin_progress WHERE status = 'accepted' AND NOT needs_work AND gig_state = 'ended' GROUP BY 1
        HAVING NOT bool_or(came OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = id))) m),
      'work_late', (SELECT count(*) FROM public.admin_progress WHERE work = 'pending' AND submitted_at < now() - INTERVAL '3 days'),
      'work_missing', (SELECT count(*) FROM public.admin_progress WHERE status = 'accepted' AND needs_work AND work_id IS NULL AND NOT came AND gig_state = 'ended')),
    'signups', (SELECT jsonb_agg(jsonb_build_object('day', d::DATE,
        'volunteers', (SELECT count(*) FROM public.users u WHERE (u.created_at AT TIME ZONE 'Africa/Lagos')::DATE = d::DATE AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = u.id)),
        'organisations', (SELECT count(*) FROM public.users u WHERE (u.created_at AT TIME ZONE 'Africa/Lagos')::DATE = d::DATE AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = u.id))) ORDER BY d)
      FROM generate_series(today - 29, today, INTERVAL '1 day') d),
    'latest', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.at DESC), '[]'::JSONB) FROM (
      SELECT * FROM (
        SELECT 'joined' AS what, u.id, 'people' AS page, coalesce(o.name, v.full_name, u.email) AS who, CASE WHEN o.id IS NULL THEN 'volunteer' ELSE 'organisation' END AS thing, u.created_at AS at
          FROM public.users u LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id LEFT JOIN public.organizations o ON o.user_id = u.id
        UNION ALL SELECT 'applied', g.id, 'gigs', coalesce(v.full_name, 'A volunteer'), g.title, a.applied_at FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id LEFT JOIN public.volunteer_profiles v ON v.user_id = a.volunteer_id
        UNION ALL SELECT 'handed_in', g.id, 'gigs', coalesce(v.full_name, 'A volunteer'), g.title, s.submitted_at FROM public.submissions s JOIN public.gigs g ON g.id = s.gig_id LEFT JOIN public.volunteer_profiles v ON v.user_id = s.volunteer_id
        UNION ALL SELECT 'posted', g.id, 'gigs', o.name, g.title, g.created_at FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id
        UNION ALL SELECT 'certified', c.volunteer_id, 'people', coalesce(c.recipient_name, v.full_name, 'A volunteer'), g.title, c.issued_at FROM public.certificates c JOIN public.gigs g ON g.id = c.gig_id LEFT JOIN public.volunteer_profiles v ON v.user_id = c.volunteer_id
      ) e ORDER BY e.at DESC LIMIT 7) x));
END $$;

CREATE OR REPLACE FUNCTION public.admin_product(days INTEGER DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE since TIMESTAMPTZ := CASE WHEN days IS NULL THEN '-infinity'::TIMESTAMPTZ ELSE now() - make_interval(days => days) END;
BEGIN
  PERFORM public.admin_guard();
  RETURN (
    WITH app AS (
      SELECT *, came OR coalesce(work = 'approved', FALSE) AS did, gig_state IN ('ended', 'closed', 'completed') AS over FROM public.admin_progress
    ), vol AS (
      SELECT u.id, u.created_at, (SELECT max(d.day) FROM public.active_days d WHERE d.user_id = u.id) - (u.created_at AT TIME ZONE 'Africa/Lagos')::DATE AS stayed, a.email_confirmed_at IS NOT NULL AS confirmed,
        coalesce(cardinality(v.interests), 0) > 0 AND coalesce(v.bio, '') <> '' AS done, v.interests, nullif(trim(initcap(split_part(v.location, ',', 1))), '') AS place,
        p.first_applied, coalesce(p.accepted, FALSE) AS accepted, coalesce(p.did, FALSE) AS did,
        EXISTS (SELECT 1 FROM public.certificates c WHERE c.volunteer_id = u.id AND c.revoked_at IS NULL) AS certified
      FROM public.users u JOIN auth.users a ON a.id = u.id LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
      LEFT JOIN LATERAL (SELECT min(applied_at) AS first_applied, bool_or(app.status = 'accepted') AS accepted, bool_or(app.did) AS did FROM app WHERE app.volunteer_id = u.id) p ON TRUE
      WHERE u.role = 'volunteer' AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = u.id)
    )
    SELECT jsonb_build_object(
      'funnel', (SELECT jsonb_build_object('joined', count(*), 'confirmed', count(*) FILTER (WHERE confirmed), 'profile', count(*) FILTER (WHERE done), 'applied', count(first_applied),
        'accepted', count(*) FILTER (WHERE accepted), 'did', count(*) FILTER (WHERE did), 'certified', count(*) FILTER (WHERE certified)) FROM vol WHERE created_at >= since),
      'months', (SELECT jsonb_agg(jsonb_build_object('month', m::DATE,
          'joined', (SELECT count(*) FROM vol WHERE date_trunc('month', vol.created_at AT TIME ZONE 'Africa/Lagos') = m),
          'applied', (SELECT count(*) FROM app WHERE date_trunc('month', app.applied_at AT TIME ZONE 'Africa/Lagos') = m),
          'active', (SELECT count(DISTINCT d.user_id) FROM public.active_days d WHERE date_trunc('month', d.day::TIMESTAMP) = m),
          'gigs', (SELECT count(*) FROM public.gigs g WHERE date_trunc('month', g.created_at AT TIME ZONE 'Africa/Lagos') = m),
          'showed_up', (SELECT count(*) FROM app WHERE came AND date_trunc('month', date_start AT TIME ZONE 'Africa/Lagos') = m),
          'work_approved', (SELECT count(*) FROM app WHERE work = 'approved' AND NOT came AND date_trunc('month', reviewed_at AT TIME ZONE 'Africa/Lagos') = m)) ORDER BY m)
        FROM generate_series(date_trunc('month', now() AT TIME ZONE 'Africa/Lagos') - INTERVAL '5 months', date_trunc('month', now() AT TIME ZONE 'Africa/Lagos'), INTERVAL '1 month') m),
      'in_person', (SELECT jsonb_build_object('accepted', count(*), 'showed_up', count(*) FILTER (WHERE came)) FROM app WHERE NOT needs_work AND status = 'accepted' AND over AND applied_at >= since),
      'work', (SELECT jsonb_build_object('accepted', count(*), 'handed_in', count(work_id), 'approved', count(*) FILTER (WHERE work = 'approved'), 'to_review', count(*) FILTER (WHERE work = 'pending'), 'changes', count(*) FILTER (WHERE work = 'rejected'),
        'review_hours', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM reviewed_at - submitted_at)) / 3600)::NUMERIC, 1)) FROM app WHERE needs_work AND status = 'accepted' AND applied_at >= since),
      'cohorts', (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.month), '[]'::JSONB) FROM (
        SELECT date_trunc('month', created_at AT TIME ZONE 'Africa/Lagos')::DATE AS month, count(*) AS size,
          count(*) FILTER (WHERE created_at < now() - INTERVAL '1 day') AS ready1, count(*) FILTER (WHERE stayed >= 1) AS back1,
          count(*) FILTER (WHERE created_at < now() - INTERVAL '7 days') AS ready7, count(*) FILTER (WHERE stayed >= 7) AS back7,
          count(*) FILTER (WHERE created_at < now() - INTERVAL '30 days') AS ready30, count(*) FILTER (WHERE stayed >= 30) AS back30
        FROM vol GROUP BY 1 ORDER BY 1 DESC LIMIT 6) c),
      'days_to_apply', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_applied - created_at)) / 86400)::NUMERIC, 1) FROM vol WHERE first_applied IS NOT NULL AND created_at >= since),
      'hours_to_reply', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM decided_at - applied_at)) / 3600)::NUMERIC, 1) FROM app WHERE decided_at IS NOT NULL AND applied_at >= since),
      'never_answered', (SELECT count(*) FROM app WHERE status = 'pending' AND gig_state <> 'open' AND applied_at >= since),
      'places', (SELECT coalesce(sum(g.volunteers_needed), 0) FROM public.gigs g WHERE g.volunteers_needed IS NOT NULL AND g.created_at >= since),
      'places_filled', (SELECT count(*) FROM app JOIN public.gigs g ON g.id = app.gig_id WHERE g.volunteers_needed IS NOT NULL AND app.status = 'accepted' AND g.created_at >= since),
      'gigs', (SELECT count(*) FROM public.gigs WHERE created_at >= since AND status <> 'draft'),
      'gigs_no_applicants', (SELECT count(*) FROM public.gigs g WHERE g.created_at >= since AND g.status <> 'draft' AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.gig_id = g.id)),
      'applications', (SELECT count(*) FROM app WHERE applied_at >= since),
      'repeat', (SELECT count(*) FROM (SELECT volunteer_id FROM app WHERE did GROUP BY 1 HAVING count(*) > 1) r),
      'interests', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'people', n) ORDER BY n DESC, name), '[]'::JSONB) FROM (SELECT unnest(interests) AS name, count(*) AS n FROM vol GROUP BY 1 ORDER BY 2 DESC LIMIT 8) i),
      'categories', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'gigs', n, 'open', o) ORDER BY n DESC, name), '[]'::JSONB) FROM (
        SELECT coalesce(nullif(category, ''), 'Not set') AS name, count(*) AS n, count(*) FILTER (WHERE public.gig_state(status, date_start, date_end) = 'open') AS o FROM public.gigs GROUP BY 1 ORDER BY 2 DESC LIMIT 10) c),
      'locations', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'people', n) ORDER BY n DESC, name), '[]'::JSONB) FROM (SELECT place AS name, count(*) AS n FROM vol WHERE place IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 8) l)
    ));
END $$;

NOTIFY pgrst, 'reload schema';
