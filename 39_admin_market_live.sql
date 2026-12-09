-- Run once in Supabase (SQL Editor). Admin panel: Market and Live tabs.
-- Fixes the Market list (it used a column that does not exist) and adds hide/show, seller ban, live stats and live history.

create or replace function public.admin_listings()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  perform _adm();
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select l.id, l.title, l.description, l.price, l.currency, l.category, l.city, l.image_url,
           l.status, l.created_at, l.seller_id,
           pr.name as seller, pr.username as seller_username,
           coalesce(pr.market_banned,false) as seller_banned
    from listings l left join profiles pr on pr.id = l.seller_id
    order by l.created_at desc limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.admin_listing_set(p_id text, p_status text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform _adm();
  if p_status not in ('active','hidden','sold') then raise exception 'bad status'; end if;
  update listings set status = p_status where id::text = p_id;
end $$;

create or replace function public.admin_market_stats()
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  perform _adm();
  return json_build_object(
    'listings',  (select count(*) from listings),
    'active',    (select count(*) from listings where status='active'),
    'hidden',    (select count(*) from listings where status='hidden'),
    'sold',      (select count(*) from listings where status='sold'),
    'products',  (select count(*) from market_products),
    'gifts',     (select count(*) from market_gifts),
    'gift_coins',(select coalesce(sum(amount),0) from market_gifts),
    'wallets',   (select count(*) from market_wallet),
    'coins_held',(select coalesce(sum(balance),0) from market_wallet),
    'sellers',   (select coalesce(jsonb_agg(s),'[]'::jsonb) from (
                    select pr.name, pr.username, count(*) as n
                    from listings l join profiles pr on pr.id = l.seller_id
                    group by pr.name, pr.username order by n desc limit 5) s));
end $$;

create or replace function public.admin_lives()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  perform _adm();
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select l.host_id, l.title, l.started_at, l.last_seen,
           pr.name as host, pr.username as host_username,
           coalesce(pr.live_banned,false) as host_banned,
           (select count(*) from live_viewers v
             where v.host_id = l.host_id and v.last_seen > now() - interval '45 seconds') as viewers
    from lives l left join profiles pr on pr.id = l.host_id
    order by l.started_at desc) x), '[]'::jsonb);
end $$;

create or replace function public.admin_live_history(p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  perform _adm();
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select h.id, h.host_id, h.duration_s, h.peak_viewers, h.total_viewers, h.gift_coins, h.created_at,
           pr.name as host, pr.username as host_username
    from live_history h left join profiles pr on pr.id = h.host_id
    order by h.created_at desc limit least(greatest(coalesce(p_limit,50),1),200)) x), '[]'::jsonb);
end $$;

-- A hidden item is not shown to other people, and its seller cannot show it again by themselves.
drop policy if exists listings_read on public.listings;
create policy listings_read on public.listings as permissive for select to authenticated
  using (status <> 'hidden' or seller_id = auth.uid() or is_admin());

drop policy if exists listings_update on public.listings;
create policy listings_update on public.listings as permissive for update to authenticated
  using (seller_id = auth.uid() and status <> 'hidden')
  with check (seller_id = auth.uid() and status <> 'hidden');

grant execute on function public.admin_listings() to authenticated;
grant execute on function public.admin_listing_set(text,text) to authenticated;
grant execute on function public.admin_market_stats() to authenticated;
grant execute on function public.admin_lives() to authenticated;
grant execute on function public.admin_live_history(integer) to authenticated;
notify pgrst, 'reload schema';
