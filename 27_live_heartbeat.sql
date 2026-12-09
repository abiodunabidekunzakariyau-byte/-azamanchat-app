-- 27: a live that was not ended properly disappears by itself (run once in Supabase -> SQL Editor)
alter table public.lives add column if not exists last_seen timestamptz not null default now();

create or replace function public.live_sweep() returns void
language sql security definer set search_path=public as $$
  delete from public.lives where last_seen < now() - interval '3 minutes';
$$;
grant execute on function public.live_sweep() to authenticated;
