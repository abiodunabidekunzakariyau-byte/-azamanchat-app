-- 30: background (cover) photo on profiles. Run once in Supabase -> SQL Editor. Safe to run again.
alter table public.profiles add column if not exists cover_url text;
