-- Public profiles. Nobody's page opens unless they say yes, and strangers only ever see what these functions hand out.
ALTER TABLE public.volunteer_profiles
  ADD COLUMN IF NOT EXISTS open_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS find_answered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS adult_at TIMESTAMPTZ;
DO $$ BEGIN
  ALTER TABLE public.volunteer_profiles ADD CONSTRAINT open_only_for_adults CHECK (open_at IS NULL OR adult_at IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- An address someone used before still leads to them, and nobody else can take it
CREATE TABLE IF NOT EXISTS public.old_addresses (
  slug TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.volunteer_profiles (user_id) ON DELETE CASCADE
);
ALTER TABLE public.old_addresses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.old_addresses FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.keep_old_address() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.slug IS NULL OR (TG_OP = 'UPDATE' AND NEW.slug IS NOT DISTINCT FROM OLD.slug) THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.old_addresses a WHERE a.slug = NEW.slug AND a.user_id <> NEW.user_id) THEN
    RAISE EXCEPTION 'That address belongs to someone else. Try another one.' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.note_old_address() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.old_addresses a WHERE a.slug = NEW.slug AND a.user_id = NEW.user_id;
  -- Only an address that has been open is worth keeping
  IF OLD.slug IS NOT NULL AND OLD.slug IS DISTINCT FROM NEW.slug AND OLD.open_at IS NOT NULL THEN
    INSERT INTO public.old_addresses (slug, user_id) VALUES (OLD.slug, NEW.user_id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.keep_old_address(), public.note_old_address() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zz_keep_old_address ON public.volunteer_profiles;
CREATE TRIGGER zz_keep_old_address BEFORE INSERT OR UPDATE OF slug ON public.volunteer_profiles FOR EACH ROW EXECUTE FUNCTION public.keep_old_address();
DROP TRIGGER IF EXISTS note_old_address ON public.volunteer_profiles;
CREATE TRIGGER note_old_address AFTER UPDATE OF slug ON public.volunteer_profiles FOR EACH ROW EXECUTE FUNCTION public.note_old_address();

-- People type a town, a state or both. Strangers only ever see the state.
CREATE OR REPLACE FUNCTION public.state_of(place TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT s.state FROM (VALUES
    ('Abia','abia|umuahia|aba'),('Adamawa','adamawa|yola'),('Akwa Ibom','akwa ibom|akwa-ibom|uyo'),('Anambra','anambra|awka|onitsha|nnewi'),('Bauchi','bauchi'),
    ('Bayelsa','bayelsa|yenagoa'),('Benue','benue|makurdi'),('Borno','borno|maiduguri'),('Cross River','cross river|calabar'),('Delta','delta|asaba|warri'),
    ('Ebonyi','ebonyi|abakaliki'),('Edo','edo|benin city|benin'),('Ekiti','ekiti|ado-ekiti'),('Enugu','enugu|nsukka'),('Gombe','gombe'),('Imo','imo|owerri'),
    ('Jigawa','jigawa|dutse'),('Kaduna','kaduna|zaria'),('Kano','kano'),('Katsina','katsina'),('Kebbi','kebbi|birnin kebbi'),('Kogi','kogi|lokoja'),
    ('Kwara','kwara|ilorin|offa|malete'),('Lagos','lagos|ikeja|ikorodu|lekki|yaba|surulere|epe|badagry'),('Nasarawa','nasarawa|nassarawa|lafia|keffi'),
    ('Niger','niger|minna'),('Ogun','ogun|abeokuta|ijebu|ota|sagamu'),('Ondo','ondo|akure'),('Osun','osun|osogbo|oshogbo|ile-ife|ilesa'),
    ('Oyo','oyo|ibadan|ogbomoso|ogbomosho'),('Plateau','plateau|jos'),('Rivers','rivers|port harcourt|port-harcourt'),('Sokoto','sokoto'),('Taraba','taraba|jalingo'),
    ('Yobe','yobe|damaturu'),('Zamfara','zamfara|gusau'),('Abuja','abuja|fct|federal capital')) AS s (state, words)
  WHERE lower(place) ~ ('\m(' || s.words || ')\M')
  ORDER BY strpos(lower(place), substring(lower(place) FROM '\m(' || s.words || ')\M')) LIMIT 1;
$$;

-- What a page still needs before Google should list it
CREATE OR REPLACE FUNCTION public.profile_missing(v public.volunteer_profiles) RETURNS TEXT[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN trim(coalesce(v.full_name, '')) !~ '\S\s+\S' THEN 'name' END,
    CASE WHEN length(trim(coalesce(v.headline, ''))) < 8 THEN 'headline' END,
    CASE WHEN public.state_of(v.location) IS NULL THEN 'state' END,
    CASE WHEN coalesce(cardinality(v.skills), 0) < 2 OR 'skills' = ANY (coalesce(v.hidden_sections, '{}')) THEN 'skills' END,
    CASE WHEN (length(trim(coalesce(v.bio, ''))) < 80 OR 'about' = ANY (coalesce(v.hidden_sections, '{}')))
      AND ('work' = ANY (coalesce(v.hidden_sections, '{}')) OR NOT EXISTS (SELECT 1 FROM public.certificates c WHERE c.volunteer_id = v.user_id AND c.revoked_at IS NULL)) THEN 'about' END
  ], NULL);
$$;

-- Work a checked organisation confirmed. Nobody can add a line here themselves.
CREATE OR REPLACE FUNCTION public.confirmed_work(person UUID) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('gig', g.title, 'org', o.name, 'org_slug', o.slug, 'on', coalesce(g.date_end, g.date_start, t.confirmed_at), 'hours', t.hours, 'code', c.verification_code)
    ORDER BY coalesce(g.date_end, g.date_start, t.confirmed_at) DESC), '[]')
  FROM public.applications a JOIN public.attendance t ON t.application_id = a.id AND t.attended
  JOIN public.gigs g ON g.id = a.gig_id JOIN public.organizations o ON o.id = g.organization_id AND o.verification_status = 'verified'
  LEFT JOIN public.certificates c ON c.attendance_id = t.id
  WHERE a.volunteer_id = person AND a.status = 'accepted' AND c.revoked_at IS NULL AND o.user_id IS DISTINCT FROM person;
$$;
REVOKE ALL ON FUNCTION public.profile_missing(public.volunteer_profiles), public.confirmed_work(UUID) FROM PUBLIC, anon, authenticated;

-- One person's page. Closed pages and pages that never existed give the same answer: nothing.
CREATE OR REPLACE FUNCTION public.public_profile(who TEXT) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.volunteer_profiles; mine BOOLEAN; hide TEXT[]; missing TEXT[]; may_invite BOOLEAN;
BEGIN
  SELECT * INTO v FROM public.volunteer_profiles p WHERE p.slug = lower(who) OR p.user_id::TEXT = lower(who);
  IF NOT FOUND THEN SELECT p.* INTO v FROM public.old_addresses a JOIN public.volunteer_profiles p ON p.user_id = a.user_id WHERE a.slug = lower(who); END IF;
  IF v.user_id IS NULL THEN RETURN NULL; END IF;
  mine := v.user_id IS NOT DISTINCT FROM auth.uid();
  IF v.open_at IS NULL AND NOT mine THEN RETURN NULL; END IF;
  hide := coalesce(v.hidden_sections, '{}');
  missing := public.profile_missing(v);
  may_invite := EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = auth.uid() AND o.verification_status = 'verified');
  RETURN jsonb_strip_nulls(jsonb_build_object(
    'slug', v.slug, 'name', v.full_name, 'headline', nullif(trim(v.headline), ''), 'state', public.state_of(v.location), 'cover', nullif(v.cover_url, ''),
    'joined', (SELECT u.created_at FROM auth.users u WHERE u.id = v.user_id),
    'photo', CASE WHEN NOT 'photo' = ANY (hide) THEN nullif(v.avatar_url, '') END,
    'about', CASE WHEN NOT 'about' = ANY (hide) THEN nullif(trim(v.bio), '') END,
    'why', CASE WHEN NOT 'about' = ANY (hide) THEN nullif(trim(v.motivation), '') END,
    'education', CASE WHEN NOT 'education' = ANY (hide) THEN nullif(trim(v.education), '') END,
    'skills', CASE WHEN NOT 'skills' = ANY (hide) AND cardinality(v.skills) > 0 THEN to_jsonb(v.skills) END,
    'causes', CASE WHEN NOT 'skills' = ANY (hide) AND cardinality(v.interests) > 0 THEN to_jsonb(v.interests) END,
    'free', CASE WHEN NOT 'free' = ANY (hide) THEN nullif(v.pref_availability, 'any') END,
    'mode', CASE WHEN NOT 'free' = ANY (hide) THEN nullif(v.pref_work_mode, 'any') END,
    'work', CASE WHEN NOT 'work' = ANY (hide) THEN public.confirmed_work(v.user_id) END,
    'comments', CASE WHEN NOT 'comments' = ANY (hide) THEN (SELECT jsonb_agg(jsonb_build_object('text', trim(r.comment), 'org', o.name, 'gig', g.title) ORDER BY r.created_at DESC)
      FROM public.reviews r JOIN public.gigs g ON g.id = r.gig_id JOIN public.organizations o ON o.id = g.organization_id AND o.user_id = r.reviewer_id AND o.verification_status = 'verified'
      WHERE r.reviewee_id = v.user_id AND r.reviewer_id <> v.user_id AND trim(coalesce(r.comment, '')) <> '') END,
    'open', v.open_at IS NOT NULL, 'listed', v.open_at IS NOT NULL AND cardinality(missing) = 0,
    'mine', CASE WHEN mine THEN TRUE END,
    -- Only an organisation we checked can invite someone, so only it gets the id that needs
    'id', CASE WHEN may_invite AND NOT mine THEN v.user_id END));
END $$;

-- The volunteer's own view of who can see them
CREATE OR REPLACE FUNCTION public.my_visibility() RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('open', v.open_at IS NOT NULL, 'answered', v.find_answered_at IS NOT NULL, 'adult', v.adult_at IS NOT NULL, 'slug', v.slug, 'name', v.full_name, 'headline', v.headline, 'photo', v.avatar_url,
    'hidden', coalesce(to_jsonb(v.hidden_sections), '[]'), 'missing', to_jsonb(public.profile_missing(v)))
  FROM public.volunteer_profiles v WHERE v.user_id = auth.uid();
$$;
CREATE OR REPLACE FUNCTION public.let_people_find_me(yes BOOLEAN, adult BOOLEAN DEFAULT FALSE) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  IF yes AND NOT coalesce(adult, FALSE) AND NOT EXISTS (SELECT 1 FROM public.volunteer_profiles v WHERE v.user_id = auth.uid() AND v.adult_at IS NOT NULL) THEN
    RAISE EXCEPTION 'You need to be 18 or older to open your page.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.volunteer_profiles v SET open_at = CASE WHEN yes THEN coalesce(v.open_at, now()) END, find_answered_at = coalesce(v.find_answered_at, now()), adult_at = CASE WHEN yes THEN coalesce(v.adult_at, now()) ELSE v.adult_at END
    WHERE v.user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Finish signing up first.' USING ERRCODE = 'P0001'; END IF;
  RETURN public.my_visibility();
END $$;

-- Everyone who said yes, twelve at a time
CREATE OR REPLACE FUNCTION public.find_people(words TEXT DEFAULT '', place TEXT DEFAULT '', skill TEXT DEFAULT '', skip INTEGER DEFAULT 0) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH everyone AS (
    SELECT v.slug, v.full_name AS name, nullif(trim(v.headline), '') AS headline, public.state_of(v.location) AS state,
      CASE WHEN NOT 'photo' = ANY (coalesce(v.hidden_sections, '{}')) THEN nullif(v.avatar_url, '') END AS photo,
      CASE WHEN NOT 'skills' = ANY (coalesce(v.hidden_sections, '{}')) THEN coalesce(v.skills, '{}') ELSE '{}' END AS skills,
      CASE WHEN NOT 'work' = ANY (coalesce(v.hidden_sections, '{}')) THEN jsonb_array_length(public.confirmed_work(v.user_id)) ELSE 0 END AS gigs
    FROM public.volunteer_profiles v WHERE v.open_at IS NOT NULL AND v.slug IS NOT NULL
  ), found AS (
    SELECT * FROM everyone e WHERE (coalesce(place, '') = '' OR e.state = place)
      AND (coalesce(skill, '') = '' OR EXISTS (SELECT 1 FROM unnest(e.skills) s WHERE lower(trim(s)) = lower(trim(skill))))
      AND (coalesce(trim(words), '') = '' OR position(lower(trim(left(words, 80))) IN lower(concat_ws(' ', e.name, e.headline, array_to_string(e.skills, ' ')))) > 0)
  )
  SELECT jsonb_build_object('total', (SELECT count(*) FROM found),
    'people', coalesce((SELECT jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name, 'headline', p.headline, 'state', p.state, 'photo', p.photo, 'gigs', p.gigs, 'skills', p.skills[1:3]))
      FROM (SELECT * FROM found ORDER BY gigs DESC, (photo IS NULL), (headline IS NULL), name OFFSET greatest(coalesce(skip, 0), 0) LIMIT 12) p), '[]'),
    'places', coalesce((SELECT jsonb_agg(DISTINCT e.state) FROM everyone e WHERE e.state IS NOT NULL), '[]'),
    'skills', coalesce((SELECT jsonb_agg(s.one ORDER BY s.n DESC, s.one) FROM (SELECT trim(k) AS one, count(*) AS n FROM everyone e, unnest(e.skills) k WHERE trim(k) <> '' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8) s), '[]'));
$$;

-- For the list of pages Google gets
CREATE OR REPLACE FUNCTION public.listed_profiles() RETURNS TABLE (slug TEXT, since TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT v.slug, v.open_at FROM public.volunteer_profiles v WHERE v.open_at IS NOT NULL AND v.slug IS NOT NULL AND cardinality(public.profile_missing(v)) = 0 ORDER BY v.open_at DESC LIMIT 45000;
$$;

-- One certificate, by its code. Nobody can page through the rest.
CREATE OR REPLACE FUNCTION public.check_certificate(code TEXT) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('name', coalesce(nullif(trim(c.recipient_name), ''), v.full_name, 'Volunteer'), 'gig', g.title, 'org', o.name, 'issued_at', c.issued_at, 'code', c.verification_code, 'cancelled', c.revoked_at IS NOT NULL)
  FROM public.certificates c LEFT JOIN public.gigs g ON g.id = c.gig_id LEFT JOIN public.organizations o ON o.id = g.organization_id LEFT JOIN public.volunteer_profiles v ON v.user_id = c.volunteer_id
  WHERE c.verification_code = upper(trim(check_certificate.code)) LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.public_profile(TEXT), public.my_visibility(), public.let_people_find_me(BOOLEAN, BOOLEAN), public.find_people(TEXT, TEXT, TEXT, INTEGER), public.listed_profiles(), public.check_certificate(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.public_profile(TEXT), public.find_people(TEXT, TEXT, TEXT, INTEGER), public.listed_profiles(), public.check_certificate(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_visibility(), public.let_people_find_me(BOOLEAN, BOOLEAN) TO authenticated;

-- An organisation still sees the certificates of people who apply to it
DROP POLICY IF EXISTS "Organisations read certificates of people who applied" ON public.certificates;
CREATE POLICY "Organisations read certificates of people who applied" ON public.certificates FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.applications a JOIN public.gigs g ON g.id = a.gig_id JOIN public.organizations o ON o.id = g.organization_id WHERE a.volunteer_id = certificates.volunteer_id AND o.user_id = auth.uid()));

-- One email that asks. Off until HQ switches it on.
UPDATE public.nudges SET position = position + 1 WHERE position >= 8 AND NOT EXISTS (SELECT 1 FROM public.nudges WHERE kind = 'find_me');
INSERT INTO public.nudges (kind, who, label, about, done_label, first_after, again_after, times, position)
  VALUES ('find_me', 'volunteer', 'Let people find you?', 'Asks once if their page can be public. Nobody''s page opens without a yes.', 'answered', '2 days', '30 days', 1, 8) ON CONFLICT DO NOTHING;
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
    GROUP BY w.id HAVING bool_and(g.status <> 'draft' AND (g.status <> 'published' OR coalesce(g.date_end, g.date_start) < now())) AND max(coalesce(g.date_end, g.date_start)) IS NOT NULL
  UNION ALL SELECT 'find_me', w.id, w.created_at FROM public.email_who w JOIN public.volunteer_profiles v ON v.user_id = w.id WHERE w.volunteer AND w.confirmed AND v.find_answered_at IS NULL;
REVOKE ALL ON public.nudge_targets FROM PUBLIC, anon, authenticated;
