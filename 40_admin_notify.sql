-- Run once in Supabase (SQL Editor). Lets the admin panel save notices straight in the database,
-- so notices work even when the Cloudflare worker has a problem.
create or replace function public.admin_notify(p_users uuid[], p_all boolean, p_title text, p_body text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  t text := left(trim(coalesce(p_title,'')), 80);
  b text := left(trim(coalesce(p_body,'')), 500);
  me uuid := auth.uid();
  n integer;
begin
  perform _adm();
  if t = '' and b = '' then raise exception 'Write a title or a message'; end if;
  if t = '' then t := 'AzamanChat'; end if;
  if b = '' then b := t; end if;
  if coalesce(p_all,false) then
    insert into az_notices(user_id, title, body, sent_by)
      select id, t, b, me from profiles;
  else
    if p_users is null or coalesce(array_length(p_users,1),0) = 0 then
      raise exception 'Pick at least one user';
    end if;
    insert into az_notices(user_id, title, body, sent_by)
      select id, t, b, me from profiles where id = any(p_users);
  end if;
  get diagnostics n = row_count;
  return jsonb_build_object('saved', n);
end $$;

grant execute on function public.admin_notify(uuid[], boolean, text, text) to authenticated;
notify pgrst, 'reload schema';
