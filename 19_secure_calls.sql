-- OPTIONAL. Run in Supabase SQL editor, THEN set  const SIGPRIV=true  in index.html.
-- Makes call signalling private: only you can listen on your own call channel,
-- and only logged-in users can send signals. Strangers can no longer spy on or fake call signals.
-- Supabase dashboard: Realtime settings -> turn OFF "Allow public access".
create policy "listen own call channel" on realtime.messages for select to authenticated
  using (realtime.topic() = 'call:' || auth.uid()::text);
create policy "send call signals" on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'call:%');
