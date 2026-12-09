-- 36_contact_suggestions.sql: "friend suggestions from your contacts" (opt-in).
-- Run once in Supabase > SQL Editor. Safe to run again.
-- Only a scrambled code (SHA-256 hash) of each phone number is stored, never names or the numbers themselves.
-- A person can turn it off at any time (contacts_clear removes everything they saved).

create table if not exists public.az_contact_hashes(
  owner uuid not null references auth.users(id) on delete cascade,
  h text not null,
  primary key(owner,h));
create index if not exists az_contact_hashes_h on public.az_contact_hashes(h);
alter table public.az_contact_hashes enable row level security;   -- no policies: only the functions below can use it

create table if not exists public.az_contact_notified(
  owner uuid not null references auth.users(id) on delete cascade,
  member uuid not null references auth.users(id) on delete cascade,
  primary key(owner,member));
alter table public.az_contact_notified enable row level security;

create or replace function public.az_h(p text) returns text
language sql immutable as $$
  select encode(sha256(convert_to(regexp_replace(coalesce(p,''),'\D','','g'),'utf8')),'hex') $$;

-- save my contacts' hashed numbers (max 2000 at a time)
drop function if exists public.contacts_save(text[]);
create function public.contacts_save(p_hashes text[]) returns int
language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if auth.uid() is null or p_hashes is null or coalesce(array_length(p_hashes,1),0)=0 or array_length(p_hashes,1)>2000 then return 0; end if;
  insert into public.az_contact_hashes(owner,h)
    select auth.uid(), x from unnest(p_hashes) x where x ~ '^[0-9a-f]{64}$'
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- turn it off: delete everything I saved
drop function if exists public.contacts_clear();
create function public.contacts_clear() returns void
language plpgsql security definer set search_path=public as $$
begin
  delete from public.az_contact_hashes where owner=auth.uid();
  delete from public.az_contact_notified where owner=auth.uid();
end $$;

-- how many numbers have I saved? (0 = suggestions are off)
drop function if exists public.contacts_count();
create function public.contacts_count() returns int
language sql security definer stable set search_path=public as $$
  select count(*)::int from public.az_contact_hashes where owner=auth.uid() $$;

-- members from my saved contacts that I am not friends with yet (max 20)
drop function if exists public.contact_suggest();
create function public.contact_suggest() returns table(member uuid)
language plpgsql security definer stable set search_path=public as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select pi.user_id from public.private_info pi
    join public.az_contact_hashes c on c.owner=auth.uid() and c.h=public.az_h(pi.phone)
    where pi.user_id<>auth.uid() and coalesce(pi.phone,'')<>''
      and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=pi.user_id) or (b.blocker_id=pi.user_id and b.blocked_id=auth.uid()))
      and not exists(select 1 from public.friendships f where (f.requester=auth.uid() and f.addressee=pi.user_id) or (f.requester=pi.user_id and f.addressee=auth.uid()))
    limit 20;
end $$;

-- called once by a NEW member: who saved my number in their contacts and should hear that I joined?
drop function if exists public.contact_owners();
create function public.contact_owners() returns table(owner uuid)
language plpgsql security definer set search_path=public as $$
declare my_h text;
begin
  if auth.uid() is null then return; end if;
  select public.az_h(pi.phone) into my_h from public.private_info pi where pi.user_id=auth.uid() and coalesce(pi.phone,'')<>'';
  if my_h is null then return; end if;
  return query
    with hit as (
      select c.owner from public.az_contact_hashes c
      where c.h=my_h and c.owner<>auth.uid()
        and not exists(select 1 from public.az_contact_notified n where n.owner=c.owner and n.member=auth.uid())
        and not exists(select 1 from public.blocks b where (b.blocker_id=c.owner and b.blocked_id=auth.uid()) or (b.blocker_id=auth.uid() and b.blocked_id=c.owner))
      limit 50),
    ins as (
      insert into public.az_contact_notified(owner,member) select hit.owner, auth.uid() from hit on conflict do nothing returning 1)
    select hit.owner from hit;
end $$;

revoke all on function public.contacts_save(text[]) from public, anon;
revoke all on function public.contacts_clear() from public, anon;
revoke all on function public.contacts_count() from public, anon;
revoke all on function public.contact_suggest() from public, anon;
revoke all on function public.contact_owners() from public, anon;
grant execute on function public.contacts_save(text[]) to authenticated;
grant execute on function public.contacts_clear() to authenticated;
grant execute on function public.contacts_count() to authenticated;
grant execute on function public.contact_suggest() to authenticated;
grant execute on function public.contact_owners() to authenticated;
