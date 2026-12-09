-- 25_push.sql: push notification storage. Run once in Supabase > SQL Editor. Safe to run again.
create table if not exists public.az_push_subs(
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now());
create index if not exists az_push_subs_user on public.az_push_subs(user_id);
alter table public.az_push_subs enable row level security;

drop function if exists public.push_save(text,text,text);
create function public.push_save(p_endpoint text,p_p256dh text,p_auth text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  insert into public.az_push_subs(endpoint,user_id,p256dh,auth,updated_at)
  values(p_endpoint,auth.uid(),p_p256dh,p_auth,now())
  on conflict(endpoint) do update set user_id=auth.uid(),p256dh=excluded.p256dh,auth=excluded.auth,updated_at=now();
end $$;

drop function if exists public.push_targets(uuid[]);
create function public.push_targets(p_users uuid[]) returns table(endpoint text,p256dh text,auth text)
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select s.endpoint,s.p256dh,s.auth from public.az_push_subs s
    where s.user_id=any(p_users) and array_length(p_users,1)<=50
      and (s.user_id=auth.uid() or not exists(select 1 from public.blocks b where b.blocker_id=s.user_id and b.blocked_id=auth.uid()));
end $$;

drop function if exists public.push_drop(text);
create function public.push_drop(p_endpoint text) returns void
language plpgsql security definer set search_path=public as $$
begin delete from public.az_push_subs where endpoint=p_endpoint; end $$;

grant execute on function public.push_save(text,text,text) to authenticated;
grant execute on function public.push_targets(uuid[]) to authenticated;
grant execute on function public.push_drop(text) to authenticated;
