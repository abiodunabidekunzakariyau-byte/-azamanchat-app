-- 41_squad.sql : Squad coin payments. Run once in Supabase > SQL Editor.
-- Keeps a list of paid Squad references so the same payment can never add coins twice
-- (even if the app, the webhook and a retry all arrive at the same time).
create table if not exists public.az_squad_payments(
  ref text primary key,
  user_id uuid not null,
  coins int not null,
  kobo bigint not null,
  created_at timestamptz not null default now()
);
alter table public.az_squad_payments enable row level security;

create or replace function public.squad_credit(p_user uuid, p_ref text, p_coins int, p_kobo bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  insert into public.az_squad_payments(ref,user_id,coins,kobo) values(p_ref,p_user,p_coins,p_kobo) on conflict(ref) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;   -- already paid before: add nothing
  -- the same coin-adding function the app already uses
  execute format('select public.credit_paid_coins(p_user=>%L, p_ref=>%L, p_coins=>%L, p_kobo=>%L)', p_user, p_ref, p_coins, p_kobo);
  return true;
end $$;

revoke all on function public.squad_credit(uuid,text,int,bigint) from public, anon, authenticated;
grant execute on function public.squad_credit(uuid,text,int,bigint) to service_role;
grant all on public.az_squad_payments to service_role;
notify pgrst, 'reload schema';
