-- 31: Alerts when someone likes your photo / video. Run once in Supabase -> SQL Editor. Safe to run again.
alter table public.notifications add column if not exists media text;
alter table public.notifications add column if not exists post_id bigint;

-- allow the new alert type "like" (removes an old type check, if there is one)
do $$ declare c record; begin
  for c in select conname from pg_constraint
           where conrelid='public.notifications'::regclass and contype='c'
             and pg_get_constraintdef(oid) ilike '%type%' loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
end $$;

create or replace function public.notify_post_like() returns trigger
language plpgsql security definer set search_path=public as $$
declare o uuid; m text;
begin
  begin
    select p.user_id, case when p.media_type='video' then 'video' when p.media_type='image' then 'photo' else 'post' end
      into o, m from public.posts p where p.id = new.post_id;
    if o is null or o = new.user_id then return new; end if;
    if exists (select 1 from public.notifications n
               where n.user_id=o and n.from_id=new.user_id and n.type='like' and n.post_id=new.post_id) then
      return new;  -- same person liking the same post again: no second alert
    end if;
    insert into public.notifications(user_id, from_id, type, media, post_id)
    values (o, new.user_id, 'like', m, new.post_id);
  exception when others then
    null;  -- never block a like because of an alert problem
  end;
  return new;
end $$;

drop trigger if exists post_like_alert on public.post_likes;
create trigger post_like_alert after insert on public.post_likes
  for each row execute function public.notify_post_like();
