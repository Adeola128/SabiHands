-- Problems people run into (crashes and failed requests), so HQ sees them before anyone has to write in.
-- Nothing personal is kept: no names, no typed words, no ids. The app removes them before sending.
CREATE TABLE IF NOT EXISTS public.app_problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('crash', 'request', 'update')),
  page TEXT NOT NULL,
  detail TEXT NOT NULL,
  times INTEGER NOT NULL DEFAULT 1,
  signed_in INTEGER NOT NULL DEFAULT 0,
  first_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fixed_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS app_problems_one ON public.app_problems (kind, page, md5(detail));
ALTER TABLE public.app_problems ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_problems FROM PUBLIC, anon, authenticated;

-- Anyone can report, signed in or not. The same problem is one row with a count, and the list can't grow past 500.
CREATE OR REPLACE FUNCTION public.report_problem(kind TEXT, page TEXT, detail TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  k TEXT := report_problem.kind; p TEXT := left(coalesce(report_problem.page, ''), 120); d TEXT := left(coalesce(report_problem.detail, ''), 300);
  me INTEGER := CASE WHEN auth.uid() IS NULL THEN 0 ELSE 1 END;
BEGIN
  IF k IS NULL OR k NOT IN ('crash', 'request', 'update') OR p = '' OR d = '' THEN RETURN; END IF;
  UPDATE public.app_problems a SET times = a.times + 1, signed_in = a.signed_in + me, last_at = now(), fixed_at = NULL
    WHERE a.kind = k AND a.page = p AND md5(a.detail) = md5(d);
  IF FOUND THEN RETURN; END IF;
  IF (SELECT count(*) FROM public.app_problems) >= 500 THEN
    DELETE FROM public.app_problems a WHERE a.last_at < now() - interval '60 days';
    IF (SELECT count(*) FROM public.app_problems) >= 500 THEN RETURN; END IF;
  END IF;
  INSERT INTO public.app_problems (kind, page, detail, signed_in) VALUES (k, p, d, me) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.report_problem(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_problem(TEXT, TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_problems() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only a Ralvo admin can do this.' USING ERRCODE = '42501'; END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY (a.fixed_at IS NULL) DESC, a.last_at DESC) FROM public.app_problems a), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.admin_open_problems() RETURNS INTEGER
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only a Ralvo admin can do this.' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT count(*)::INTEGER FROM public.app_problems WHERE fixed_at IS NULL);
END $$;

-- A fixed problem comes back by itself if it happens again
CREATE OR REPLACE FUNCTION public.admin_fix_problem(problem UUID, fixed BOOLEAN) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only a Ralvo admin can do this.' USING ERRCODE = '42501'; END IF;
  UPDATE public.app_problems SET fixed_at = CASE WHEN fixed THEN now() END WHERE id = problem;
END $$;
REVOKE ALL ON FUNCTION public.admin_problems(), public.admin_open_problems(), public.admin_fix_problem(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_problems(), public.admin_open_problems(), public.admin_fix_problem(UUID, BOOLEAN) TO authenticated;
