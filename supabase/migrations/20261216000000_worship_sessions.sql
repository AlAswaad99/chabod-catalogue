-- Worship sessions (docs/features/worship-sessions.md, step 4): set lists of
-- kind 'worship', which leaders make and edit, with a key and note per song.

-- song_extras is [{ "key": "", "note": "" }], aligned with song_ids.
alter table public.set_lists
  add column kind text not null default 'choir' check (kind in ('choir', 'worship')),
  add column song_extras jsonb not null default '[]'::jsonb check (jsonb_typeof(song_extras) = 'array');

-- Leaders: their own sessions. Admins keep set_lists_admin_all, and shared
-- lists stay readable by everyone signed in.
create policy set_lists_leader_select on public.set_lists
  for select to authenticated
  using (public.jwt_role() = 'leader' and created_by = auth.uid());

create policy set_lists_leader_insert on public.set_lists
  for insert to authenticated
  with check (public.jwt_role() = 'leader' and kind = 'worship' and created_by = auth.uid());

create policy set_lists_leader_update on public.set_lists
  for update to authenticated
  using (public.jwt_role() = 'leader' and kind = 'worship' and created_by = auth.uid())
  with check (public.jwt_role() = 'leader' and kind = 'worship' and created_by = auth.uid());

create policy set_lists_leader_delete on public.set_lists
  for delete to authenticated
  using (public.jwt_role() = 'leader' and kind = 'worship' and created_by = auth.uid());
