-- 22: Live for 1000+ viewers (Cloudflare Stream) - run once in the Supabase SQL editor
alter table public.lives add column if not exists whep text;
alter table public.lives add column if not exists input_uid text;

create table if not exists public.live_viewers(
  host_id uuid not null,
  user_id uuid not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key(host_id,user_id)
);
create index if not exists live_viewers_seen on public.live_viewers(host_id,last_seen);
alter table public.live_viewers enable row level security;   -- no policies: only the functions below can touch it

create or replace function public.live_ping(p_host uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then return; end if;
  if not exists(select 1 from lives where host_id=p_host) then return; end if;
  insert into live_viewers(host_id,user_id) values(p_host,auth.uid())
  on conflict (host_id,user_id) do update set last_seen=now();
end $$;

create or replace function public.live_stats(p_host uuid,p_all boolean default false) returns json
language plpgsql security definer set search_path=public as $$
declare w int; t int; vl json;
begin
  if auth.uid() is distinct from p_host then raise exception 'not allowed'; end if;
  select count(*) filter (where last_seen>now()-interval '60 seconds'),count(*) into w,t from live_viewers where host_id=p_host;
  if p_all then
    select coalesce(json_agg(user_id),'[]'::json) into vl from (select user_id from live_viewers where host_id=p_host limit 5000) s;
  else
    select coalesce(json_agg(json_build_array(v.user_id,coalesce(p.name,'Viewer'))),'[]'::json) into vl
    from (select user_id from live_viewers where host_id=p_host and last_seen>now()-interval '60 seconds' order by last_seen desc limit 50) v
    left join profiles p on p.id=v.user_id;
  end if;
  return json_build_object('watching',w,'total',t,'vl',vl);
end $$;

create or replace function public.live_clear(p_host uuid) returns void
language sql security definer set search_path=public as $$
  delete from live_viewers where host_id=p_host and auth.uid()=p_host;
$$;

grant execute on function public.live_ping(uuid) to authenticated;
grant execute on function public.live_stats(uuid,boolean) to authenticated;
grant execute on function public.live_clear(uuid) to authenticated;
