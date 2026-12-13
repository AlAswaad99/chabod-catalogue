-- Worship leaders and worship songs (docs/features/worship-sessions.md, step 1).
--
-- A 'leader' can do everything a member can, and manages worship songs. Songs
-- now belong to a collection ('choir' or 'worship'), each numbered from 1.

-- Any role on the phone list: may read the catalogue.
create or replace function public.is_listed()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.jwt_role() in ('admin', 'member', 'leader');
$$;

alter table public.allowed_users drop constraint allowed_users_role_check;
alter table public.allowed_users
  add constraint allowed_users_role_check check (role in ('admin', 'member', 'leader'));

alter table public.songs
  add column collection text not null default 'choir'
  check (collection in ('choir', 'worship'));

alter table public.songs drop constraint songs_number_key;
alter table public.songs add constraint songs_collection_number_key unique (collection, number);

-- Reading ---------------------------------------------------------------------

alter policy songs_select on public.songs using (public.is_listed());
alter policy metadata_field_definitions_select on public.metadata_field_definitions using (public.is_listed());
alter policy song_attachments_select on public.song_attachments using (public.is_listed());
alter policy song_audio_select on storage.objects using (bucket_id = 'song-audio' and public.is_listed());
alter policy set_lists_member_select on public.set_lists using (shared and public.is_listed());

-- Leaders: worship songs ------------------------------------------------------

create policy songs_leader_insert on public.songs
  for insert to authenticated
  with check (public.jwt_role() = 'leader' and collection = 'worship' and created_by = auth.uid());

create policy songs_leader_update on public.songs
  for update to authenticated
  using (public.jwt_role() = 'leader' and collection = 'worship')
  with check (public.jwt_role() = 'leader' and collection = 'worship');

create policy songs_leader_delete on public.songs
  for delete to authenticated
  using (public.jwt_role() = 'leader' and collection = 'worship' and created_by = auth.uid());

-- Policies can't compare old and new values: without this a leader could claim
-- another leader's song (and then delete it) or renumber it.
create or replace function public.songs_leader_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.jwt_role() = 'leader' then
    if new.number is distinct from old.number then
      raise exception 'Only an admin can change a song number.';
    end if;
    if new.created_by is distinct from old.created_by then
      raise exception 'Who added a song can''t be changed.';
    end if;
  end if;
  return new;
end;
$$;

create trigger songs_leader_guard_trigger
  before update on public.songs
  for each row execute function public.songs_leader_guard();

-- Leaders: recordings of worship songs ----------------------------------------

create policy song_attachments_leader_all on public.song_attachments
  for all to authenticated
  using (
    public.jwt_role() = 'leader'
    and exists (select 1 from public.songs s where s.id = song_id and s.collection = 'worship')
  )
  with check (
    public.jwt_role() = 'leader'
    and exists (select 1 from public.songs s where s.id = song_id and s.collection = 'worship')
  );

-- Recording paths start with the song id.
create policy song_audio_leader_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'song-audio'
    and public.jwt_role() = 'leader'
    and exists (
      select 1 from public.songs s
      where s.id::text = (storage.foldername(objects.name))[1] and s.collection = 'worship'
    )
  );

-- "Not a choir song" rather than "a worship song": a deleted song's files are
-- removed after its row is gone.
create policy song_audio_leader_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'song-audio'
    and public.jwt_role() = 'leader'
    and not exists (
      select 1 from public.songs s
      where s.id::text = (storage.foldername(objects.name))[1] and s.collection = 'choir'
    )
  );

-- Numbering works inside one collection ---------------------------------------

create or replace function public.set_song_number(p_song_id uuid, p_new_number integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_collection text;
  v_old_number integer;
  v_other_id uuid;
  v_other_title text;
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'Admin access required.';
  end if;

  if p_new_number is null or p_new_number < 1 or p_new_number > 9999 then
    raise exception 'Song number must be between 1 and 9999.';
  end if;

  select collection into v_collection from public.songs where id = p_song_id;
  if not found then
    raise exception 'Song not found.';
  end if;

  -- Lock both rows in a stable order (by id) so two admins swapping the same
  -- pair at once can't deadlock.
  perform 1
    from public.songs
    where id = p_song_id or (collection = v_collection and number = p_new_number)
    order by id
    for update;

  select number into v_old_number from public.songs where id = p_song_id;

  if v_old_number = p_new_number then
    return jsonb_build_object('number', v_old_number, 'swapped', null);
  end if;

  select id, title into v_other_id, v_other_title
    from public.songs
    where collection = v_collection and number = p_new_number;

  if v_other_id is not null then
    -- Park this song on a negative number, hand its old number to the other
    -- song, then take the target number.
    update public.songs set number = -p_new_number where id = p_song_id;
    update public.songs set number = v_old_number where id = v_other_id;
  end if;

  update public.songs set number = p_new_number where id = p_song_id;

  -- The sequence only backs choir numbers.
  if v_collection = 'choir' then
    perform setval(
      'public.song_number_seq',
      greatest((select last_value from public.song_number_seq), p_new_number)
    );
  end if;

  return jsonb_build_object(
    'number', p_new_number,
    'swapped',
    case
      when v_other_id is null then null
      else jsonb_build_object('id', v_other_id, 'title', v_other_title, 'number', v_old_number)
    end
  );
end;
$$;

-- Bulk renumber stays a choir tool.
create or replace function public.shift_song_numbers(p_from integer, p_to integer, p_delta integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clash_number integer;
  v_clash_title text;
  v_moved integer;
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'Admin access required.';
  end if;

  if p_from is null or p_to is null or p_delta is null or p_from < 1 or p_to > 9999 or p_to < p_from then
    raise exception 'Pick a range of song numbers between 1 and 9999.';
  end if;

  if p_delta = 0 then
    return jsonb_build_object('moved', 0);
  end if;

  if p_from + p_delta < 1 or p_to + p_delta > 9999 then
    raise exception 'The moved numbers must stay between 1 and 9999.';
  end if;

  lock table public.songs in exclusive mode;

  select number, title into v_clash_number, v_clash_title
    from public.songs
    where collection = 'choir'
      and number between p_from + p_delta and p_to + p_delta
      and number not between p_from and p_to
    order by number
    limit 1;

  if v_clash_number is not null then
    raise exception 'No. % is already used by “%”, which isn''t in the range being moved. Move it first, or choose a different range.',
      v_clash_number, v_clash_title;
  end if;

  update public.songs set number = -number
    where collection = 'choir' and number between p_from and p_to;
  get diagnostics v_moved = row_count;

  update public.songs set number = -number + p_delta
    where collection = 'choir' and number between -p_to and -p_from;

  perform setval(
    'public.song_number_seq',
    greatest(
      (select last_value from public.song_number_seq),
      coalesce((select max(number) from public.songs where collection = 'choir'), 1)
    )
  );

  return jsonb_build_object('moved', v_moved);
end;
$$;
