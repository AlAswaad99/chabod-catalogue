"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addSongs, emptyDeck, newSongEntry, todayIso } from "@/lib/slides/deck-model";
import type { DeckDoc } from "@/lib/slides/types";
import type { LyricsSection } from "@/types/song";
import type { Json } from "@/types/database";
import { alignedExtras, realignExtras, type SetListKind, type SongExtra } from "@/lib/set-lists";
import { saveDeck } from "./slide-decks";

// Set lists. Admins write any of them and leaders their own worship sessions
// (RLS); everyone signed in can read shared ones.

type Supabase = Awaited<ReturnType<typeof createClient>>;

function revalidateSetLists() {
  revalidatePath("/worship", "layout");
  revalidatePath("/admin/sets");
  revalidatePath("/sets", "layout");
}

// The first time a list is shared, marks it announced and asks the
// telegram-notify function to tell linked members. The conditional update
// makes sure that happens once, however often the list is re-shared or saved;
// a failed call clears the mark so the next save tries again.
async function announceIfFirstShare(supabase: Supabase, id: string): Promise<string | null> {
  const { data } = await supabase
    .from("set_lists")
    .update({ announced_at: new Date().toISOString() })
    .eq("id", id)
    .eq("kind", "choir") // Worship sessions are never announced.
    .eq("shared", true)
    .is("announced_at", null)
    .select("id");
  if (!data || data.length === 0) return null;

  const warning = await callNotify(supabase, id);
  if (warning) await supabase.from("set_lists").update({ announced_at: null }).eq("id", id);
  return warning;
}

async function callNotify(supabase: Supabase, id: string): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return "Shared, but the Telegram announcement couldn't be sent (no session).";
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/telegram-notify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      },
      body: JSON.stringify({ setListId: id }),
    });
    if (!res.ok) return `Shared, but the Telegram announcement failed (${res.status}).`;
  } catch {
    return "Shared, but the Telegram announcement couldn't be sent.";
  }
  return null;
}

export interface SaveSetListInput {
  id: string | null;
  /** New lists only; choir when omitted. */
  kind?: SetListKind;
  /** Key and note per song, aligned with songIds. */
  extras?: SongExtra[];
  title: string;
  /** yyyy-mm-dd or "". */
  serviceDate: string;
  /** Ignored for a list made from a slide deck: the deck sets its songs. */
  songIds: string[];
  shared: boolean;
  /** Worship sessions only: choir songs that link to it. Omit to leave as is. */
  linkedSongIds?: string[];
}

export async function saveSetList(
  input: SaveSetListInput,
): Promise<{ data: { id: string } | null; error: string | null; warning?: string | null }> {
  const supabase = await createClient();
  const extras = alignedExtras(input.extras, input.songIds.length);
  const row = {
    title: input.title.trim() || (input.kind === "worship" ? "Worship" : "Set list"),
    service_date: input.serviceDate || null,
    shared: input.shared,
    ...(input.kind === "worship" && input.linkedSongIds ? { linked_song_ids: [...new Set(input.linkedSongIds)] } : {}),
  };

  let id = input.id;
  if (id) {
    const { data: existing, error: readErr } = await supabase
      .from("set_lists")
      .select("deck_id, song_ids")
      .eq("id", id)
      .single();
    if (readErr || !existing) return { data: null, error: readErr?.message ?? "Set list not found." };
    // A deck sets its list's songs, so the keys and notes follow the deck's order.
    const songs = existing.deck_id
      ? { song_extras: realignExtras(input.songIds, extras, existing.song_ids) as unknown as Json }
      : { song_ids: input.songIds, song_extras: extras as unknown as Json };
    const { data: updated, error } = await supabase
      .from("set_lists")
      .update({ ...row, ...songs })
      .eq("id", id)
      .select("id");
    if (error) return { data: null, error: error.message };
    if (!updated?.length) return { data: null, error: "You can't change this set list." };
  } else {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("set_lists")
      .insert({
        ...row,
        kind: input.kind ?? "choir",
        song_ids: input.songIds,
        song_extras: extras as unknown as Json,
        created_by: user?.id ?? null,
      })
      .select("id")
      .single();
    if (error || !data) return { data: null, error: error?.message ?? "Couldn't save the set list." };
    id = data.id;
  }

  const warning = input.shared ? await announceIfFirstShare(supabase, id) : null;
  revalidateSetLists();
  return { data: { id }, error: null, warning };
}

export async function deleteSetList(id: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  // A delete the database doesn't allow removes no rows and raises no error.
  const { data, error } = await supabase.from("set_lists").delete().eq("id", id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can't delete this set list." };
  revalidateSetLists();
  return { error: null };
}

// The deck editor's "Share with members" switch: creates the deck's set list
// on first use, then shares or unshares it. Its songs follow the deck.
export async function setDeckShared(
  deckId: string,
  doc: Pick<DeckDoc, "title" | "date" | "songs">,
  shared: boolean,
): Promise<{ data: { id: string } | null; error: string | null; warning?: string | null }> {
  const supabase = await createClient();
  const fields = {
    title: doc.title.trim() || "Set list",
    service_date: doc.date || null,
    song_ids: doc.songs.map((s) => s.songId),
    shared,
  };
  const { data: existing } = await supabase
    .from("set_lists")
    .select("id, song_ids, song_extras")
    .eq("deck_id", deckId)
    .maybeSingle();

  let id: string;
  if (existing) {
    const song_extras = realignExtras(existing.song_ids, existing.song_extras, fields.song_ids) as unknown as Json;
    const { error } = await supabase.from("set_lists").update({ ...fields, song_extras }).eq("id", existing.id);
    if (error) return { data: null, error: error.message };
    id = existing.id;
  } else {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: worshipSongs } = await supabase
      .from("songs")
      .select("id")
      .in("id", fields.song_ids)
      .eq("collection", "worship")
      .limit(1);
    const { data, error } = await supabase
      .from("set_lists")
      .insert({ ...fields, kind: worshipSongs?.length ? "worship" : "choir", deck_id: deckId, created_by: user?.id ?? null })
      .select("id")
      .single();
    if (error || !data) return { data: null, error: error?.message ?? "Couldn't share the deck." };
    id = data.id;
  }

  const warning = shared ? await announceIfFirstShare(supabase, id) : null;
  revalidateSetLists();
  return { data: { id }, error: null, warning };
}

// "Make slides": a new deck with the list's songs, linked to the list from
// then on (so its song order follows the deck).
export async function makeSlidesForSetList(id: string): Promise<{ data: { deckId: string } | null; error: string | null }> {
  const supabase = await createClient();
  const { data: list, error } = await supabase
    .from("set_lists")
    .select("title, service_date, song_ids, deck_id, created_by")
    .eq("id", id)
    .single();
  if (error || !list) return { data: null, error: error?.message ?? "Set list not found." };
  if (list.deck_id) return { data: { deckId: list.deck_id }, error: null };

  const { data: songRows, error: songsErr } = await supabase
    .from("songs")
    .select("id, number, title, lyrics, updated_at")
    .in("id", list.song_ids.length ? list.song_ids : ["00000000-0000-0000-0000-000000000000"]);
  if (songsErr) return { data: null, error: songsErr.message };
  const byId = new Map((songRows ?? []).map((s) => [s.id, s]));
  const entries = list.song_ids
    .map((sid) => byId.get(sid))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map((s) => newSongEntry({ ...s, lyrics: s.lyrics as unknown as LyricsSection[] }));

  const doc = addSongs({ ...emptyDeck(), title: list.title, date: list.service_date ?? todayIso() }, entries);
  // The list's maker owns its deck, so a leader can edit slides an admin made for them.
  const { data: deck, error: deckErr } = await saveDeck(null, doc, list.created_by);
  if (deckErr || !deck) return { data: null, error: deckErr ?? "Couldn't create the deck." };

  const { error: linkErr } = await supabase.from("set_lists").update({ deck_id: deck.id }).eq("id", id);
  if (linkErr) return { data: null, error: linkErr.message };
  revalidateSetLists();
  return { data: { deckId: deck.id }, error: null };
}
