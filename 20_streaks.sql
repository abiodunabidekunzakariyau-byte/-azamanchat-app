-- Run once in Supabase SQL editor. Friend streaks: no stress, any time of day.
-- Rules: a streak grows by 1 when BOTH friends have sent something since the last increase
-- (at most once per 20 hours, so no timezones and no deadlines). If nobody messages for a while the
-- streak just RESTS (shown as sleeping) and wakes up again when you talk. It only resets after 7 quiet days.
create table if not exists public.streaks(
  a uuid not null, b uuid not null,
  cnt int not null default 0, best int not null default 0,
  a_ping timestamptz, b_ping timestamptz, last_inc timestamptz,
  primary key(a,b), check(a<b));
alter table public.streaks enable row level security;   -- no direct access; use the functions below

create or replace function public.streak_ping(p_to uuid) returns json
language plpgsql security definer set search_path=public as $$
declare me uuid:=auth.uid(); x uuid; y uuid; r streaks; inc boolean:=false; mine timestamptz:=now();
begin
  if me is null or p_to is null or p_to=me then return null; end if;
  if exists(select 1 from blocks where (blocker_id=me and blocked_id=p_to) or (blocker_id=p_to and blocked_id=me)) then return null; end if;
  x:=least(me,p_to); y:=greatest(me,p_to);
  insert into streaks(a,b) values(x,y) on conflict do nothing;
  select * into r from streaks where a=x and b=y for update;
  if r.last_inc is not null and mine-r.last_inc>interval '7 days' then r.cnt:=0; r.last_inc:=null; r.a_ping:=null; r.b_ping:=null; end if;
  if me=x then r.a_ping:=mine; else r.b_ping:=mine; end if;
  if r.a_ping is not null and r.b_ping is not null
     and (r.last_inc is null or (r.a_ping>r.last_inc and r.b_ping>r.last_inc and mine-r.last_inc>=interval '20 hours')) then
    r.cnt:=r.cnt+1; r.last_inc:=mine; r.best:=greatest(r.best,r.cnt); inc:=true;
  end if;
  update streaks set cnt=r.cnt,best=r.best,a_ping=r.a_ping,b_ping=r.b_ping,last_inc=r.last_inc where a=x and b=y;
  return json_build_object('other',p_to,'cnt',r.cnt,'best',r.best,'inc',inc);
end $$;

create or replace function public.streak_list() returns table(other uuid,cnt int,best int,last_inc timestamptz,my_ping timestamptz,their_ping timestamptz)
language sql security definer stable set search_path=public as $$
  select case when s.a=auth.uid() then s.b else s.a end,
         case when s.last_inc is not null and now()-s.last_inc>interval '7 days' then 0 else s.cnt end,
         s.best, s.last_inc,
         case when s.a=auth.uid() then s.a_ping else s.b_ping end,
         case when s.a=auth.uid() then s.b_ping else s.a_ping end
  from streaks s where auth.uid() in (s.a,s.b) and (s.cnt>0 or s.best>0)
  order by 2 desc limit 200 $$;

revoke all on function public.streak_ping(uuid),public.streak_list() from public,anon;
grant execute on function public.streak_ping(uuid),public.streak_list() to authenticated;
