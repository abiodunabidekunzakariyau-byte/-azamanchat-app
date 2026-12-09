-- Public likes and comments: everybody can read who liked and who commented (safe to run more than once).
-- Run ONLY if other people do not see the names / counts. It does not change who can add or delete.
drop policy if exists "post_comments_public_read" on public.post_comments;
create policy "post_comments_public_read" on public.post_comments for select using (true);
drop policy if exists "post_likes_public_read" on public.post_likes;
create policy "post_likes_public_read" on public.post_likes for select using (true);
