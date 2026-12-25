-- Run this only once the pages that use my_organisation() are live.
-- Anyone with an account could read every organisation's email, phone, CAC number and the reason it was turned down.
-- Now they see what a stranger sees. Saving your own details still works.
REVOKE SELECT ON public.organizations FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, user_id, name, org_type, verification_status, verified_at, bio, website, location, logo_url, cover_url, slug, focus_area) ON public.organizations TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
