-- AzamanChat v111: Live Market + Naira test gifts (TEST money only, no real payment)
-- Run once in Supabase: SQL Editor > New query > paste > Run

create table if not exists public.market_products(
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  price_naira integer not null check (price_naira >= 0 and price_naira <= 100000000),
  image_url text,
  created_at timestamptz not null default now()
);
create index if not exists market_products_new on public.market_products(created_at desc);
create index if not exists market_products_seller on public.market_products(seller_id);
alter table public.market_products enable row level security;
drop policy if exists mp_read on public.market_products;
create policy mp_read on public.market_products for select to authenticated using (true);
drop policy if exists mp_add on public.market_products;
create policy mp_add on public.market_products for insert to authenticated with check (seller_id = auth.uid());
drop policy if exists mp_del on public.market_products;
create policy mp_del on public.market_products for delete to authenticated using (seller_id = auth.uid());

-- test wallet: balance = test naira to spend (starts at 2000), earned = test naira received as gifts
create table if not exists public.market_wallet(
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 2000 check (balance >= 0),
  earned integer not null default 0
);
alter table public.market_wallet enable row level security;
drop policy if exists mw_read on public.market_wallet;
create policy mw_read on public.market_wallet for select to authenticated using (user_id = auth.uid());

create table if not exists public.market_gifts(
  id bigserial primary key,
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  amount integer not null,
  created_at timestamptz not null default now()
);
alter table public.market_gifts enable row level security;
drop policy if exists mg_read on public.market_gifts;
create policy mg_read on public.market_gifts for select to authenticated using (from_id = auth.uid() or to_id = auth.uid());

create or replace function public.market_my_wallet() returns json
language plpgsql security definer set search_path = public as $$
declare w public.market_wallet;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  insert into public.market_wallet(user_id) values (auth.uid()) on conflict do nothing;
  select * into w from public.market_wallet where user_id = auth.uid();
  return json_build_object('balance', w.balance, 'earned', w.earned);
end $$;

create or replace function public.market_send_gift(p_to uuid, p_kind text) returns json
language plpgsql security definer set search_path = public as $$
declare amt integer; w public.market_wallet;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if p_to is null or p_to = auth.uid() then raise exception 'You cannot gift yourself'; end if;
  amt := case p_kind when 'rose' then 50 when 'heart' then 100 when 'crown' then 500 else null end;
  if amt is null then raise exception 'Unknown gift'; end if;
  if not exists (select 1 from auth.users where id = p_to) then raise exception 'User not found'; end if;
  insert into public.market_wallet(user_id) values (auth.uid()) on conflict do nothing;
  insert into public.market_wallet(user_id) values (p_to) on conflict do nothing;
  update public.market_wallet set balance = balance - amt where user_id = auth.uid() and balance >= amt;
  if not found then raise exception 'Not enough test balance'; end if;
  update public.market_wallet set earned = earned + amt where user_id = p_to;
  insert into public.market_gifts(from_id, to_id, kind, amount) values (auth.uid(), p_to, p_kind, amt);
  select * into w from public.market_wallet where user_id = auth.uid();
  return json_build_object('balance', w.balance, 'sent', amt);
end $$;

revoke all on function public.market_my_wallet() from public, anon;
revoke all on function public.market_send_gift(uuid, text) from public, anon;
grant execute on function public.market_my_wallet() to authenticated;
grant execute on function public.market_send_gift(uuid, text) to authenticated;
