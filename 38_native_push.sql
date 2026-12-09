-- Run once in Supabase (SQL Editor). Alerts for the Android app (Firebase tokens).
create table if not exists public.az_fcm_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text default 'android',
  updated_at timestamptz not null default now()
);
create index if not exists az_fcm_tokens_user_idx on public.az_fcm_tokens(user_id);
alter table public.az_fcm_tokens enable row level security;

create or replace function public.fcm_save(p_token text, p_platform text default 'android')
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  insert into public.az_fcm_tokens(token,user_id,platform,updated_at)
  values(p_token,auth.uid(),coalesce(p_platform,'android'),now())
  on conflict(token) do update set user_id=auth.uid(),platform=excluded.platform,updated_at=now();
end $$;

create or replace function public.fcm_targets(p_users uuid[])
returns table(token text) language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select t.token from public.az_fcm_tokens t
    where t.user_id=any(p_users) and array_length(p_users,1)<=50
      and (t.user_id=auth.uid() or not exists(select 1 from public.blocks b where b.blocker_id=t.user_id and b.blocked_id=auth.uid()));
end $$;

create or replace function public.fcm_drop(p_token text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin delete from public.az_fcm_tokens where token=p_token; end $$;

grant all on public.az_fcm_tokens to service_role;
grant execute on function public.fcm_save(text,text) to authenticated;
grant execute on function public.fcm_targets(uuid[]) to authenticated, service_role;
grant execute on function public.fcm_drop(text) to authenticated, service_role;
notify pgrst, 'reload schema';
