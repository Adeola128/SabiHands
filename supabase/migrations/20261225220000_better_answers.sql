-- Better questions when people join, and answers the team can read.

-- 1. What people tell only the Ralvo team when they join ---------------------------------------------------------------
-- Its own table, because an organisation can open the profile of someone who applied, and these answers aren't for it.
CREATE TABLE IF NOT EXISTS public.joining_answers (
  user_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  doing TEXT CHECK (length(doing) <= 80),
  heard TEXT CHECK (length(heard) <= 80),
  needs TEXT[] CHECK (cardinality(needs) <= 25 AND length(array_to_string(needs, ',')) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.joining_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.joining_answers FROM PUBLIC, anon, authenticated;
GRANT SELECT (user_id, doing, heard, needs), INSERT (user_id, doing, heard, needs), UPDATE (user_id, doing, heard, needs) ON public.joining_answers TO authenticated;
DROP POLICY IF EXISTS "Your own answers" ON public.joining_answers;
CREATE POLICY "Your own answers" ON public.joining_answers FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- Organisations were asked what they need, and it was saved as what they work on. Move it to where it belongs.
INSERT INTO public.joining_answers (user_id, needs)
  SELECT user_id, ARRAY[focus_area] FROM public.organizations WHERE focus_area IN ('Finding skilled volunteers', 'Tracking volunteer impact hours', 'Managing event registrations', 'Building a community') AND user_id IS NOT NULL
  ON CONFLICT (user_id) DO NOTHING;
UPDATE public.organizations SET focus_area = NULL
  WHERE focus_area IN ('Finding skilled volunteers', 'Tracking volunteer impact hours', 'Managing event registrations', 'Building a community') AND coalesce(trim(location), '') <> '';

-- 2. Matching ----------------------------------------------------------------------------------------------------------
-- People choose "Health & Wellness" and gigs are filed under "Health & Medical", so they never met.
-- Both are turned into one topic. src/lib/choices.ts has the same list. Change both together.
CREATE OR REPLACE FUNCTION public.topic_of(words TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN w IN ('', 'other', 'not set') THEN NULL
    WHEN w ~ 'tech|digital|coding|software|web/app' THEN 'technology' WHEN w ~ 'health|medic|wellness|first aid' THEN 'health'
    WHEN w ~ 'educat|mentor|school|teach|literacy|tutor|child|youth|young' THEN 'education' WHEN w ~ 'environ|climate|clean|recycl' THEN 'environment'
    WHEN w ~ 'animal|agric|farm' THEN 'animals' WHEN w ~ 'women|girl|gender' THEN 'women' WHEN w ~ 'disab|inclusion' THEN 'disability' WHEN w ~ 'food|hunger|poverty|relief|homeless' THEN 'relief'
    WHEN w ~ 'community|older|elder|peace|faith' THEN 'community' WHEN w ~ 'rights|justice|legal|governance' THEN 'legal' WHEN w ~ 'arts|culture|music|film' THEN 'arts'
    WHEN w ~ 'sport|fitness' THEN 'sport' WHEN w ~ 'jobs|career|business' THEN 'jobs' WHEN w ~ 'design|creative' THEN 'design' WHEN w ~ 'writing|communication' THEN 'writing' WHEN w ~ 'event' THEN 'events'
    ELSE w END FROM (SELECT lower(trim(coalesce(words, ''))) AS w) x;
$$;

CREATE OR REPLACE FUNCTION public.gigs_for(person UUID, opened_after TIMESTAMPTZ DEFAULT '-infinity') RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'orgName', x.org, 'location', x.location, 'dateStart', x.date_start) ORDER BY x.fits DESC, x.date_start), '[]') FROM (
    SELECT g.id, g.title, o.name AS org, g.location, g.date_start,
      (CASE WHEN EXISTS (SELECT 1 FROM unnest(v.interests) c WHERE public.topic_of(c) = public.topic_of(g.category)) THEN 1 ELSE 0 END)
      + (CASE WHEN public.state_of(g.location) = public.state_of(v.location) OR (length(split_part(coalesce(v.location, ''), ',', 1)) > 2 AND g.location ILIKE '%' || split_part(v.location, ',', 1) || '%') THEN 1 ELSE 0 END)
      -- The way and the days they said, as a smaller push
      + (CASE WHEN v.pref_work_mode = 'remote' THEN CASE WHEN lower(trim(g.location)) = 'remote' THEN 0.5 ELSE -0.5 END WHEN v.pref_work_mode = 'in_person' AND lower(trim(g.location)) = 'remote' THEN -0.5 ELSE 0 END)
      + (CASE WHEN (v.pref_availability = 'weekends') AND extract(isodow FROM g.date_start AT TIME ZONE 'Africa/Lagos') >= 6 OR v.pref_availability = 'weekdays' AND extract(isodow FROM g.date_start AT TIME ZONE 'Africa/Lagos') < 6 THEN 0.5 ELSE 0 END) AS fits
    FROM public.gigs g JOIN public.organizations o ON o.id = g.organization_id LEFT JOIN public.volunteer_profiles v ON v.user_id = person
    WHERE g.status = 'published' AND g.date_start > now() AND g.created_at > opened_after AND NOT EXISTS (SELECT 1 FROM public.applications a WHERE a.gig_id = g.id AND a.volunteer_id = person)
      AND (g.volunteers_needed IS NULL OR g.volunteers_needed > (SELECT count(*) FROM public.applications a WHERE a.gig_id = g.id AND a.status = 'accepted'))
    ORDER BY fits DESC, g.date_start LIMIT 3) x;
$$;

-- 3. What the team reads -----------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_answers(days INTEGER DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE since TIMESTAMPTZ := CASE WHEN days IS NULL THEN '-infinity'::TIMESTAMPTZ ELSE now() - make_interval(days => days) END;
BEGIN
  PERFORM public.admin_guard();
  RETURN (
    WITH vol AS (
      SELECT u.id, v.primary_goals, v.interests, v.skills, nullif(trim(v.location), '') AS place, nullif(v.pref_work_mode, '') AS mode, nullif(v.pref_availability, '') AS free, j.doing, j.heard
      FROM public.users u LEFT JOIN public.volunteer_profiles v ON v.user_id = u.id LEFT JOIN public.joining_answers j ON j.user_id = u.id
      WHERE u.role = 'volunteer' AND u.created_at >= since AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = u.id)
    ), org AS (
      SELECT u.id, nullif(trim(o.org_type), '') AS kind, nullif(trim(o.focus_area), '') AS works_on, nullif(trim(o.location), '') AS place, j.needs, j.heard
      FROM public.organizations o JOIN public.users u ON u.id = o.user_id LEFT JOIN public.joining_answers j ON j.user_id = u.id WHERE u.created_at >= since
    ), said AS (
      SELECT 'goals' AS about, id, x AS answer FROM vol, unnest(primary_goals) x
      UNION ALL SELECT 'causes', id, x FROM vol, unnest(interests) x
      UNION ALL SELECT 'skills', id, y FROM vol, unnest(skills) x, unnest(string_to_array(x, ',')) y
      UNION ALL SELECT 'places', id, coalesce(public.state_of(place), place) FROM vol
      UNION ALL SELECT 'mode', id, mode FROM vol UNION ALL SELECT 'free', id, free FROM vol
      UNION ALL SELECT 'doing', id, doing FROM vol UNION ALL SELECT 'heard', id, heard FROM vol
      UNION ALL SELECT 'org_type', id, kind FROM org UNION ALL SELECT 'org_places', id, coalesce(public.state_of(place), place) FROM org
      UNION ALL SELECT 'org_works_on', id, x FROM org, unnest(string_to_array(works_on, ',')) x
      UNION ALL SELECT 'org_needs', id, x FROM org, unnest(needs) x UNION ALL SELECT 'org_heard', id, heard FROM org
    ), tidy AS (
      SELECT about, id, trim(answer) AS answer FROM said WHERE trim(coalesce(answer, '')) <> ''
    ), counted AS (
      SELECT about, mode() WITHIN GROUP (ORDER BY answer) AS name, count(DISTINCT id) AS people FROM tidy GROUP BY about, lower(answer)
    )
    SELECT jsonb_build_object('volunteers', (SELECT count(*) FROM vol), 'organisations', (SELECT count(*) FROM org),
      'answers', coalesce((SELECT jsonb_object_agg(a.about, jsonb_build_object('answered', a.answered, 'rows', (SELECT jsonb_agg(jsonb_build_object('name', c.name, 'people', c.people) ORDER BY c.people DESC, c.name)
        FROM (SELECT * FROM counted WHERE counted.about = a.about ORDER BY people DESC, name LIMIT 150) c))) FROM (SELECT about, count(DISTINCT id) AS answered FROM tidy GROUP BY about) a), '{}')));
END $$;

CREATE OR REPLACE FUNCTION public.admin_joining(person UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.admin_guard();
  RETURN coalesce((SELECT jsonb_build_object('doing', j.doing, 'heard', j.heard, 'needs', j.needs) FROM public.joining_answers j WHERE j.user_id = person), '{}');
END $$;

REVOKE ALL ON FUNCTION public.topic_of(TEXT), public.gigs_for(UUID, TIMESTAMPTZ), public.admin_answers(INTEGER), public.admin_joining(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_answers(INTEGER), public.admin_joining(UUID) TO authenticated;
NOTIFY pgrst, 'reload schema';
