-- Home asks each volunteer once if they want Ralvo news. Nobody gets news without saying yes.

-- "asked" is true once they answered anywhere, or saw the question when they signed up
CREATE OR REPLACE FUNCTION public.email_choices(link UUID DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE person UUID;
BEGIN
  IF link IS NOT NULL THEN SELECT p.user_id INTO person FROM public.email_people p WHERE p.token = link;
  ELSIF auth.uid() IS NOT NULL THEN person := auth.uid(); PERFORM public.email_token(person); END IF;
  RETURN (SELECT jsonb_build_object('tips', p.tips, 'gigs', p.gigs, 'news', p.news, 'organisation', EXISTS (SELECT 1 FROM public.organizations o WHERE o.user_id = person),
    'asked', p.news_at IS NOT NULL OR EXISTS (SELECT 1 FROM auth.users a WHERE a.id = person AND a.raw_user_meta_data ? 'news')) FROM public.email_people p WHERE p.user_id = person);
END $$;

-- Changes news and nothing else, and only for the person signed in
CREATE OR REPLACE FUNCTION public.answer_news(yes BOOLEAN) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  IF yes IS NULL THEN RAISE EXCEPTION 'Say yes or no.'; END IF;
  PERFORM public.email_token(auth.uid());
  UPDATE public.email_people SET news = yes, news_at = now() WHERE user_id = auth.uid();
END $$;

REVOKE ALL ON FUNCTION public.answer_news(BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.answer_news(BOOLEAN) TO authenticated;
