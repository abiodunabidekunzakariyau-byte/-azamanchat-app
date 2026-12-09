-- 34: Alert when someone shares your photo / video / post. Run once in Supabase -> SQL Editor. Safe to run again.
-- (Run 31_like_alerts.sql first if you have not: it adds the like alerts and the columns used here.)
alter table public.notifications add column if not exists media text;
alter table public.notifications add column if not exists post_id bigint;

do $$ declare c record; begin
  for c in select conname from pg_constraint
           where conrelid='public.notifications'::regclass and contype='c'
             and pg_get_constraintdef(oid) ilike '%type%' loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
end $$;

create table if not exists public.post_shares(
  id bigserial primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists post_shares_post on public.post_shares(post_id);
alter table public.post_shares enable row level security;
drop policy if exists ps_add on public.post_shares;
create policy ps_add on public.post_shares for insert to authenticated with check (user_id = auth.uid());
drop policy if exists ps_read on public.post_shares;
create policy ps_read on public.post_shares for select to authenticated using (user_id = auth.uid());

create or replace function public.notify_post_share() returns trigger
language plpgsql security definer set search_path=public as $$
declare o uuid; m text;
begin
  begin
    select p.user_id, case when p.media_type='video' then 'video' when p.media_type='image' then 'photo' else 'post' end
      into o, m from public.posts p where p.id = new.post_id;
    if o is null or o = new.user_id then return new; end if;
    if exists (select 1 from public.notifications n
               where n.user_id=o and n.from_id=new.user_id and n.type='share' and n.post_id=new.post_id
                 and n.created_at > now() - interval '1 hour') then
      return new;  -- same person sharing the same post again within an hour: no second alert
    end if;
    insert into public.notifications(user_id, from_id, type, media, post_id)
    values (o, new.user_id, 'share', m, new.post_id);
  exception when others then
    null;  -- never block a share because of an alert problem
  end;
  return new;
end $$;

drop trigger if exists post_share_alert on public.post_shares;
create trigger post_share_alert after insert on public.post_shares
  for each row execute function public.notify_post_share();
