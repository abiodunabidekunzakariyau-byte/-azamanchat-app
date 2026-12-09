-- 35_find_friends.sql: find people by @username / name, and find friends from the phone's contacts.
-- Run once in Supabase > SQL Editor. Safe to run again.
-- Nothing from anyone's contact list is saved: the numbers are only compared and forgotten.

create index if not exists private_info_phone_digits on public.private_info ((regexp_replace(coalesce(phone,''),'\D','','g')));
create index if not exists profiles_username_lower on public.profiles (lower(username));

-- 1) search by @username or name (max 30 people, exact username first)
drop function if exists public.find_people(text);
create function public.find_people(p_q text) returns setof uuid
language plpgsql security definer stable set search_path=public as $$
declare q text := lower(trim(both '@ ' from coalesce(p_q,'')));
begin
  q := replace(replace(q,'%',''),'_','');
  if auth.uid() is null or length(q) < 2 then return; end if;
  return query
    select p.id from public.profiles p
    where p.id <> auth.uid()
      and (lower(coalesce(p.username,'')) like q||'%' or lower(coalesce(p.name,'')) like '%'||q||'%')
      and not exists(select 1 from public.blocks b
                     where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
                        or (b.blocker_id = p.id and b.blocked_id = auth.uid()))
    order by (lower(coalesce(p.username,'')) = q) desc, p.name
    limit 30;
end $$;

-- 2) which of these phone numbers (digits with country code, max 500) are AzamanChat members?
drop function if exists public.find_by_phones(text[]);
create function public.find_by_phones(p_phones text[]) returns table(id uuid, ph text)
language plpgsql security definer stable set search_path=public as $$
begin
  if auth.uid() is null or p_phones is null or coalesce(array_length(p_phones,1),0) = 0 or array_length(p_phones,1) > 500 then
    return;
  end if;
  return query
    select pi.user_id, regexp_replace(coalesce(pi.phone,''),'\D','','g')
    from public.private_info pi
    where pi.user_id <> auth.uid()
      and regexp_replace(coalesce(pi.phone,''),'\D','','g') = any(p_phones)
      and not exists(select 1 from public.blocks b
                     where (b.blocker_id = auth.uid() and b.blocked_id = pi.user_id)
                        or (b.blocker_id = pi.user_id and b.blocked_id = auth.uid()))
    limit 500;
end $$;

revoke all on function public.find_people(text) from public, anon;
revoke all on function public.find_by_phones(text[]) from public, anon;
grant execute on function public.find_people(text) to authenticated;
grant execute on function public.find_by_phones(text[]) to authenticated;
