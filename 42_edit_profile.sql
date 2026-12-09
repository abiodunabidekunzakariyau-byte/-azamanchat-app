-- 42_edit_profile.sql : lets people change their name and phone number from Edit profile. Run once in Supabase > SQL Editor.
-- (Email changes use Supabase login directly, date of birth uses the existing change_dob.)
alter table public.profiles add column if not exists name_changed_at timestamptz;

create or replace function public.update_my_details(p_name text, p_phone text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  uid uuid := auth.uid();
  nm text := btrim(coalesce(p_name,''));
  dg text := regexp_replace(coalesce(p_phone,''),'\D','','g');
  cur_name text; chg timestamptz; cur_digits text;
begin
  if uid is null then return 'login'; end if;

  if nm <> '' then
    select name, name_changed_at into cur_name, chg from public.profiles where id = uid;
    if nm is distinct from cur_name then
      if char_length(nm) < 2 or char_length(nm) > 60 then return 'name_len'; end if;
      if nm ~* '(https?://|www\.|@)' then return 'name_bad'; end if;
      if chg is not null and chg > now() - interval '7 days' then return 'name_wait'; end if;
      update public.profiles set name = nm, name_changed_at = now() where id = uid;
    end if;
  end if;

  if dg <> '' then
    select regexp_replace(coalesce(phone,''),'\D','','g') into cur_digits from public.private_info where user_id = uid;
    if dg is distinct from coalesce(cur_digits,'') then
      if char_length(dg) < 8 or char_length(dg) > 15 then return 'phone_len'; end if;
      if exists (select 1 from public.private_info where user_id <> uid and regexp_replace(coalesce(phone,''),'\D','','g') = dg) then return 'phone_taken'; end if;
      update public.private_info set phone = '+' || dg, verify_requested_at = null where user_id = uid;
      update public.profiles set phone_verified = false where id = uid;
    end if;
  end if;
  return 'ok';
exception when others then
  return 'err:' || sqlerrm;
end $$;

revoke all on function public.update_my_details(text,text) from public, anon;
grant execute on function public.update_my_details(text,text) to authenticated;
notify pgrst, 'reload schema';
