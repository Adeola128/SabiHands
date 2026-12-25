-- Help lives inside Ralvo. A question knows its gig, its page and what broke. Ralvo's answer comes back to the same place.

-- 1. What a question holds ----------------------------------------------------------------------------------------
ALTER TABLE public.contact_messages
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE, -- only set for someone who was signed in when they wrote
  ADD COLUMN IF NOT EXISTS kind TEXT,
  ADD COLUMN IF NOT EXISTS application_id UUID REFERENCES public.applications(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS gig_title TEXT,
  ADD COLUMN IF NOT EXISTS page TEXT,
  ADD COLUMN IF NOT EXISTS problem TEXT,
  ADD COLUMN IF NOT EXISTS device TEXT,
  ADD COLUMN IF NOT EXISTS files TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS urgent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;
UPDATE public.contact_messages SET last_at = created_at WHERE last_at > created_at;
ALTER TABLE public.contact_messages DROP CONSTRAINT IF EXISTS contact_messages_kind_check;
ALTER TABLE public.contact_messages ADD CONSTRAINT contact_messages_kind_check CHECK (kind IS NULL OR kind IN ('question', 'broken', 'unsafe', 'chase', 'when', 'ralvo'));
CREATE INDEX IF NOT EXISTS contact_messages_person ON public.contact_messages (user_id, last_at DESC);

-- The contact page may fill in four things and read nothing
REVOKE ALL ON public.contact_messages FROM PUBLIC, anon, authenticated;
GRANT INSERT (name, email, topic, message) ON public.contact_messages TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.help_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.contact_messages(id) ON DELETE CASCADE,
  from_ralvo BOOLEAN NOT NULL,
  author_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_replies_message ON public.help_replies (message_id, created_at);
ALTER TABLE public.help_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.help_replies FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.help_replies TO service_role;

-- 2. Pictures people add. Private: only they and the Ralvo team can open them -----------------------------------------
INSERT INTO storage.buckets (id, name, public) VALUES ('help_files', 'help_files', FALSE) ON CONFLICT (id) DO UPDATE SET public = FALSE;
DROP POLICY IF EXISTS "Add a picture to your own question" ON storage.objects;
CREATE POLICY "Add a picture to your own question" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'help_files' AND name LIKE auth.uid()::TEXT || '/%');
DROP POLICY IF EXISTS "See the pictures in your own question" ON storage.objects;
CREATE POLICY "See the pictures in your own question" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'help_files' AND (name LIKE auth.uid()::TEXT || '/%' OR public.is_admin()));

-- 3. Putting a question in the inbox. Only the functions below use this -------------------------------------------------
CREATE OR REPLACE FUNCTION public.open_question(person UUID, what TEXT, words TEXT, application UUID DEFAULT NULL, page TEXT DEFAULT NULL, problem TEXT DEFAULT NULL, device TEXT DEFAULT NULL, files TEXT[] DEFAULT '{}') RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE made UUID; admin RECORD;
BEGIN
  INSERT INTO public.contact_messages (name, email, topic, message, user_id, kind, application_id, gig_title, page, problem, device, files, urgent, status)
    SELECT left(coalesce(o.name, v.full_name, 'Ralvo member'), 120), u.email, CASE WHEN o.id IS NULL THEN 'volunteer_support' ELSE 'org_support' END, left(trim(words), 4000), u.id, what, application,
      (SELECT g.title FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id WHERE a.id = application),
      nullif(left(trim(page), 120), ''), nullif(left(trim(problem), 300), ''), nullif(left(trim(device), 120), ''), coalesce(files, '{}'), what = 'unsafe', CASE WHEN what IN ('chase', 'when') THEN 'done' ELSE 'new' END
    FROM public.users u LEFT JOIN public.organizations o ON o.user_id = u.id LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id WHERE u.id = person LIMIT 1
    RETURNING id INTO made;
  -- Someone may be in danger, so the team hears at once. The email says nothing about what happened.
  IF what = 'unsafe' THEN
    FOR admin IN SELECT a.email FROM public.users a WHERE a.role = 'admin' AND a.suspended_at IS NULL LOOP
      PERFORM public.send_email('help', jsonb_build_object('kind', 'urgent', 'to', admin.email, 'id', made));
    END LOOP;
  END IF;
  RETURN made;
END $$;

-- What Ralvo's own clock puts there stays a note for the team, not something the volunteer asked
CREATE OR REPLACE FUNCTION public.to_inbox(person UUID, words TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.contact_messages (name, email, topic, message, kind)
  SELECT left(coalesce(o.name, v.full_name, 'Ralvo member'), 120), u.email, CASE WHEN o.id IS NULL THEN 'volunteer_support' ELSE 'org_support' END, left(words, 4000), 'ralvo'
    FROM public.users u LEFT JOIN public.organizations o ON o.user_id = u.id LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id WHERE u.id = person LIMIT 1;
END $$;

-- 4. What people can do ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ask_for_help(kind TEXT, words TEXT, application UUID DEFAULT NULL, page TEXT DEFAULT NULL, problem TEXT DEFAULT NULL, device TEXT DEFAULT NULL, files TEXT[] DEFAULT '{}') RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me UUID := auth.uid(); p RECORD; made UUID;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  IF ask_for_help.kind IS NULL OR ask_for_help.kind NOT IN ('question', 'broken', 'unsafe') THEN RAISE EXCEPTION 'Choose what it''s about.'; END IF;
  IF coalesce(trim(words), '') = '' THEN RAISE EXCEPTION 'Tell us what happened.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('help' || me::TEXT));
  IF application IS NOT NULL THEN
    SELECT * INTO p FROM public.gig_place(application);
    IF p.id IS NULL OR me NOT IN (p.volunteer, p.owner) THEN RAISE EXCEPTION 'We couldn''t find that gig.'; END IF;
  END IF;
  IF cardinality(coalesce(files, '{}')) > 4 OR EXISTS (SELECT 1 FROM unnest(files) f WHERE f IS NULL OR f NOT LIKE me::TEXT || '/%') THEN RAISE EXCEPTION 'We couldn''t add those pictures.'; END IF;
  -- Pressing the button twice is one question
  SELECT m.id INTO made FROM public.contact_messages m WHERE m.user_id = me AND m.kind = ask_for_help.kind AND m.message = left(trim(words), 4000)
    AND m.application_id IS NOT DISTINCT FROM application AND m.status <> 'done' AND m.created_at > now() - INTERVAL '1 hour' LIMIT 1;
  IF made IS NOT NULL THEN RETURN made; END IF;
  -- Never stops someone who feels unsafe
  IF ask_for_help.kind <> 'unsafe' AND (SELECT count(*) FROM public.contact_messages m WHERE m.user_id = me AND m.kind IN ('question', 'broken') AND m.created_at > now() - INTERVAL '1 day') >= 10 THEN
    RAISE EXCEPTION 'You''ve sent a lot today. Add to a question you already have in Help.';
  END IF;
  made := public.open_question(me, ask_for_help.kind, words, application, page, problem, device, files);
  -- Their work wouldn't send, so the organisation hears they tried
  IF ask_for_help.kind = 'broken' AND page = 'Send your work' AND application IS NOT NULL THEN
    IF me = p.volunteer AND p.status = 'accepted' AND p.cancelled_at IS NULL AND NOT EXISTS (
      SELECT 1 FROM public.notifications n WHERE n.user_id = p.owner AND n.type = 'tried_to_send' AND n.payload->>'application_id' = p.id::TEXT AND n.sent_at > now() - INTERVAL '1 day') THEN
      PERFORM public.tell(p.owner, 'tried_to_send', p.id, p.gig_id, jsonb_build_object('volunteer_id', p.volunteer), FALSE);
    END IF;
  END IF;
  RETURN made;
END $$;

-- "They haven't replied" and "I'm not sure when": Ralvo asks the other side, once a day at most
CREATE OR REPLACE FUNCTION public.ask_them(application UUID, about TEXT) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me UUID := auth.uid(); p RECORD; applied TIMESTAMPTZ; other TEXT; made UUID;
BEGIN
  IF about IS NULL OR about NOT IN ('reply', 'when') THEN RAISE EXCEPTION 'Choose what to ask.'; END IF;
  SELECT a.applied_at INTO applied FROM public.applications a WHERE a.id = application FOR UPDATE;
  SELECT * INTO p FROM public.gig_place(application);
  IF p.id IS NULL OR me IS NULL OR me NOT IN (p.volunteer, p.owner) THEN RAISE EXCEPTION 'We couldn''t find that gig.'; END IF;
  IF p.status NOT IN ('pending', 'accepted') OR p.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'This gig is closed, so there''s nobody to ask. Write to Ralvo instead.'; END IF;
  IF p.status = 'pending' AND me = p.owner THEN RAISE EXCEPTION 'They''re waiting for your answer. Say yes or no first.'; END IF;
  IF p.status = 'pending' AND applied > now() - INTERVAL '2 days' THEN RAISE EXCEPTION 'You applied less than 2 days ago. Give them a little time, then we can ask.'; END IF;
  IF EXISTS (SELECT 1 FROM public.contact_messages m WHERE m.user_id = me AND m.application_id = p.id AND m.kind IN ('chase', 'when') AND m.created_at > now() - INTERVAL '1 day') THEN
    RAISE EXCEPTION 'We asked them less than a day ago. Still nothing tomorrow? Write to Ralvo.';
  END IF;
  other := CASE WHEN me = p.owner THEN p.volunteer_name ELSE p.org_name END;
  made := public.open_question(me, CASE about WHEN 'reply' THEN 'chase' ELSE 'when' END, CASE about WHEN 'reply' THEN 'Asked ' || other || ' to reply' ELSE 'Asked ' || other || ' to confirm the day and the place' END, p.id);
  IF me = p.owner THEN PERFORM public.tell(p.volunteer, 'they_need_reply', p.id, p.gig_id);
  ELSE PERFORM public.tell(p.owner, CASE WHEN about = 'when' THEN 'asked_when' ELSE 'asked_to_reply' END, p.id, p.gig_id, jsonb_strip_nulls(jsonb_build_object('volunteer_id', p.volunteer, 'waiting', CASE WHEN p.status = 'pending' THEN 'yes' END)));
  END IF;
  RETURN made;
END $$;

-- Your own questions, newest first, with every answer
CREATE OR REPLACE FUNCTION public.my_help() RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.last_at DESC), '[]'::JSONB) FROM (
    SELECT m.id, m.kind, m.message, m.gig_title, m.application_id, m.page, m.problem, m.device, m.files, m.created_at, m.last_at, m.status = 'done' AS closed,
      EXISTS (SELECT 1 FROM public.help_replies r WHERE r.message_id = m.id AND r.from_ralvo AND r.created_at > coalesce(m.seen_at, '-infinity')) AS fresh,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'from_ralvo', r.from_ralvo, 'body', r.body, 'created_at', r.created_at) ORDER BY r.created_at), '[]'::JSONB) FROM public.help_replies r WHERE r.message_id = m.id) AS replies
    FROM public.contact_messages m WHERE m.user_id = auth.uid() AND m.kind <> 'ralvo' ORDER BY m.last_at DESC LIMIT 60) x;
$$;

CREATE OR REPLACE FUNCTION public.seen_help(question UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.contact_messages SET seen_at = now() WHERE id = question AND user_id = auth.uid();
  IF FOUND THEN UPDATE public.notifications SET read_at = now() WHERE user_id = auth.uid() AND type = 'help_answer' AND payload->>'help_id' = question::TEXT AND read_at IS NULL; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.add_to_help(question UUID, words TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF coalesce(trim(words), '') = '' THEN RAISE EXCEPTION 'Write your message first.'; END IF;
  PERFORM 1 FROM public.contact_messages m WHERE m.id = question AND m.user_id = auth.uid() AND m.kind IN ('question', 'broken', 'unsafe') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'We couldn''t find that question.'; END IF;
  IF (SELECT count(*) FROM public.help_replies r WHERE r.message_id = question AND NOT r.from_ralvo AND r.created_at > now() - INTERVAL '1 day') >= 20 THEN RAISE EXCEPTION 'You''ve sent a lot today. We have your messages and we''ll answer.'; END IF;
  INSERT INTO public.help_replies (message_id, from_ralvo, author_id, body) VALUES (question, FALSE, auth.uid(), left(trim(words), 4000));
  UPDATE public.contact_messages SET status = 'new', handled_at = NULL, last_at = now() WHERE id = question;
END $$;

CREATE OR REPLACE FUNCTION public.close_help(question UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.contact_messages SET status = 'done', handled_at = now() WHERE id = question AND user_id = auth.uid() AND kind IN ('question', 'broken', 'unsafe');
  IF NOT FOUND THEN RAISE EXCEPTION 'We couldn''t find that question.'; END IF;
END $$;

-- 5. The older ways in now lead to the same place ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ask_ralvo(application UUID, why TEXT) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT public.ask_for_help('question', why, application); $$;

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
  IF why = 'unsafe' THEN PERFORM public.open_question(p.volunteer, 'unsafe', coalesce(nullif(trim(note), ''), 'I left this gig because something felt unsafe.'), p.id); END IF;
END $$;

-- 6. HQ ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_inbox() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.urgent DESC, x.last_at DESC), '[]'::JSONB) FROM (
    -- "account" may only share the email. "user_id" is someone who was signed in when they wrote, so they get the answer in Ralvo.
    SELECT m.*, coalesce(m.user_id, u.id) AS account, a.gig_id, o.name AS org_name, o.id AS org_id,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'from_ralvo', r.from_ralvo, 'body', r.body, 'created_at', r.created_at, 'by', w.email) ORDER BY r.created_at), '[]'::JSONB)
        FROM public.help_replies r LEFT JOIN public.users w ON w.id = r.author_id WHERE r.message_id = m.id) AS replies
    FROM public.contact_messages m LEFT JOIN public.users u ON lower(u.email) = lower(m.email) LEFT JOIN public.applications a ON a.id = m.application_id
      LEFT JOIN public.gigs g ON g.id = a.gig_id LEFT JOIN public.organizations o ON o.id = g.organization_id
    WHERE m.kind IS NULL OR m.kind NOT IN ('chase', 'when') ORDER BY m.last_at DESC LIMIT 2000) x);
END $$;

CREATE OR REPLACE FUNCTION public.admin_answer(question UUID, words TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE m RECORD;
BEGIN
  PERFORM public.admin_guard();
  IF coalesce(trim(words), '') = '' THEN RAISE EXCEPTION 'Write your answer first.'; END IF;
  SELECT * INTO m FROM public.contact_messages c WHERE c.id = question FOR UPDATE;
  IF m.id IS NULL THEN RAISE EXCEPTION 'That message no longer exists.'; END IF;
  IF m.user_id IS NULL THEN RAISE EXCEPTION 'They weren''t signed in, so answer this one by email.'; END IF;
  INSERT INTO public.help_replies (message_id, from_ralvo, author_id, body) VALUES (question, TRUE, auth.uid(), left(trim(words), 4000));
  UPDATE public.contact_messages SET status = 'waiting', handled_at = NULL, last_at = clock_timestamp() WHERE id = question;
  INSERT INTO public.notifications (user_id, type, channel, payload) VALUES (m.user_id, 'help_answer', 'in_app', jsonb_build_object('help_id', question));
  -- Someone else may read their email, so an answer about safety stays inside Ralvo
  PERFORM public.send_email('help', jsonb_strip_nulls(jsonb_build_object('kind', 'answer', 'to', m.email, 'name', m.name, 'id', question, 'org', m.topic = 'org_support',
    'asked', CASE WHEN NOT m.urgent THEN left(m.message, 400) END, 'answer', CASE WHEN NOT m.urgent THEN left(trim(words), 4000) END)));
END $$;

REVOKE ALL ON FUNCTION public.open_question(UUID, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT[]), public.to_inbox(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ask_for_help(TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT[]), public.ask_them(UUID, TEXT), public.my_help(), public.seen_help(UUID), public.add_to_help(UUID, TEXT), public.close_help(UUID),
  public.ask_ralvo(UUID, TEXT), public.leave_gig(UUID, TEXT, TEXT), public.admin_inbox(), public.admin_answer(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ask_for_help(TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT[]), public.ask_them(UUID, TEXT), public.my_help(), public.seen_help(UUID), public.add_to_help(UUID, TEXT), public.close_help(UUID),
  public.ask_ralvo(UUID, TEXT), public.leave_gig(UUID, TEXT, TEXT), public.admin_inbox(), public.admin_answer(UUID, TEXT) TO authenticated;
NOTIFY pgrst, 'reload schema';
