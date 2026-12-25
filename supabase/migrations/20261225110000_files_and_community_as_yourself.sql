-- Strangers could list every file people uploaded, CVs included. Public links to a photo or logo still open:
-- they don't use this rule. Now you can list only your own files, and Ralvo's team can list all.
drop policy if exists "Public Access" on storage.objects;
drop policy if exists "People see their own uploads" on storage.objects;
create policy "People see their own uploads" on storage.objects for select to authenticated
  using (bucket_id = 'public-images' and (owner = (select auth.uid()) or public.is_admin()));

-- These let anyone signed in post, comment or like under someone else's name.
-- The rules that stay already say the writer must be you.
drop policy if exists "Authenticated users can create community posts" on public.community_posts;
drop policy if exists "Authenticated users can comment" on public.community_comments;
drop policy if exists "Authenticated users can like posts" on public.community_likes;
