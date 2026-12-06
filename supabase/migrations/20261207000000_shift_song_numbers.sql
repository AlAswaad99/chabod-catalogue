-- Bulk renumber: move every song numbered p_from..p_to by p_delta in one go,
-- e.g. "make room at No. 21 for 3 songs" moves 21..28 to 24..31.
--
-- songs_number_key is not deferrable, so the range is first parked on
-- negative numbers and then moved to its final numbers; no two rows ever share
-- a number. Refuses (naming the song) if a target number belongs to a song
-- outside the range. The table is locked for writes for the few milliseconds
-- this takes, so a song added or renumbered at the same moment can't clash.
--
-- SECURITY DEFINER for the same reasons as set_song_number: the lock and
-- advancing song_number_seq need more than the `authenticated` role has. The
-- admin check is explicit.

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
    where number between p_from + p_delta and p_to + p_delta
      and number not between p_from and p_to
    order by number
    limit 1;

  if v_clash_number is not null then
    raise exception 'No. % is already used by “%”, which isn''t in the range being moved. Move it first, or choose a different range.',
      v_clash_number, v_clash_title;
  end if;

  update public.songs set number = -number where number between p_from and p_to;
  get diagnostics v_moved = row_count;

  update public.songs set number = -number + p_delta where number between -p_to and -p_from;

  perform setval(
    'public.song_number_seq',
    greatest((select last_value from public.song_number_seq), coalesce((select max(number) from public.songs), 1))
  );

  return jsonb_build_object('moved', v_moved);
end;
$$;

revoke all on function public.shift_song_numbers(integer, integer, integer) from public, anon;
grant execute on function public.shift_song_numbers(integer, integer, integer) to authenticated;
