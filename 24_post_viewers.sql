-- Who viewed my post + who liked (safe to run more than once)
create table if not exists public.post_viewers (
  post_id    bigint not null,
  user_id    uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_viewers_post_idx on public.post_viewers (post_id, created_at desc);
alter table public.post_viewers enable row level security;
-- nobody reads or writes the table directly; only the two functions below
revoke all on public.post_viewers from anon, authenticated;

create or replace function public.record_post_viewers(p_ids bigint[])
returns void language sql security definer set search_path = public as $$
  insert into public.post_viewers (post_id, user_id)
  select p.id, auth.uid() from public.posts p
  where p.id = any(p_ids) and p.user_id <> auth.uid() and auth.uid() is not null
  on conflict do nothing;
$$;

create or replace function public.post_viewers_list(p_post bigint)
returns table (user_id uuid, created_at timestamptz) language sql security definer set search_path = public as $$
  select v.user_id, v.created_at from public.post_viewers v
  join public.posts p on p.id = v.post_id
  where v.post_id = p_post and p.user_id = auth.uid()
  order by v.created_at desc limit 500;
$$;
grant execute on function public.record_post_viewers(bigint[]) to authenticated;
grant execute on function public.post_viewers_list(bigint) to authenticated;
