-- 43_admin_new.sql : new admin tabs (Squad payments, Profile edits, Downloads). Run once in Supabase > SQL Editor.
-- Needs 41_squad.sql and 42_edit_profile.sql to have been run first.

-- ===== 1) logs =====
create table if not exists public.az_profile_changes(
  id bigserial primary key,
  user_id uuid not null,
  field text not null,            -- name | phone | email | dob
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);
create index if not exists az_profile_changes_time on public.az_profile_changes(created_at desc);
alter table public.az_profile_changes enable row level security;

create table if not exists public.az_downloads(
  id bigserial primary key,
  kind text not null,             -- apk | page
  country text,
  created_at timestamptz not null default now()
);
create index if not exists az_downloads_time on public.az_downloads(created_at desc);
alter table public.az_downloads enable row level security;

grant all on public.az_profile_changes, public.az_downloads to service_role;
grant usage, select on sequence public.az_profile_changes_id_seq, public.az_downloads_id_seq to service_role;

-- ===== 2) update_my_details now also writes the log (same rules as file 42) =====
create or replace function public.update_my_details(p_name text, p_phone text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  uid uuid := auth.uid();
  nm text := btrim(coalesce(p_name,''));
  dg text := regexp_replace(coalesce(p_phone,''),'\D','','g');
  cur_name text; chg timestamptz; cur_phone text; cur_digits text;
begin
  if uid is null then return 'login'; end if;

  if nm <> '' then
    select name, name_changed_at into cur_name, chg from public.profiles where id = uid;
    if nm is distinct from cur_name then
      if char_length(nm) < 2 or char_length(nm) > 60 then return 'name_len'; end if;
      if nm ~* '(https?://|www\.|@)' then return 'name_bad'; end if;
      if chg is not null and chg > now() - interval '7 days' then return 'name_wait'; end if;
      update public.profiles set name = nm, name_changed_at = now() where id = uid;
      insert into public.az_profile_changes(user_id, field, old_value, new_value) values (uid, 'name', cur_name, nm);
    end if;
  end if;

  if dg <> '' then
    select phone, regexp_replace(coalesce(phone,''),'\D','','g') into cur_phone, cur_digits from public.private_info where user_id = uid;
    if dg is distinct from coalesce(cur_digits,'') then
      if char_length(dg) < 8 or char_length(dg) > 15 then return 'phone_len'; end if;
      if exists (select 1 from public.private_info where user_id <> uid and regexp_replace(coalesce(phone,''),'\D','','g') = dg) then return 'phone_taken'; end if;
      update public.private_info set phone = '+' || dg, verify_requested_at = null where user_id = uid;
      update public.profiles set phone_verified = false where id = uid;
      insert into public.az_profile_changes(user_id, field, old_value, new_value) values (uid, 'phone', cur_phone, '+' || dg);
    end if;
  end if;
  return 'ok';
exception when others then
  return 'err:' || sqlerrm;
end $$;
revoke all on function public.update_my_details(text,text) from public, anon;
grant execute on function public.update_my_details(text,text) to authenticated;

-- the app tells us when email / date of birth were changed (only the person's own log, values for dob are never stored)
create or replace function public.log_my_change(p_field text, p_old text, p_new text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or p_field not in ('email','dob') then return; end if;
  insert into public.az_profile_changes(user_id, field, old_value, new_value)
  values (auth.uid(), p_field, case when p_field = 'dob' then null else left(p_old,120) end, case when p_field = 'dob' then '(changed)' else left(p_new,120) end);
end $$;
revoke all on function public.log_my_change(text,text,text) from public, anon;
grant execute on function public.log_my_change(text,text,text) to authenticated;

-- ===== 3) admin-only reports (each one checks is_admin() first) =====
create or replace function public.admin_squad_payments(p_limit int default 200)
returns table(ref text, user_id uuid, name text, username text, coins int, kobo bigint, created_at timestamptz)
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  return query
    select p.ref, p.user_id, pr.name, pr.username, p.coins, p.kobo, p.created_at
    from public.az_squad_payments p left join public.profiles pr on pr.id = p.user_id
    order by p.created_at desc limit greatest(1, least(p_limit, 1000));
end $$;

create or replace function public.admin_squad_summary()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  select jsonb_build_object(
    'today', jsonb_build_object('n', count(*) filter (where created_at >= date_trunc('day', now())), 'kobo', coalesce(sum(kobo) filter (where created_at >= date_trunc('day', now())),0), 'coins', coalesce(sum(coins) filter (where created_at >= date_trunc('day', now())),0)),
    'week',  jsonb_build_object('n', count(*) filter (where created_at >= now() - interval '7 days'), 'kobo', coalesce(sum(kobo) filter (where created_at >= now() - interval '7 days'),0), 'coins', coalesce(sum(coins) filter (where created_at >= now() - interval '7 days'),0)),
    'month', jsonb_build_object('n', count(*) filter (where created_at >= date_trunc('month', now())), 'kobo', coalesce(sum(kobo) filter (where created_at >= date_trunc('month', now())),0), 'coins', coalesce(sum(coins) filter (where created_at >= date_trunc('month', now())),0)),
    'all',   jsonb_build_object('n', count(*), 'kobo', coalesce(sum(kobo),0), 'coins', coalesce(sum(coins),0)))
  into r from public.az_squad_payments;
  return r;
end $$;

create or replace function public.admin_profile_changes(p_limit int default 200)
returns table(id bigint, user_id uuid, name text, username text, field text, old_value text, new_value text, created_at timestamptz)
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  return query
    select c.id, c.user_id, pr.name, pr.username, c.field, c.old_value, c.new_value, c.created_at
    from public.az_profile_changes c left join public.profiles pr on pr.id = c.user_id
    order by c.created_at desc limit greatest(1, least(p_limit, 1000));
end $$;

create or replace function public.admin_downloads(p_days int default 14)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; d int := greatest(1, least(p_days, 90));
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  select jsonb_build_object(
    'apk_all',  count(*) filter (where kind = 'apk'),
    'apk_today',count(*) filter (where kind = 'apk'  and created_at >= date_trunc('day', now())),
    'apk_week', count(*) filter (where kind = 'apk'  and created_at >= now() - interval '7 days'),
    'page_all', count(*) filter (where kind = 'page'),
    'page_week',count(*) filter (where kind = 'page' and created_at >= now() - interval '7 days'),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('d', to_char(x.day,'YYYY-MM-DD'), 'apk', x.apk, 'page', x.page) order by x.day)
                from (select date_trunc('day', created_at) as day, count(*) filter (where kind='apk') as apk, count(*) filter (where kind='page') as page
                      from public.az_downloads where created_at >= now() - make_interval(days => d) group by 1) x), '[]'::jsonb),
    'by_country', coalesce((select jsonb_agg(jsonb_build_object('country', y.c, 'n', y.n) order by y.n desc)
                from (select coalesce(nullif(country,''),'?') as c, count(*) as n from public.az_downloads where kind='apk' group by 1 order by 2 desc limit 10) y), '[]'::jsonb))
  into r from public.az_downloads;
  return r;
end $$;

revoke all on function public.admin_squad_payments(int), public.admin_squad_summary(), public.admin_profile_changes(int), public.admin_downloads(int) from public, anon;
grant execute on function public.admin_squad_payments(int), public.admin_squad_summary(), public.admin_profile_changes(int), public.admin_downloads(int) to authenticated;
notify pgrst, 'reload schema';
