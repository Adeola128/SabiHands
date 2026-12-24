-- Run this only once the pages that use check_certificate() are live.
-- Until now anyone could list every certificate, with its name and code, and every organisation's contact details.
DROP POLICY IF EXISTS "Allow public read access to certificates" ON public.certificates;
REVOKE ALL ON public.organizations FROM anon;
GRANT SELECT (id, user_id, name, org_type, verification_status, verified_at, bio, website, location, logo_url, cover_url, slug, focus_area) ON public.organizations TO anon;
