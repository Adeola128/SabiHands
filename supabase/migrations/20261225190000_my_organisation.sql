-- An organisation reads its own private details here: contact email and phone, CAC number, and why it was turned down.
CREATE OR REPLACE FUNCTION public.my_organisation() RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT to_jsonb(o) FROM public.organizations o WHERE o.user_id = auth.uid() LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.my_organisation() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_organisation() TO authenticated;
NOTIFY pgrst, 'reload schema';
