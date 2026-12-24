-- Emails that check up on people: unfinished sign-ups and profiles, organisations stuck before their first gig, people who
-- went quiet, and news. Every one can be switched on and off in HQ. All start off, except "finish your profile", which already runs.
-- Nobody gets more than one every 3 days, each one stops when the thing is done, and every one has a way out. Safe to run again.

-- 1. What we keep ------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.nudges (
  kind TEXT PRIMARY KEY, who TEXT NOT NULL CHECK (who IN ('volunteer', 'organisation')), label TEXT NOT NULL, about TEXT NOT NULL, done_label TEXT,
  first_after INTERVAL NOT NULL, again_after INTERVAL NOT NULL, times INTEGER NOT NULL, position INTEGER NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE, from_when TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.nudges (kind, who, label, about, done_label, first_after, again_after, times, position) VALUES
  ('applicants', 'organisation', 'People are waiting for an answer', 'Someone applied and heard nothing for 2 days. Again after 3 days, 3 times at most.', 'answered', '2 days', '3 days', 3, 1),
  ('draft', 'organisation', 'Your gig is still a draft', 'A gig was started 2 days ago and never posted. Once more after 5 days.', 'posted it', '2 days', '5 days', 2, 2),
  ('verify', 'organisation', 'Send us your CAC number', 'Signed up a day ago without a CAC number, so we can''t verify them. Once more after 4 days.', 'sent it', '1 day', '4 days', 2, 3),
  ('post_gig', 'organisation', 'Post your first gig', 'Verified 2 days ago and never posted. Once more after a week.', 'posted one', '2 days', '7 days', 2, 4),
  ('need_hands', 'organisation', 'Need people again?', 'Their last gig ended 3 weeks ago and nothing is open. Once more after 6 weeks.', 'posted again', '21 days', '45 days', 2, 5),
  ('confirm', 'volunteer', 'Confirm your email', 'Signed up a day ago and never typed the code. Once more after 3 days. Goes to organisations too.', 'confirmed', '1 day', '3 days', 2, 6),
  ('profile', 'volunteer', 'Finish your profile', 'Joined a day ago with no interests or no bio. Once more after 3 days, in different words.', 'finished it', '1 day', '3 days', 2, 7),
  ('share_proof', 'volunteer', 'Show people your certificate', 'Two days after they get a certificate.', NULL, '2 days', '30 days', 1, 8),
  ('first_gig', 'volunteer', 'Pick your first gig', 'Profile is done, 3 days in, never applied. Only goes out when gigs are open. Once more after 2 weeks.', 'applied', '3 days', '14 days', 2, 9),
  ('check_in', 'volunteer', 'How is it going?', 'A short note 10 days in to anyone who hasn''t joined a gig, with four answers to tap.', 'answered', '10 days', '90 days', 1, 10),
  ('come_back', 'volunteer', 'See what you missed', 'Not seen for 30 days, and new gigs opened since. Once a month, 3 times at most.', 'came back', '30 days', '30 days', 3, 11)
ON CONFLICT (kind) DO UPDATE SET who = excluded.who, label = excluded.label, about = excluded.about, done_label = excluded.done_label, first_after = excluded.first_after, again_after = excluded.again_after, times = excluded.times, position = excluded.position;
-- This one already goes to people who joined in the last 2 weeks. It carries on the same way.
UPDATE public.nudges SET enabled = TRUE, from_when = now() - INTERVAL '14 days' WHERE kind = 'profile' AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'email_people');

-- What each person wants from us. The token lets them change it from an email without signing in.
CREATE TABLE IF NOT EXISTS public.email_people (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  tips BOOLEAN NOT NULL DEFAULT TRUE, gigs BOOLEAN NOT NULL DEFAULT TRUE,
  news BOOLEAN NOT NULL DEFAULT FALSE, news_at TIMESTAMPTZ,
  quiet_until TIMESTAMPTZ, answer TEXT CHECK (answer IN ('ready', 'near', 'unsure', 'later')), answered_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS public.news_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), subject TEXT NOT NULL, headline TEXT NOT NULL, words TEXT NOT NULL, button_label TEXT, button_url TEXT,
  audience TEXT NOT NULL CHECK (audience IN ('volunteers', 'organisations', 'everyone')), sent_by UUID, sent_to INTEGER NOT NULL, sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.nudges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nudges, public.email_people, public.news_posts FROM anon, authenticated;
GRANT SELECT ON public.nudges, public.news_posts TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.email_people TO service_role;

-- 2. Who each email is for -----------------------------------------------------------------------------------------
-- People who can get check-ins: not suspended, not admins, not opted out
CREATE OR REPLACE VIEW public.email_who WITH (security_invoker = on) AS
  SELECT u.id, a.email, a.created_at, a.email_confirmed_at IS NOT NULL AS confirmed, v.user_id IS NOT NULL AND o.id IS NULL AS volunteer, o.id AS org_id,
    coalesce(o.name, v.full_name, a.raw_user_meta_data->>'full_name') AS name,
    greatest(a.last_sign_in_at, a.created_at, (SELECT max(d.day)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' FROM public.active_days d WHERE d.user_id = u.id)) AS last_seen,
    coalesce(p.tips, TRUE) AND coalesce(p.quiet_until, now()) <= now() AS tips, coalesce(p.news, FALSE) OR (p.news_at IS NULL AND a.raw_user_meta_data->>'news' = 'true') AS news, p.answered_at
  FROM public.users u JOIN auth.users a ON a.id = u.id LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id LEFT JOIN public.organizations o ON o.user_id = u.id LEFT JOIN public.email_people p ON p.user_id = u.id
  WHERE u.suspended_at IS NULL AND u.role::TEXT IS DISTINCT FROM 'admin' AND a.email IS NOT NULL;
REVOKE ALL ON public.email_who FROM PUBLIC, anon, authenticated;

-- Everyone the reason fits right now, and since when. They leave this list the moment they do the thing.
CREATE OR REPLACE VIEW public.nudge_targets WITH (security_invoker = on) AS
  SELECT 'confirm' AS kind, w.id AS user_id, w.created_at AS since FROM public.email_who w WHERE NOT w.confirmed
  UNION ALL SELECT 'profile', w.id, w.created_at FROM public.email_who w JOIN public.volunteer_profiles v ON v.user_id = w.id WHERE w.volunteer AND w.confirmed AND (coalesce(cardinality(v.interests), 0) = 0 OR coalesce(trim(v.bio), '') = '')
  UNION ALL SELECT 'first_gig', w.id, w.created_at FROM public.email_who w JOIN public.volunteer_profiles v ON v.user_id = w.id WHERE w.volunteer AND w.confirmed AND coalesce(cardinality(v.interests), 0) > 0 AND coalesce(trim(v.bio), '') <> ''
    AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.volunteer_id = w.id)
  UNION ALL SELECT 'check_in', w.id, w.created_at FROM public.email_who w WHERE w.volunteer AND w.confirmed AND w.answered_at IS NULL AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.volunteer_id = w.id AND a.status = 'accepted')
  UNION ALL SELECT 'share_proof', w.id, max(c.issued_at) FROM public.email_who w JOIN public.certificates c ON c.volunteer_id = w.id AND c.revoked_at IS NULL WHERE w.confirmed GROUP BY w.id
  UNION ALL SELECT 'come_back', w.id, w.last_seen FROM public.email_who w WHERE w.volunteer AND w.confirmed AND w.last_seen < now() - INTERVAL '30 days'
  UNION ALL SELECT 'verify', w.id, w.created_at FROM public.email_who w JOIN public.organizations o ON o.id = w.org_id WHERE w.confirmed AND o.verification_status = 'pending' AND coalesce(trim(o.cac_number), '') = ''
  UNION ALL SELECT 'post_gig', w.id, coalesce(o.verified_at, w.created_at) FROM public.email_who w JOIN public.organizations o ON o.id = w.org_id WHERE o.verification_status = 'verified' AND NOT EXISTS (SELECT 1 FROM public.gigs g WHERE g.organization_id = o.id)
  UNION ALL SELECT 'draft', w.id, max(g.created_at) FROM public.email_who w JOIN public.organizations o ON o.id = w.org_id AND o.verification_status = 'verified' JOIN public.gigs g ON g.organization_id = o.id AND g.status = 'draft' GROUP BY w.id
  UNION ALL SELECT 'applicants', w.id, min(a.applied_at) FROM public.email_who w JOIN public.gigs g ON g.organization_id = w.org_id AND g.status IN ('published', 'closed') AND g.cancelled_at IS NULL AND coalesce(g.date_end, g.date_start, now()) >= now()
    JOIN public.applications a ON a.gig_id = g.id AND a.status = 'pending' GROUP BY w.id
  UNION ALL SELECT 'need_hands', w.id, max(coalesce(g.date_end, g.date_start)) FROM public.email_who w JOIN public.organizations o ON o.id = w.org_id AND o.verification_status = 'verified' JOIN public.gigs g ON g.organization_id = o.id
    GROUP BY w.id HAVING bool_and(g.status <> 'draft' AND (g.status <> 'published' OR coalesce(g.date_end, g.date_start) < now())) AND max(coalesce(g.date_end, g.date_start)) IS NOT NULL;
REVOKE ALL ON public.nudge_targets FROM PUBLIC, anon, authenticated;

-- Open gigs for one person: ones near them or in what they care about first
CREATE OR REPLACE FUNCTION public.gigs_for(person UUID, opened_after TIMESTAMPTZ DEFAULT '-infinity') RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'orgName', x.org, 'location', x.location, 'dateStart', x.date_start) ORDER BY x.fits DESC, x.date_start), '[]') FROM (
    SELECT g.id, g.title, o.name AS org, g.location, g.date_start,
      (CASE WHEN g.category = ANY (coalesce(v.interests, '{}')) THEN 1 ELSE 0 END) + (CASE WHEN length(split_part(coalesce(v.location, ''), ',', 1)) > 2 AND g.location ILIKE '%' || split_part(v.location, ',', 1) || '%' THEN 1 ELSE 0 END) AS fits
    FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id LEFT JOIN public.volunteer_profiles v ON v.user_id = person
    WHERE g.status = 'published' AND g.date_start > now() AND g.created_at > opened_after AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.gig_id = g.id AND a.volunteer_id = person)
      AND (g.volunteers_needed IS NULL OR g.volunteers_needed > (SELECT count(*) FROM public.applications a WHERE a.gig_id = g.id AND a.status = 'accepted'))
    ORDER BY fits DESC, g.date_start LIMIT 3) x;
$$;

-- Who should hear from us today. With one kind named, it answers "what if I switched this on" for HQ.
CREATE OR REPLACE FUNCTION public.nudges_due(only_kind TEXT DEFAULT NULL, everyone BOOLEAN DEFAULT FALSE) RETURNS TABLE (user_id UUID, email TEXT, name TEXT, kind TEXT, step INTEGER, since TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT ON (t.user_id) t.user_id, w.email::TEXT, w.name, t.kind, (l.sent + 1)::INTEGER, t.since
  FROM public.nudge_targets t JOIN public.nudges n ON n.kind = t.kind JOIN public.email_who w ON w.id = t.user_id
  CROSS JOIN LATERAL (SELECT count(*) AS sent, max(e.sent_at) AS last FROM public.email_log e WHERE e.user_id = t.user_id AND e.kind IN (t.kind, CASE WHEN t.kind = 'profile' THEN 'finish_profile' END) AND e.sent_at >= t.since) l
  WHERE w.tips AND (n.kind = only_kind OR (only_kind IS NULL AND n.enabled)) AND (everyone OR t.since >= n.from_when)
    AND t.since < now() - n.first_after AND l.sent < n.times AND (l.last IS NULL OR l.last < now() - n.again_after + INTERVAL '1 hour')
    AND NOT EXISTS (SELECT 1 FROM public.email_log e WHERE e.user_id = t.user_id AND (e.kind = 'finish_profile' OR e.kind IN (SELECT k.kind FROM public.nudges k)) AND e.sent_at > now() - INTERVAL '3 days' + INTERVAL '1 hour')
    AND (t.kind <> 'first_gig' OR public.gigs_for(t.user_id) <> '[]') AND (t.kind <> 'come_back' OR public.gigs_for(t.user_id, t.since) <> '[]')
  ORDER BY t.user_id, n.position;
$$;

CREATE OR REPLACE FUNCTION public.email_token(person UUID) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t UUID;
BEGIN
  INSERT INTO public.email_people (user_id, news, news_at) SELECT person, coalesce(a.raw_user_meta_data->>'news' = 'true', FALSE), CASE WHEN a.raw_user_meta_data->>'news' = 'true' THEN a.created_at END FROM auth.users a WHERE a.id = person ON CONFLICT DO NOTHING;
  SELECT p.token INTO t FROM public.email_people p WHERE p.user_id = person;
  RETURN t;
END $$;

-- The facts each email needs
CREATE OR REPLACE FUNCTION public.nudge_facts(person UUID, about TEXT, since TIMESTAMPTZ) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE about
    WHEN 'profile' THEN (SELECT jsonb_build_object('interests', coalesce(cardinality(v.interests), 0) > 0, 'bio', coalesce(trim(v.bio), '') <> '', 'photo', coalesce(v.avatar_url, '') <> '') FROM public.volunteer_profiles v WHERE v.user_id = person)
    WHEN 'first_gig' THEN jsonb_build_object('gigs', public.gigs_for(person))
    WHEN 'come_back' THEN jsonb_build_object('gigs', public.gigs_for(person, since))
    WHEN 'share_proof' THEN (SELECT jsonb_build_object('certificateId', c.id, 'code', c.verification_code, 'gigTitle', g.title, 'orgName', o.name) FROM public.certificates c JOIN public.gigs g ON g.id = c.gig_id JOIN public.organizations o ON o.id = g.organization_id WHERE c.volunteer_id = person AND c.revoked_at IS NULL ORDER BY c.issued_at DESC LIMIT 1)
    WHEN 'draft' THEN (SELECT jsonb_build_object('gigId', g.id, 'gigTitle', g.title) FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id WHERE o.user_id = person AND g.status = 'draft' ORDER BY g.created_at DESC LIMIT 1)
    WHEN 'post_gig' THEN (SELECT jsonb_build_object('focus', o.focus_area) FROM public.organizations o WHERE o.user_id = person)
    WHEN 'need_hands' THEN (SELECT jsonb_build_object('gigTitle', g.title) FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id WHERE o.user_id = person ORDER BY coalesce(g.date_end, g.date_start) DESC NULLS LAST LIMIT 1)
    WHEN 'applicants' THEN (SELECT jsonb_build_object('count', count(*), 'gigId', (array_agg(x.gig_id ORDER BY x.applied_at))[1], 'gigTitle', (array_agg(x.title ORDER BY x.applied_at))[1], 'people', (jsonb_agg(jsonb_build_object('name', x.full_name, 'days', x.days) ORDER BY x.applied_at)))
      FROM (SELECT a.gig_id, a.applied_at, g.title, coalesce(v.full_name, 'A volunteer') AS full_name, floor(extract(EPOCH FROM now() - a.applied_at) / 86400)::INTEGER AS days FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id JOIN public.organizations o ON o.id = g.organization_id LEFT JOIN public.volunteer_profiles v ON v.user_id = a.volunteer_id
        WHERE o.user_id = person AND a.status = 'pending' AND g.status IN ('published', 'closed') AND g.cancelled_at IS NULL AND coalesce(g.date_end, g.date_start, now()) >= now()) x)
    ELSE '{}' END;
$$;

-- Runs every morning. Written down before it is sent, so a problem can never mean the same email every day.
CREATE OR REPLACE FUNCTION public.run_nudges(most INTEGER DEFAULT 100) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE one RECORD; done JSONB := '{}';
BEGIN
  FOR one IN SELECT d.* FROM public.nudges_due() d JOIN public.nudges n ON n.kind = d.kind ORDER BY n.position, d.since DESC LIMIT most LOOP
    INSERT INTO public.email_log (user_id, kind) VALUES (one.user_id, one.kind);
    PERFORM public.send_email('nudge', jsonb_build_object('kind', one.kind, 'step', one.step, 'to', one.email, 'name', one.name, 'token', public.email_token(one.user_id)) || coalesce(public.nudge_facts(one.user_id, one.kind, one.since), '{}'));
    done := jsonb_set(done, ARRAY[one.kind], to_jsonb(coalesce((done->>one.kind)::INTEGER, 0) + 1));
  END LOOP;
  RETURN done;
END $$;

-- 3. What people can change, from an email or signed in --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.email_choices(link UUID DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE person UUID;
BEGIN
  IF link IS NOT NULL THEN SELECT p.user_id INTO person FROM public.email_people p WHERE p.token = link;
  ELSIF auth.uid() IS NOT NULL THEN person := auth.uid(); PERFORM public.email_token(person); END IF;
  RETURN (SELECT jsonb_build_object('tips', p.tips, 'gigs', p.gigs, 'news', p.news, 'organisation', EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = person)) FROM public.email_people p WHERE p.user_id = person);
END $$;

CREATE OR REPLACE FUNCTION public.save_email_choices(link UUID, want_tips BOOLEAN, want_gigs BOOLEAN, want_news BOOLEAN) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF link IS NULL AND auth.uid() IS NOT NULL THEN link := public.email_token(auth.uid()); END IF;
  UPDATE public.email_people SET tips = want_tips, gigs = want_gigs, news = want_news, news_at = now(), quiet_until = NULL WHERE token = link;
  IF NOT FOUND THEN RAISE EXCEPTION 'This link doesn''t work any more. Sign in and open Settings.'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.answer_check_in(link UUID, said TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF said NOT IN ('ready', 'near', 'unsure', 'later') THEN RAISE EXCEPTION 'We don''t know that answer.'; END IF;
  UPDATE public.email_people SET answer = said, answered_at = now(), quiet_until = CASE WHEN said = 'later' THEN now() + INTERVAL '60 days' ELSE quiet_until END WHERE token = link;
  IF NOT FOUND THEN RAISE EXCEPTION 'This link doesn''t work any more.'; END IF;
END $$;

-- The "unsubscribe" button that Gmail shows next to our name
CREATE OR REPLACE FUNCTION public.stop_emails(link UUID, what TEXT) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.email_people SET tips = tips AND what <> 'tips', gigs = gigs AND what <> 'gigs', news = news AND what <> 'news', news_at = CASE WHEN what = 'news' THEN now() ELSE news_at END WHERE token = link;
$$;
-- For the gig emails, which are built in the emails function: who still wants them, with their link
CREATE OR REPLACE FUNCTION public.gig_email_people() RETURNS TABLE (id UUID, email TEXT, full_name TEXT, token UUID)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.email_token(w.id) FROM public.email_who w WHERE w.volunteer AND w.confirmed AND NOT EXISTS (SELECT 1 FROM public.email_people p WHERE p.user_id = w.id);
  RETURN QUERY SELECT w.id, w.email::TEXT, w.name, p.token FROM public.email_who w JOIN public.email_people p ON p.user_id = w.id WHERE w.volunteer AND w.confirmed AND p.gigs ORDER BY w.id;
END $$;

-- 4. HQ ----------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_emails() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN jsonb_build_object(
    'nudges', (SELECT jsonb_agg(to_jsonb(x) ORDER BY x.position) FROM (
      SELECT n.kind, n.who, n.label, n.about, n.done_label, n.enabled, n.position,
        (SELECT count(*) FROM public.nudges_due(n.kind, TRUE)) AS waiting, (SELECT count(*) FROM public.nudges_due(n.kind, FALSE)) AS due,
        (SELECT count(*) FROM public.email_log e WHERE e.kind IN (n.kind, CASE WHEN n.kind = 'profile' THEN 'finish_profile' END) AND e.sent_at > now() - INTERVAL '30 days') AS sent,
        s.people, s.did FROM public.nudges n CROSS JOIN LATERAL (
          SELECT count(*) AS people, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM public.nudge_targets t WHERE t.kind = n.kind AND t.user_id = r.user_id)) AS did
          FROM (SELECT DISTINCT e.user_id FROM public.email_log e WHERE e.kind IN (n.kind, CASE WHEN n.kind = 'profile' THEN 'finish_profile' END)) r) s) x),
    'answers', (SELECT coalesce(jsonb_object_agg(a.answer, a.n), '{}') FROM (SELECT p.answer, count(*) AS n FROM public.email_people p WHERE p.answer IS NOT NULL GROUP BY 1) a),
    'stopped', (SELECT count(*) FROM public.email_people p WHERE NOT p.tips),
    'audience', (SELECT jsonb_build_object('volunteers', count(*) FILTER (WHERE w.volunteer), 'organisations', count(*) FILTER (WHERE w.org_id IS NOT NULL), 'everyone', count(*)) FROM public.email_who w WHERE w.news AND w.confirmed),
    'posts', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'subject', p.subject, 'audience', p.audience, 'sent_to', p.sent_to, 'sent_at', p.sent_at) ORDER BY p.sent_at DESC), '[]') FROM public.news_posts p));
END $$;

CREATE OR REPLACE FUNCTION public.admin_switch_nudge(which TEXT, on_now BOOLEAN, include_waiting BOOLEAN DEFAULT FALSE) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE named TEXT;
BEGIN
  PERFORM public.admin_guard();
  UPDATE public.nudges SET enabled = on_now, from_when = CASE WHEN NOT on_now THEN from_when WHEN include_waiting THEN '-infinity' ELSE now() END WHERE kind = which RETURNING label INTO named;
  IF named IS NULL THEN RAISE EXCEPTION 'We couldn''t find that email.'; END IF;
  PERFORM public.admin_log(CASE WHEN on_now THEN 'email_on' ELSE 'email_off' END, 'email', NULL, named, jsonb_build_object('include_waiting', include_waiting));
END $$;

CREATE OR REPLACE FUNCTION public.admin_send_news(title TEXT, top TEXT, body TEXT, label TEXT, url TEXT, send_to TEXT, test BOOLEAN DEFAULT TRUE) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE one RECORD; mail JSONB; n INTEGER := 0;
BEGIN
  PERFORM public.admin_guard();
  IF coalesce(trim(title), '') = '' OR coalesce(trim(top), '') = '' OR coalesce(trim(body), '') = '' THEN RAISE EXCEPTION 'Add a subject, a headline and some words.'; END IF;
  IF (coalesce(trim(label), '') = '') <> (coalesce(trim(url), '') = '') THEN RAISE EXCEPTION 'A button needs both words and a link.'; END IF;
  IF coalesce(trim(url), '') <> '' AND url !~* '^https://[^\s]+$' THEN RAISE EXCEPTION 'The link must start with https://'; END IF;
  IF send_to NOT IN ('volunteers', 'organisations', 'everyone') THEN RAISE EXCEPTION 'Choose who gets it.'; END IF;
  mail := jsonb_build_object('kind', 'news', 'subject', trim(title), 'headline', trim(top), 'words', trim(body), 'buttonLabel', trim(label), 'buttonUrl', trim(url));
  IF test THEN
    PERFORM public.send_email('news', mail || jsonb_build_object('to', u.email, 'name', 'Ralvo admin', 'token', public.email_token(u.id), 'test', TRUE)) FROM public.users u WHERE u.id = auth.uid();
    RETURN 1;
  END IF;
  IF EXISTS (SELECT 1 FROM public.news_posts p WHERE p.subject = trim(title) AND p.sent_at > now() - INTERVAL '1 day') THEN RAISE EXCEPTION 'You already sent this one today.'; END IF;
  SELECT count(*) INTO n FROM public.email_who w WHERE w.news AND w.confirmed AND (send_to = 'everyone' OR (send_to = 'volunteers' AND w.volunteer) OR (send_to = 'organisations' AND w.org_id IS NOT NULL));
  IF n = 0 THEN RAISE EXCEPTION 'Nobody in that group has asked for news yet.'; END IF;
  IF n > 250 THEN RAISE EXCEPTION 'That is % people. Our email plan can''t send that many in a day.', n; END IF;
  FOR one IN SELECT w.id, w.email, w.name FROM public.email_who w WHERE w.news AND w.confirmed AND (send_to = 'everyone' OR (send_to = 'volunteers' AND w.volunteer) OR (send_to = 'organisations' AND w.org_id IS NOT NULL)) LOOP
    PERFORM public.send_email('news', mail || jsonb_build_object('to', one.email, 'name', one.name, 'token', public.email_token(one.id)));
  END LOOP;
  INSERT INTO public.news_posts (subject, headline, words, button_label, button_url, audience, sent_by, sent_to) VALUES (trim(title), trim(top), trim(body), nullif(trim(label), ''), nullif(trim(url), ''), send_to, auth.uid(), n);
  PERFORM public.admin_log('news_sent', 'email', NULL, trim(title), jsonb_build_object('audience', send_to, 'people', n));
  RETURN n;
END $$;

-- 5. Who can call what ------------------------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.gigs_for(UUID, TIMESTAMPTZ), public.nudges_due(TEXT, BOOLEAN), public.email_token(UUID), public.nudge_facts(UUID, TEXT, TIMESTAMPTZ), public.run_nudges(INTEGER), public.gig_email_people(), public.stop_emails(UUID, TEXT),
  public.admin_emails(), public.admin_switch_nudge(TEXT, BOOLEAN, BOOLEAN), public.admin_send_news(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN), public.email_choices(UUID), public.save_email_choices(UUID, BOOLEAN, BOOLEAN, BOOLEAN), public.answer_check_in(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gig_email_people(), public.stop_emails(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_emails(), public.admin_switch_nudge(TEXT, BOOLEAN, BOOLEAN), public.admin_send_news(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.email_choices(UUID), public.save_email_choices(UUID, BOOLEAN, BOOLEAN, BOOLEAN), public.answer_check_in(UUID, TEXT) TO anon, authenticated;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobname) FROM cron.job WHERE jobname = 'ralvo_finish_profile';
    PERFORM cron.schedule('ralvo_nudges', '0 9 * * *', 'SELECT public.run_nudges()');
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
