-- Slides for leaders (docs/features/worship-sessions.md, step 5): their own
-- decks, and read access to the looks those decks use.

create policy slide_decks_leader_all on public.slide_decks
  for all to authenticated
  using (public.jwt_role() = 'leader' and created_by = auth.uid())
  with check (public.jwt_role() = 'leader' and created_by = auth.uid());

create policy app_settings_leader_select on public.app_settings
  for select to authenticated
  using (public.jwt_role() = 'leader');

create policy slide_assets_leader_select on storage.objects
  for select to authenticated
  using (bucket_id = 'slide-assets' and public.jwt_role() = 'leader');

-- A leader's session follows only a deck of their own.
create function public.set_lists_leader_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.deck_id is not distinct from old.deck_id then
      return new;
    end if;
  end if;
  if public.jwt_role() = 'leader' and new.deck_id is not null and not exists (
    select 1 from public.slide_decks d where d.id = new.deck_id and d.created_by = auth.uid()
  ) then
    raise exception 'You can only link your own slides.';
  end if;
  return new;
end;
$$;

create trigger set_lists_leader_guard
  before insert or update on public.set_lists
  for each row execute function public.set_lists_leader_guard();
