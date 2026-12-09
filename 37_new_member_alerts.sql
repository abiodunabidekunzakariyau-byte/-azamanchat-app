-- 37_new_member_alerts.sql: tell old users "<name> just joined AzamanChat" (push + pop-up in the app).
-- Run once in Supabase > SQL Editor. Safe to run again. Run 25_push.sql first (and 36_contact_suggestions.sql if you have not).

-- same table as in 36 (harmless if it already exists)
create table if not exists public.az_contact_notified(
  owner uuid not null references auth.users(id) on delete cascade,
  member uuid not null references auth.users(id) on delete cascade,
  primary key(owner,member));
alter table public.az_contact_notified enable row level security;

-- remembers that a new member was already announced (so it happens only once per person)
create table if not exists public.az_join_announced(
  member uuid primary key references auth.users(id) on delete cascade,
  at timestamptz not null default now());
alter table public.az_join_announced enable row level security;   -- no policies: only the functions below use it

-- called ONCE by a new member (account under 7 days old): who should get the "just joined" push?
-- = up to 200 people who turned push on (most recently active first), not blocked, and not already told through their contacts
drop function if exists public.new_member_audience();
create function public.new_member_audience() returns table(uid uuid)
language plpgsql security definer set search_path=public as $$
declare v_created timestamptz;
begin
  if auth.uid() is null then return; end if;
  select u.created_at into v_created from auth.users u where u.id=auth.uid();
  if v_created is null or v_created < now() - interval '7 days' then return; end if;
  insert into public.az_join_announced(member) values(auth.uid()) on conflict do nothing;
  if not found then return; end if;   -- already announced before
  return query
    select s.user_id from public.az_push_subs s
    where s.user_id <> auth.uid()
      and not exists(select 1 from public.blocks b where (b.blocker_id=s.user_id and b.blocked_id=auth.uid()) or (b.blocker_id=auth.uid() and b.blocked_id=s.user_id))
      and not exists(select 1 from public.az_contact_notified n where n.owner=s.user_id and n.member=auth.uid())
    group by s.user_id
    order by max(s.updated_at) desc
    limit 200;
end $$;

-- people who joined in the last 3 days (max 10) that I am not friends with and have not blocked: for the in-app pop-up
-- (works for everybody, even people who did not turn push on)
drop function if exists public.new_members_recent();
create function public.new_members_recent() returns table(member uuid)
language plpgsql security definer stable set search_path=public as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select p.id from public.profiles p
    join auth.users u on u.id=p.id
    where p.id <> auth.uid() and u.created_at > now() - interval '3 days'
      and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=auth.uid()))
      and not exists(select 1 from public.friendships f where (f.requester=auth.uid() and f.addressee=p.id) or (f.requester=p.id and f.addressee=auth.uid()))
    order by u.created_at desc
    limit 10;
end $$;

revoke all on function public.new_member_audience() from public, anon;
revoke all on function public.new_members_recent() from public, anon;
grant execute on function public.new_member_audience() to authenticated;
grant execute on function public.new_members_recent() to authenticated;
