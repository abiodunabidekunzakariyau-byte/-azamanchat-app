-- AzamanChat v100: edit a sent text message. Run once in Supabase > SQL editor.
alter table public.messages add column if not exists edited_at timestamptz;

create or replace function public.edit_message(mid text, new_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not logged in';
  end if;
  new_body := btrim(coalesce(new_body, ''));
  if new_body = '' or length(new_body) > 4000 then
    raise exception 'Invalid message';
  end if;
  update public.messages
     set body = new_body, edited_at = now()
   where id::text = mid
     and sender_id = auth.uid()
     and coalesce(deleted_for_all, false) = false
     and coalesce(view_once, false) = false
     and (media_type is null or media_type = '' or media_type = 'text')
     and coalesce(body, '') not like '[[%';
  if not found then
    raise exception 'You can only edit your own text messages';
  end if;
end;
$$;

grant execute on function public.edit_message(text, text) to authenticated;
