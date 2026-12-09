-- 29: followers and guests can see a live (run once in Supabase -> SQL Editor)
-- Lets every logged-in user READ the lives table so Join / Watch works for followers.
-- Only reading is opened. Nobody else can create, change or delete a live.
drop policy if exists "lives read all" on public.lives;
create policy "lives read all" on public.lives for select to authenticated using (true);
grant select on public.lives to authenticated;
