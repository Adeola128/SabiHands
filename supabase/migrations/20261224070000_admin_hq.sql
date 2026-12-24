-- The new HQ. Every function here first checks that the caller is an admin, and every change writes itself
-- into the activity log. Changes no existing people, gigs or applications. Safe to run more than once.

-- 1. What the log, notes, inbox and ideas need -------------------------------------------------------------
ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS actor_email TEXT;
ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS label TEXT;
ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::JSONB;
ALTER TABLE public.audit_log ALTER COLUMN target_id DROP NOT NULL;
ALTER TABLE public.audit_log DROP CONSTRAINT IF EXISTS audit_log_actor_id_fkey;
ALTER TABLE public.audit_log ADD CONSTRAINT audit_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS audit_log_when ON public.audit_log (created_at DESC);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS suspended_reason TEXT;

ALTER TABLE public.contact_messages ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'new';
ALTER TABLE public.contact_messages DROP CONSTRAINT IF EXISTS contact_messages_status_check;
ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_status_check CHECK (status IN ('new', 'waiting', 'done'));
ALTER TABLE public.contact_messages ADD COLUMN IF NOT EXISTS handled_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin' AND suspended_at IS NULL);
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE TABLE IF NOT EXISTS public.admin_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  author_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_notes_subject ON public.admin_notes (subject_id, created_at DESC);
ALTER TABLE public.admin_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_notes FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.product_ideas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  detail TEXT CHECK (char_length(detail) <= 2000),
  stage TEXT NOT NULL DEFAULT 'idea' CHECK (stage IN ('idea', 'planned', 'building', 'shipped')),
  impact INTEGER NOT NULL DEFAULT 3 CHECK (impact BETWEEN 1 AND 5),
  effort INTEGER NOT NULL DEFAULT 3 CHECK (effort BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.product_ideas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_ideas FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_ideas TO authenticated;
DROP POLICY IF EXISTS "Admins manage ideas" ON public.product_ideas;
CREATE POLICY "Admins manage ideas" ON public.product_ideas FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete files" ON storage.objects;
CREATE POLICY "Admins can delete files" ON storage.objects FOR DELETE TO authenticated USING (public.is_admin());

-- One row for each day a person opens the app. Supabase only remembers the last sign-in, which can't show who comes back.
CREATE TABLE IF NOT EXISTS public.active_days (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS active_days_day ON public.active_days (day);
ALTER TABLE public.active_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.active_days FROM anon, authenticated;
INSERT INTO public.active_days (user_id, day)
  SELECT u.id, (t AT TIME ZONE 'Africa/Lagos')::DATE FROM public.users u JOIN auth.users a ON a.id = u.id CROSS JOIN LATERAL unnest(ARRAY[u.created_at, a.last_sign_in_at]) t WHERE t IS NOT NULL
  ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.i_was_here() RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.active_days (user_id, day) SELECT id, (now() AT TIME ZONE 'Africa/Lagos')::DATE FROM public.users WHERE id = auth.uid() ON CONFLICT DO NOTHING;
$$;
REVOKE ALL ON FUNCTION public.i_was_here() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_was_here() TO authenticated;

-- 2. Helpers -------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_guard() RETURNS VOID
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only a Ralvo admin can do this.' USING ERRCODE = '42501'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_log(what TEXT, kind TEXT, target UUID, named TEXT, extra JSONB DEFAULT '{}'::JSONB) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.audit_log (actor_id, actor_email, action, target_type, target_id, label, details)
  SELECT auth.uid(), (SELECT email FROM public.users WHERE id = auth.uid()), what, kind, target, named, coalesce(extra, '{}'::JSONB);
$$;

CREATE OR REPLACE FUNCTION public.gig_state(status TEXT, starts TIMESTAMPTZ, ends TIMESTAMPTZ) RETURNS TEXT
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN status = 'rejected' THEN 'taken_down'
    WHEN status IN ('draft', 'closed', 'completed') THEN status
    WHEN coalesce(ends, starts + INTERVAL '1 day') < now() THEN 'ended'
    ELSE 'open' END;
$$;

-- 3. Lists ---------------------------------------------------------------------------------------------------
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
      o.id AS org_id, o.name AS org_name, o.verification_status::TEXT AS org_status,
      coalesce(p.applied, 0) AS applied, coalesce(p.accepted, 0) AS accepted, coalesce(p.showed_up, 0) AS showed_up,
      (SELECT count(*) FROM public.certificates c WHERE c.volunteer_id = u.id AND c.revoked_at IS NULL) AS certificates
    FROM public.users u
    JOIN auth.users a ON a.id = u.id
    LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
    LEFT JOIN public.organizations o ON o.user_id = u.id
    LEFT JOIN LATERAL (
      SELECT count(*) AS applied, count(*) FILTER (WHERE ap.status = 'accepted') AS accepted,
        count(*) FILTER (WHERE ap.checked_in_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = ap.id AND t.attended)) AS showed_up
      FROM public.applications ap WHERE ap.volunteer_id = u.id) p ON TRUE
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
      (SELECT count(*) FROM public.organization_followers f WHERE f.organization_id = o.id) AS followers,
      n.applied, n.waiting, n.accepted, n.showed_up, n.reply_hours
    FROM public.organizations o
    JOIN public.users u ON u.id = o.user_id
    JOIN auth.users a ON a.id = u.id
    LEFT JOIN LATERAL (
      SELECT count(*) AS applied, count(*) FILTER (WHERE ap.status = 'pending') AS waiting, count(*) FILTER (WHERE ap.status = 'accepted') AS accepted,
        count(*) FILTER (WHERE ap.checked_in_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = ap.id AND t.attended)) AS showed_up,
        round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM ap.decided_at - ap.applied_at)) / 3600)::NUMERIC, 1) AS reply_hours
      FROM public.applications ap JOIN public.gigs g ON g.id = ap.gig_id WHERE g.organization_id = o.id) n ON TRUE
    ORDER BY u.created_at DESC LIMIT 5000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_gigs() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]'::JSONB) FROM (
    SELECT g.id, g.title, g.slug, g.status, public.gig_state(g.status, g.date_start, g.date_end) AS state, g.rejection_reason,
      o.id AS org_id, o.name AS org_name, o.verification_status::TEXT AS org_status, g.type::TEXT AS type, g.category, g.location,
      g.date_start, g.date_end, g.hours_required, g.volunteers_needed, g.created_at,
      n.applied, n.waiting, n.accepted, n.showed_up,
      (SELECT count(*) FROM public.certificates c WHERE c.gig_id = g.id) AS certificates
    FROM public.gigs g
    JOIN public.organizations o ON o.id = g.organization_id
    LEFT JOIN LATERAL (
      SELECT count(*) AS applied, count(*) FILTER (WHERE ap.status = 'pending') AS waiting, count(*) FILTER (WHERE ap.status = 'accepted') AS accepted,
        count(*) FILTER (WHERE ap.checked_in_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = ap.id AND t.attended)) AS showed_up
      FROM public.applications ap WHERE ap.gig_id = g.id) n ON TRUE
    ORDER BY g.created_at DESC LIMIT 5000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_applications() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.applied_at DESC), '[]'::JSONB) FROM (
    SELECT ap.id, ap.status::TEXT AS status, ap.applied_at, ap.decided_at, ap.pitch, ap.checked_in_at,
      EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = ap.id AND t.attended) AS attended,
      ap.volunteer_id, coalesce(v.full_name, u.email) AS volunteer, u.email, g.id AS gig_id, g.title AS gig,
      public.gig_state(g.status, g.date_start, g.date_end) AS gig_state, o.id AS org_id, o.name AS org_name
    FROM public.applications ap
    JOIN public.users u ON u.id = ap.volunteer_id
    LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
    JOIN public.gigs g ON g.id = ap.gig_id
    JOIN public.organizations o ON o.id = g.organization_id
    ORDER BY ap.applied_at DESC LIMIT 5000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_certificates() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.issued_at DESC), '[]'::JSONB) FROM (
    SELECT c.id, c.verification_code AS code, c.issued_at, c.revoked_at, c.volunteer_id, coalesce(c.recipient_name, v.full_name, u.email) AS volunteer,
      g.id AS gig_id, g.title AS gig, o.id AS org_id, o.name AS org_name, t.hours
    FROM public.certificates c
    JOIN public.users u ON u.id = c.volunteer_id
    LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
    JOIN public.gigs g ON g.id = c.gig_id
    JOIN public.organizations o ON o.id = g.organization_id
    LEFT JOIN public.attendance t ON t.id = c.attendance_id
    ORDER BY c.issued_at DESC LIMIT 5000) x);
END $$;

-- Community posts, and only the private messages that somebody reported
CREATE OR REPLACE FUNCTION public.admin_community() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN jsonb_build_object(
    'posts', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]'::JSONB) FROM (
      SELECT p.id, p.content, p.image_url, p.created_at, p.author_id, coalesce(v.full_name, o.name, u.email) AS author,
        (SELECT count(*) FROM public.community_likes l WHERE l.post_id = p.id) AS likes,
        (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'content', c.content, 'created_at', c.created_at, 'author_id', c.author_id,
          'author', coalesce(cv.full_name, co.name, cu.email)) ORDER BY c.created_at), '[]'::JSONB)
          FROM public.community_comments c JOIN public.users cu ON cu.id = c.author_id
          LEFT JOIN public.volunteer_profiles cv ON cv.user_id = cu.id LEFT JOIN public.organizations co ON co.user_id = cu.id WHERE c.post_id = p.id) AS comments
      FROM public.community_posts p JOIN public.users u ON u.id = p.author_id
      LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id LEFT JOIN public.organizations o ON o.user_id = u.id
      ORDER BY p.created_at DESC LIMIT 500) x),
    'reports', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]'::JSONB) FROM (
      SELECT r.id, r.reason, r.created_at, m.content, m.sender_id, coalesce(v.full_name, o.name, u.email) AS sender, r.reporter_id, ru.email AS reporter
      FROM public.message_reports r JOIN public.messages m ON m.id = r.message_id JOIN public.users u ON u.id = m.sender_id JOIN public.users ru ON ru.id = r.reporter_id
      LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id LEFT JOIN public.organizations o ON o.user_id = u.id
      ORDER BY r.created_at DESC LIMIT 500) x));
END $$;

CREATE OR REPLACE FUNCTION public.admin_inbox() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]'::JSONB) FROM (
    SELECT m.*, u.id AS user_id FROM public.contact_messages m LEFT JOIN public.users u ON lower(u.email) = lower(m.email)
    ORDER BY m.created_at DESC LIMIT 2000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_activity() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC), '[]'::JSONB) FROM (
    SELECT id, actor_email, action, target_type, target_id, label, details, created_at FROM public.audit_log ORDER BY created_at DESC LIMIT 2000) x);
END $$;

-- 4. One person, organisation or gig, with everything about them ----------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_about(subject UUID) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'notes', (SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.created_at DESC), '[]'::JSONB) FROM public.admin_notes n WHERE n.subject_id = subject),
    'history', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'actor_email', l.actor_email, 'details', l.details, 'created_at', l.created_at) ORDER BY l.created_at DESC), '[]'::JSONB)
      FROM public.audit_log l WHERE l.target_id = subject));
$$;

CREATE OR REPLACE FUNCTION public.admin_person(person UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE org UUID;
BEGIN
  PERFORM public.admin_guard();
  SELECT id INTO org FROM public.organizations WHERE user_id = person;
  RETURN (SELECT p FROM jsonb_array_elements(public.admin_people()) p WHERE (p->>'id')::UUID = person)
    || public.admin_about(person)
    || jsonb_build_object(
      'profile', (SELECT to_jsonb(v) - 'user_id' FROM public.volunteer_profiles v WHERE v.user_id = person),
      'applications', (SELECT coalesce(jsonb_agg(a), '[]'::JSONB) FROM jsonb_array_elements(public.admin_applications()) a WHERE (a->>'volunteer_id')::UUID = person),
      'certificate_list', (SELECT coalesce(jsonb_agg(c), '[]'::JSONB) FROM jsonb_array_elements(public.admin_certificates()) c WHERE (c->>'volunteer_id')::UUID = person),
      'posts', (SELECT count(*) FROM public.community_posts c WHERE c.author_id = person) + (SELECT count(*) FROM public.community_comments c WHERE c.author_id = person),
      'files', (SELECT coalesce(jsonb_agg(jsonb_build_object('bucket', f.bucket_id, 'name', f.name)), '[]'::JSONB) FROM storage.objects f
        WHERE f.owner = person OR (f.bucket_id = 'verification_documents' AND f.name LIKE person::TEXT || '/%')),
      'org_gigs', (SELECT count(*) FROM public.gigs g WHERE g.organization_id = org),
      'org_applications', (SELECT count(*) FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id WHERE g.organization_id = org),
      'org_certificates', (SELECT count(*) FROM public.certificates c JOIN public.gigs g ON g.id = c.gig_id WHERE g.organization_id = org AND c.volunteer_id <> person));
END $$;

CREATE OR REPLACE FUNCTION public.admin_organisation(org UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT p FROM jsonb_array_elements(public.admin_organisations()) p WHERE (p->>'id')::UUID = org)
    || public.admin_about(org)
    || jsonb_build_object(
      'bio', (SELECT o.bio FROM public.organizations o WHERE o.id = org),
      'gig_list', (SELECT coalesce(jsonb_agg(g), '[]'::JSONB) FROM jsonb_array_elements(public.admin_gigs()) g WHERE (g->>'org_id')::UUID = org),
      'team', (SELECT coalesce(jsonb_agg(jsonb_build_object('email', m.invited_email, 'role', m.role, 'status', m.status, 'user_id', m.user_id)), '[]'::JSONB)
        FROM public.organization_members m WHERE m.organization_id = org));
END $$;

CREATE OR REPLACE FUNCTION public.admin_gig(gig UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT p FROM jsonb_array_elements(public.admin_gigs()) p WHERE (p->>'id')::UUID = gig)
    || public.admin_about(gig)
    || (SELECT jsonb_build_object('description', g.description, 'image_url', g.image_url, 'skills_required', g.skills_required) FROM public.gigs g WHERE g.id = gig)
    || jsonb_build_object('applicants', (SELECT coalesce(jsonb_agg(a), '[]'::JSONB) FROM jsonb_array_elements(public.admin_applications()) a WHERE (a->>'gig_id')::UUID = gig));
END $$;

CREATE OR REPLACE FUNCTION public.admin_search(words TEXT) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE q TEXT := '%' || replace(replace(trim(words), '%', '\%'), '_', '\_') || '%';
BEGIN
  PERFORM public.admin_guard();
  IF length(trim(words)) < 2 THEN RETURN '[]'::JSONB; END IF;
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]'::JSONB) FROM (
    (SELECT 'person' AS kind, u.id, coalesce(v.full_name, o.name, u.email) AS title, u.email AS detail FROM public.users u LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id LEFT JOIN public.organizations o ON o.user_id = u.id
      WHERE u.email ILIKE q OR v.full_name ILIKE q OR v.phone ILIKE q ORDER BY u.created_at DESC LIMIT 6)
    UNION ALL
    (SELECT 'organisation', o.id, o.name, coalesce(o.location, o.org_type, '') FROM public.organizations o WHERE o.name ILIKE q OR o.cac_number ILIKE q LIMIT 6)
    UNION ALL
    (SELECT 'gig', g.id, g.title, o.name FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id WHERE g.title ILIKE q ORDER BY g.created_at DESC LIMIT 6)
    UNION ALL
    (SELECT 'certificate', c.volunteer_id, c.verification_code, coalesce(c.recipient_name, '') FROM public.certificates c WHERE c.verification_code ILIKE q LIMIT 4)) x);
END $$;

-- 5. The home screen -----------------------------------------------------------------------------------------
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
    'showed_up', (SELECT count(*) FROM public.applications ap WHERE ap.checked_in_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = ap.id AND t.attended)),
    'certificates', (SELECT count(*) FROM public.certificates WHERE revoked_at IS NULL),
    'hours', (SELECT coalesce(sum(hours), 0) FROM public.attendance WHERE attended),
    'todo', jsonb_build_object(
      'verify', (SELECT count(*) FROM public.organizations o JOIN public.users u ON u.id = o.user_id WHERE o.verification_status = 'pending' AND u.suspended_at IS NULL),
      'inbox', (SELECT count(*) FROM public.contact_messages WHERE status = 'new'),
      'reports', (SELECT count(*) FROM public.message_reports),
      'waiting', (SELECT count(*) FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id WHERE a.status = 'pending' AND a.applied_at < now() - INTERVAL '3 days' AND public.gig_state(g.status, g.date_start, g.date_end) = 'open'),
      'empty_soon', (SELECT count(*) FROM public.gigs g WHERE public.gig_state(g.status, g.date_start, g.date_end) = 'open' AND g.date_start < now() + INTERVAL '3 days'
        AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.gig_id = g.id AND a.status = 'accepted')),
      'unmarked', (SELECT count(*) FROM public.gigs g WHERE public.gig_state(g.status, g.date_start, g.date_end) = 'ended'
        AND EXISTS (SELECT 1 FROM public.applications a WHERE a.gig_id = g.id AND a.status = 'accepted')
        AND NOT EXISTS (SELECT 1 FROM public.applications a JOIN public.attendance t ON t.application_id = a.id WHERE a.gig_id = g.id))),
    'signups', (SELECT jsonb_agg(jsonb_build_object('day', d::DATE,
        'volunteers', (SELECT count(*) FROM public.users u WHERE (u.created_at AT TIME ZONE 'Africa/Lagos')::DATE = d::DATE AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = u.id)),
        'organisations', (SELECT count(*) FROM public.users u WHERE (u.created_at AT TIME ZONE 'Africa/Lagos')::DATE = d::DATE AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = u.id))) ORDER BY d)
      FROM generate_series(today - 29, today, INTERVAL '1 day') d),
    'latest', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.at DESC), '[]'::JSONB) FROM (
      SELECT * FROM (
        SELECT 'joined' AS what, u.id, 'people' AS page, coalesce(o.name, v.full_name, u.email) AS who, CASE WHEN o.id IS NULL THEN 'volunteer' ELSE 'organisation' END AS thing, u.created_at AS at
          FROM public.users u LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id LEFT JOIN public.organizations o ON o.user_id = u.id
        UNION ALL SELECT 'applied', g.id, 'gigs', coalesce(v.full_name, 'A volunteer'), g.title, a.applied_at FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id LEFT JOIN public.volunteer_profiles v ON v.user_id = a.volunteer_id
        UNION ALL SELECT 'posted', g.id, 'gigs', o.name, g.title, g.created_at FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id
        UNION ALL SELECT 'certified', c.volunteer_id, 'people', coalesce(c.recipient_name, v.full_name, 'A volunteer'), g.title, c.issued_at FROM public.certificates c JOIN public.gigs g ON g.id = c.gig_id LEFT JOIN public.volunteer_profiles v ON v.user_id = c.volunteer_id
      ) e ORDER BY e.at DESC LIMIT 7) x));
END $$;

-- 6. For the product manager ---------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_product(days INTEGER DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE since TIMESTAMPTZ := CASE WHEN days IS NULL THEN '-infinity'::TIMESTAMPTZ ELSE now() - make_interval(days => days) END;
BEGIN
  PERFORM public.admin_guard();
  RETURN (
    WITH vol AS (
      SELECT u.id, u.created_at, (SELECT max(d.day) FROM public.active_days d WHERE d.user_id = u.id) - (u.created_at AT TIME ZONE 'Africa/Lagos')::DATE AS stayed, a.email_confirmed_at IS NOT NULL AS confirmed,
        coalesce(cardinality(v.interests), 0) > 0 AND coalesce(v.bio, '') <> '' AS done, v.interests, nullif(trim(initcap(split_part(v.location, ',', 1))), '') AS place,
        (SELECT min(x.applied_at) FROM public.applications x WHERE x.volunteer_id = u.id) AS first_applied,
        EXISTS (SELECT 1 FROM public.applications x WHERE x.volunteer_id = u.id AND x.status = 'accepted') AS accepted,
        EXISTS (SELECT 1 FROM public.applications x WHERE x.volunteer_id = u.id AND (x.checked_in_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = x.id AND t.attended))) AS showed_up,
        EXISTS (SELECT 1 FROM public.certificates c WHERE c.volunteer_id = u.id AND c.revoked_at IS NULL) AS certified
      FROM public.users u JOIN auth.users a ON a.id = u.id LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id
      WHERE u.role = 'volunteer' AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = u.id)
    ), app AS (
      SELECT x.*, (x.checked_in_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.attendance t WHERE t.application_id = x.id AND t.attended)) AS came,
        public.gig_state(g.status, g.date_start, g.date_end) AS gstate
      FROM public.applications x JOIN public.gigs g ON g.id = x.gig_id
    )
    SELECT jsonb_build_object(
      'funnel', (SELECT jsonb_build_object('joined', count(*), 'confirmed', count(*) FILTER (WHERE confirmed), 'profile', count(*) FILTER (WHERE done), 'applied', count(first_applied),
        'accepted', count(*) FILTER (WHERE accepted), 'showed_up', count(*) FILTER (WHERE showed_up), 'certified', count(*) FILTER (WHERE certified)) FROM vol WHERE created_at >= since),
      'months', (SELECT jsonb_agg(jsonb_build_object('month', m::DATE,
          'joined', (SELECT count(*) FROM vol WHERE date_trunc('month', vol.created_at AT TIME ZONE 'Africa/Lagos') = m),
          'applied', (SELECT count(*) FROM app WHERE date_trunc('month', app.applied_at AT TIME ZONE 'Africa/Lagos') = m),
          'active', (SELECT count(DISTINCT d.user_id) FROM public.active_days d WHERE date_trunc('month', d.day::TIMESTAMP) = m),
          'gigs', (SELECT count(*) FROM public.gigs g WHERE date_trunc('month', g.created_at AT TIME ZONE 'Africa/Lagos') = m),
          'showed_up', (SELECT count(*) FROM app JOIN public.gigs g ON g.id = app.gig_id WHERE app.came AND date_trunc('month', g.date_start AT TIME ZONE 'Africa/Lagos') = m)) ORDER BY m)
        FROM generate_series(date_trunc('month', now() AT TIME ZONE 'Africa/Lagos') - INTERVAL '5 months', date_trunc('month', now() AT TIME ZONE 'Africa/Lagos'), INTERVAL '1 month') m),
      'cohorts', (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.month), '[]'::JSONB) FROM (
        SELECT date_trunc('month', created_at AT TIME ZONE 'Africa/Lagos')::DATE AS month, count(*) AS size,
          count(*) FILTER (WHERE created_at < now() - INTERVAL '1 day') AS ready1, count(*) FILTER (WHERE stayed >= 1) AS back1,
          count(*) FILTER (WHERE created_at < now() - INTERVAL '7 days') AS ready7, count(*) FILTER (WHERE stayed >= 7) AS back7,
          count(*) FILTER (WHERE created_at < now() - INTERVAL '30 days') AS ready30, count(*) FILTER (WHERE stayed >= 30) AS back30
        FROM vol GROUP BY 1 ORDER BY 1 DESC LIMIT 6) c),
      'days_to_apply', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_applied - created_at)) / 86400)::NUMERIC, 1) FROM vol WHERE first_applied IS NOT NULL AND created_at >= since),
      'hours_to_reply', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM decided_at - applied_at)) / 3600)::NUMERIC, 1) FROM app WHERE decided_at IS NOT NULL AND applied_at >= since),
      'never_answered', (SELECT count(*) FROM app WHERE status = 'pending' AND gstate <> 'open' AND applied_at >= since),
      'places', (SELECT coalesce(sum(g.volunteers_needed), 0) FROM public.gigs g WHERE g.volunteers_needed IS NOT NULL AND g.created_at >= since),
      'places_filled', (SELECT count(*) FROM app JOIN public.gigs g ON g.id = app.gig_id WHERE g.volunteers_needed IS NOT NULL AND app.status = 'accepted' AND g.created_at >= since),
      'gigs', (SELECT count(*) FROM public.gigs WHERE created_at >= since AND status <> 'draft'),
      'gigs_no_applicants', (SELECT count(*) FROM public.gigs g WHERE g.created_at >= since AND g.status <> 'draft' AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.gig_id = g.id)),
      'applications', (SELECT count(*) FROM app WHERE applied_at >= since),
      'accepted_over', (SELECT count(*) FROM app WHERE status = 'accepted' AND gstate IN ('ended', 'closed', 'completed') AND applied_at >= since),
      'came_over', (SELECT count(*) FROM app WHERE came AND gstate IN ('ended', 'closed', 'completed') AND applied_at >= since),
      'repeat', (SELECT count(*) FROM (SELECT volunteer_id FROM app WHERE came GROUP BY 1 HAVING count(*) > 1) r),
      'interests', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'people', n) ORDER BY n DESC, name), '[]'::JSONB) FROM (SELECT unnest(interests) AS name, count(*) AS n FROM vol GROUP BY 1 ORDER BY 2 DESC LIMIT 8) i),
      'categories', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'gigs', n, 'open', o) ORDER BY n DESC, name), '[]'::JSONB) FROM (
        SELECT coalesce(nullif(category, ''), 'Not set') AS name, count(*) AS n, count(*) FILTER (WHERE public.gig_state(status, date_start, date_end) = 'open') AS o FROM public.gigs GROUP BY 1 ORDER BY 2 DESC LIMIT 10) c),
      'locations', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'people', n) ORDER BY n DESC, name), '[]'::JSONB) FROM (SELECT place AS name, count(*) AS n FROM vol WHERE place IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 8) l)
    ));
END $$;

-- 7. Doing things --------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_note(subject UUID, words TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  INSERT INTO public.admin_notes (subject_id, body, author_email) SELECT subject, trim(words), email FROM public.users WHERE id = auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_note(note UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  DELETE FROM public.admin_notes WHERE id = note;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_organisation(org UUID, new_status TEXT, reason TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD;
BEGIN
  PERFORM public.admin_guard();
  SELECT * INTO was FROM public.organizations WHERE id = org;
  IF NOT FOUND THEN RAISE EXCEPTION 'That organisation no longer exists.'; END IF;
  IF new_status = 'rejected' AND coalesce(trim(reason), '') = '' THEN RAISE EXCEPTION 'Say what they need to fix.'; END IF;
  UPDATE public.organizations SET verification_status = new_status::public.verification_status,
    verified_at = CASE WHEN new_status = 'verified' THEN now() END,
    rejection_reason = CASE WHEN new_status = 'rejected' THEN trim(reason) END WHERE id = org;
  PERFORM public.admin_log('organisation_' || new_status, 'organisation', org, was.name, jsonb_strip_nulls(jsonb_build_object('from', was.verification_status, 'reason', nullif(trim(reason), ''))));
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_gig(gig UUID, new_status TEXT, reason TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD;
BEGIN
  PERFORM public.admin_guard();
  SELECT * INTO was FROM public.gigs WHERE id = gig;
  IF NOT FOUND THEN RAISE EXCEPTION 'That gig no longer exists.'; END IF;
  IF new_status NOT IN ('published', 'closed', 'rejected') THEN RAISE EXCEPTION 'Unknown status.'; END IF;
  IF new_status = 'rejected' AND coalesce(trim(reason), '') = '' THEN RAISE EXCEPTION 'Say why you are taking it down.'; END IF;
  UPDATE public.gigs SET status = new_status, rejection_reason = CASE WHEN new_status = 'rejected' THEN trim(reason) END WHERE id = gig;
  PERFORM public.admin_log('gig_' || new_status, 'gig', gig, was.title, jsonb_strip_nulls(jsonb_build_object('from', was.status, 'reason', nullif(trim(reason), ''))));
END $$;

CREATE OR REPLACE FUNCTION public.admin_edit_gig(gig UUID, changes JSONB) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD; starts TIMESTAMPTZ; ends TIMESTAMPTZ;
BEGIN
  PERFORM public.admin_guard();
  SELECT * INTO was FROM public.gigs WHERE id = gig;
  IF NOT FOUND THEN RAISE EXCEPTION 'That gig no longer exists.'; END IF;
  IF changes ? 'title' AND coalesce(trim(changes->>'title'), '') = '' THEN RAISE EXCEPTION 'A gig needs a title.'; END IF;
  starts := CASE WHEN changes ? 'date_start' THEN (changes->>'date_start')::TIMESTAMPTZ ELSE was.date_start END;
  ends := CASE WHEN changes ? 'date_end' THEN (changes->>'date_end')::TIMESTAMPTZ ELSE was.date_end END;
  IF ends <= starts THEN RAISE EXCEPTION 'The gig has to end after it starts.'; END IF;
  UPDATE public.gigs SET
    title = coalesce(trim(changes->>'title'), title),
    description = coalesce(changes->>'description', description),
    location = CASE WHEN changes ? 'location' THEN nullif(trim(changes->>'location'), '') ELSE location END,
    category = CASE WHEN changes ? 'category' THEN nullif(changes->>'category', '') ELSE category END,
    date_start = starts, date_end = ends,
    volunteers_needed = CASE WHEN changes ? 'volunteers_needed' THEN (changes->>'volunteers_needed')::INTEGER ELSE volunteers_needed END
  WHERE id = gig;
  PERFORM public.admin_log('gig_edited', 'gig', gig, coalesce(changes->>'title', was.title), jsonb_build_object('changed', (SELECT jsonb_agg(k) FROM jsonb_object_keys(changes) k)));
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_gig(gig UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD; n INTEGER;
BEGIN
  PERFORM public.admin_guard();
  SELECT * INTO was FROM public.gigs WHERE id = gig;
  IF NOT FOUND THEN RAISE EXCEPTION 'That gig no longer exists.'; END IF;
  IF EXISTS (SELECT 1 FROM public.certificates WHERE gig_id = gig) THEN
    RAISE EXCEPTION 'Volunteers hold certificates from this gig. Take it down instead, so their proof still works.';
  END IF;
  SELECT count(*) INTO n FROM public.applications WHERE gig_id = gig;
  DELETE FROM public.ratings WHERE application_id IN (SELECT id FROM public.applications WHERE gig_id = gig);
  DELETE FROM public.attendance WHERE application_id IN (SELECT id FROM public.applications WHERE gig_id = gig);
  DELETE FROM public.submissions WHERE gig_id = gig;
  DELETE FROM public.applications WHERE gig_id = gig;
  DELETE FROM public.admin_notes WHERE subject_id = gig;
  DELETE FROM public.gigs WHERE id = gig;
  PERFORM public.admin_log('gig_deleted', 'gig', gig, was.title, jsonb_build_object('applications', n));
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_application(application UUID, new_status TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD;
BEGIN
  PERFORM public.admin_guard();
  SELECT a.status, g.title, a.gig_id INTO was FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id WHERE a.id = application;
  IF NOT FOUND THEN RAISE EXCEPTION 'That application no longer exists.'; END IF;
  IF new_status NOT IN ('accepted', 'declined', 'pending') THEN RAISE EXCEPTION 'Unknown status.'; END IF;
  UPDATE public.applications SET status = new_status::public.application_status WHERE id = application;
  PERFORM public.admin_log('application_' || new_status, 'gig', was.gig_id, was.title, jsonb_build_object('from', was.status, 'application', application));
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_certificate(certificate UUID, revoke BOOLEAN, reason TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD;
BEGIN
  PERFORM public.admin_guard();
  IF revoke AND coalesce(trim(reason), '') = '' THEN RAISE EXCEPTION 'Say why you are cancelling it.'; END IF;
  UPDATE public.certificates SET revoked_at = CASE WHEN revoke THEN now() END WHERE id = certificate RETURNING * INTO was;
  IF NOT FOUND THEN RAISE EXCEPTION 'That certificate no longer exists.'; END IF;
  PERFORM public.admin_log(CASE WHEN revoke THEN 'certificate_cancelled' ELSE 'certificate_restored' END, 'person', was.volunteer_id, was.verification_code, jsonb_strip_nulls(jsonb_build_object('reason', nullif(trim(reason), ''))));
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_post(post UUID, comment BOOLEAN DEFAULT FALSE) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE author UUID;
BEGIN
  PERFORM public.admin_guard();
  IF comment THEN DELETE FROM public.community_comments WHERE id = post RETURNING author_id INTO author;
  ELSE DELETE FROM public.community_posts WHERE id = post RETURNING author_id INTO author; END IF;
  IF author IS NOT NULL THEN PERFORM public.admin_log(CASE WHEN comment THEN 'comment_deleted' ELSE 'post_deleted' END, 'person', author, (SELECT email FROM public.users WHERE id = author)); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_close_report(report UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD;
BEGIN
  PERFORM public.admin_guard();
  DELETE FROM public.message_reports r USING public.messages m WHERE r.id = report AND m.id = r.message_id RETURNING r.reason, m.sender_id INTO was;
  IF FOUND THEN PERFORM public.admin_log('report_closed', 'person', was.sender_id, (SELECT email FROM public.users WHERE id = was.sender_id), jsonb_build_object('reason', was.reason)); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_message(message UUID, new_status TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  UPDATE public.contact_messages SET status = new_status, handled_at = CASE WHEN new_status = 'done' THEN now() END WHERE id = admin_set_message.message;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_admin(person UUID, make_admin BOOLEAN) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD;
BEGIN
  PERFORM public.admin_guard();
  IF person = auth.uid() THEN RAISE EXCEPTION 'You can''t change your own admin access. Ask another admin.'; END IF;
  SELECT * INTO was FROM public.users WHERE id = person;
  IF NOT FOUND THEN RAISE EXCEPTION 'That person no longer exists.'; END IF;
  IF was.suspended_at IS NOT NULL AND make_admin THEN RAISE EXCEPTION 'Lift the suspension first.'; END IF;
  UPDATE public.users SET role = CASE WHEN make_admin THEN 'admin' WHEN EXISTS (SELECT 1 FROM public.organizations WHERE user_id = person) THEN 'organization' ELSE 'volunteer' END::public.user_role WHERE id = person;
  -- The app reads this copy to decide which home screen to open. The real check is always public.users.
  UPDATE auth.users SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::JSONB) || jsonb_build_object('role', (SELECT role FROM public.users WHERE id = person)) WHERE id = person;
  PERFORM public.admin_log(CASE WHEN make_admin THEN 'admin_added' ELSE 'admin_removed' END, 'person', person, was.email);
END $$;

-- A suspended person is signed out and can't sign in. If they run an organisation, its open gigs come down.
CREATE OR REPLACE FUNCTION public.admin_suspend(person UUID, suspend BOOLEAN, reason TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD; gone TEXT := 'The organisation''s account is suspended.'; n INTEGER := 0;
BEGIN
  PERFORM public.admin_guard();
  SELECT * INTO was FROM public.users WHERE id = person;
  IF NOT FOUND THEN RAISE EXCEPTION 'That person no longer exists.'; END IF;
  IF was.role = 'admin' THEN RAISE EXCEPTION 'Remove their admin access first.'; END IF;
  IF suspend AND coalesce(trim(reason), '') = '' THEN RAISE EXCEPTION 'Say why you are suspending them.'; END IF;
  UPDATE public.users SET suspended_at = CASE WHEN suspend THEN now() END, suspended_reason = CASE WHEN suspend THEN trim(reason) END WHERE id = person;
  UPDATE auth.users SET banned_until = CASE WHEN suspend THEN now() + INTERVAL '100 years' END WHERE id = person;
  IF suspend THEN
    DELETE FROM auth.sessions WHERE user_id = person;
    UPDATE public.gigs g SET status = 'rejected', rejection_reason = gone FROM public.organizations o
      WHERE o.id = g.organization_id AND o.user_id = person AND public.gig_state(g.status, g.date_start, g.date_end) = 'open';
  ELSE
    UPDATE public.gigs g SET status = 'published', rejection_reason = NULL FROM public.organizations o
      WHERE o.id = g.organization_id AND o.user_id = person AND o.verification_status = 'verified' AND g.status = 'rejected' AND g.rejection_reason = gone;
  END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM public.admin_log(CASE WHEN suspend THEN 'person_suspended' ELSE 'person_restored' END, 'person', person, was.email, jsonb_strip_nulls(jsonb_build_object('reason', nullif(trim(reason), ''), 'gigs', nullif(n, 0))));
END $$;

-- Deletes the account and everything that belongs to it. The admin has to type the person's email.
CREATE OR REPLACE FUNCTION public.admin_delete_person(person UUID, typed_email TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE was RECORD; org UUID; apps UUID[];
BEGIN
  PERFORM public.admin_guard();
  IF person = auth.uid() THEN RAISE EXCEPTION 'You can''t delete your own account here.'; END IF;
  SELECT * INTO was FROM public.users WHERE id = person;
  IF NOT FOUND THEN RAISE EXCEPTION 'That person no longer exists.'; END IF;
  IF was.role = 'admin' THEN RAISE EXCEPTION 'Remove their admin access first.'; END IF;
  IF lower(trim(typed_email)) IS DISTINCT FROM lower(was.email) THEN RAISE EXCEPTION 'The email you typed doesn''t match.'; END IF;
  SELECT id INTO org FROM public.organizations WHERE user_id = person;
  IF EXISTS (SELECT 1 FROM public.certificates c JOIN public.gigs g ON g.id = c.gig_id WHERE g.organization_id = org AND c.volunteer_id <> person) THEN
    RAISE EXCEPTION 'Volunteers hold certificates from this organisation. Suspend it instead, so their proof still works.';
  END IF;

  SELECT coalesce(array_agg(a.id), '{}') INTO apps FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id WHERE a.volunteer_id = person OR g.organization_id = org;
  DELETE FROM public.payments WHERE membership_id IN (SELECT id FROM public.memberships WHERE organization_id = org);
  DELETE FROM public.memberships WHERE organization_id = org;
  DELETE FROM public.message_reports r WHERE r.reporter_id = person OR r.message_id IN (SELECT m.id FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE person IN (c.user1_id, c.user2_id, m.sender_id));
  DELETE FROM public.conversations WHERE person IN (user1_id, user2_id);
  DELETE FROM public.messages WHERE sender_id = person;
  DELETE FROM public.user_blocks WHERE person IN (blocker_id, blocked_id);
  DELETE FROM public.community_likes WHERE user_id = person;
  DELETE FROM public.community_comments WHERE author_id = person;
  DELETE FROM public.community_posts WHERE author_id = person;
  DELETE FROM public.redemption_requests WHERE user_id = person;
  DELETE FROM public.impact_rings WHERE user_id = person;
  DELETE FROM public.point_transactions WHERE user_id = person;
  DELETE FROM public.ratings WHERE volunteer_id = person OR organization_id = org OR application_id = ANY (apps);
  DELETE FROM public.certificates WHERE volunteer_id = person;
  DELETE FROM public.attendance WHERE application_id = ANY (apps);
  UPDATE public.attendance SET confirmed_by = auth.uid() WHERE confirmed_by = person;
  DELETE FROM public.submissions WHERE volunteer_id = person OR application_id = ANY (apps);
  DELETE FROM public.applications WHERE id = ANY (apps);
  DELETE FROM public.notifications WHERE user_id = person;
  DELETE FROM public.admin_notes WHERE subject_id IN (person, org) OR subject_id IN (SELECT id FROM public.gigs WHERE organization_id = org);
  DELETE FROM public.contact_messages WHERE lower(email) = lower(was.email);
  DELETE FROM public.gigs WHERE organization_id = org;
  UPDATE public.audit_log SET label = 'Deleted account' WHERE target_id = person;
  DELETE FROM auth.users WHERE id = person;
  -- The log keeps that it happened, without keeping who they were
  PERFORM public.admin_log('person_deleted', 'person', person, 'Deleted account', jsonb_build_object('kind', CASE WHEN org IS NULL THEN 'volunteer' ELSE 'organisation' END, 'joined', was.created_at::DATE));
END $$;

CREATE OR REPLACE FUNCTION public.admin_exported(what TEXT, how_many INTEGER) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  PERFORM public.admin_log('list_downloaded', 'list', NULL, left(what, 60), jsonb_build_object('rows', how_many));
END $$;

-- 8. Rules written earlier, now letting admins through ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_application() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF; -- the dashboard and server functions
  IF TG_OP = 'INSERT' THEN
    IF NEW.status::TEXT <> 'accepted' OR NOT EXISTS (
      SELECT 1 FROM public.invitations i JOIN public.gigs g ON g.id = i.gig_id AND g.organization_id = i.org_id
      WHERE i.gig_id = NEW.gig_id AND i.volunteer_id = NEW.volunteer_id AND i.status IN ('pending', 'accepted')
    ) THEN NEW.status := 'pending'; END IF;
    RETURN NEW;
  END IF;
  NEW.gig_id := OLD.gig_id;
  NEW.volunteer_id := OLD.volunteer_id;
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status::TEXT IS DISTINCT FROM 'withdrawn' AND NOT public.is_admin() AND NOT EXISTS (
    SELECT 1 FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id WHERE g.id = OLD.gig_id AND o.user_id = auth.uid()
  ) THEN RAISE EXCEPTION 'Only the organisation can decide on this application.'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.protect_verification() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verification_status := 'pending';
      NEW.verified_at := NULL;
    ELSE
      NEW.verification_status := OLD.verification_status;
      NEW.verified_at := OLD.verified_at;
      NEW.rejection_reason := OLD.rejection_reason;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Putting a gig back up must not email every volunteer a second time
CREATE OR REPLACE FUNCTION public.webhook_email_new_gig() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status NOT IN ('published', 'rejected')) THEN
    PERFORM public.send_email('new-gig', jsonb_build_object('type', TG_OP, 'record', to_jsonb(NEW), 'old_record', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END));
  END IF;
  RETURN NEW;
END $$;

-- An organisation can't bring back a certificate that Ralvo cancelled
CREATE OR REPLACE FUNCTION public.keep_cancelled() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN NEW.revoked_at := OLD.revoked_at; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.keep_cancelled() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS keep_cancelled ON public.certificates;
CREATE TRIGGER keep_cancelled BEFORE UPDATE ON public.certificates FOR EACH ROW EXECUTE FUNCTION public.keep_cancelled();

-- 9. Nobody but a signed-in admin reaches any of this -------------------------------------------------------------
DO $$ DECLARE f RECORD; BEGIN
  FOR f IN SELECT p.oid::REGPROCEDURE AS sig, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::REGNAMESPACE AND (p.proname LIKE 'admin\_%' OR p.proname = 'gig_state') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    IF f.proname NOT IN ('admin_log', 'admin_guard', 'admin_about', 'gig_state') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig); END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
