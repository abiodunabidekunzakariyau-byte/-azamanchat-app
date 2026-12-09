-- Status likes (safe to run more than once)
create table if not exists public.status_likes (
  status_id  text not null,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (status_id, user_id)
);
create index if not exists status_likes_status_idx on public.status_likes (status_id);
alter table public.status_likes enable row level security;

drop policy if exists "status_likes read"   on public.status_likes;
drop policy if exists "status_likes insert" on public.status_likes;
drop policy if exists "status_likes delete" on public.status_likes;
create policy "status_likes read"   on public.status_likes for select to authenticated using (true);
create policy "status_likes insert" on public.status_likes for insert to authenticated with check (user_id = auth.uid());
create policy "status_likes delete" on public.status_likes for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.status_likes to authenticated;
