"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addSongs, emptyDeck, newSongEntry, todayIso } from "@/lib/slides/deck-model";
import type { DeckDoc } from "@/lib/slides/types";
import type { LyricsSection } from "@/types/song";
import { saveDeck } from "./slide-decks";

// Set lists (migration 20261208000000). Writes are admin-only by RLS; members
// can read shared lists.

type Supabase = Awaited<ReturnType<typeof createClient>>;

function revalidateSetLists() {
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
  title: string;
  /** yyyy-mm-dd or "". */
  serviceDate: string;
  /** Ignored for a list made from a slide deck: the deck sets its songs. */
  songIds: string[];
  shared: boolean;
}

export async function saveSetList(
  input: SaveSetListInput,
): Promise<{ data: { id: string } | null; error: string | null; warning?: string | null }> {
  const supabase = await createClient();
  const row = {
    title: input.title.trim() || "Set list",
    service_date: input.serviceDate || null,
    shared: input.shared,
  };

  let id = input.id;
  if (id) {
    const { data: existing, error: readErr } = await supabase.from("set_lists").select("deck_id").eq("id", id).single();
    if (readErr || !existing) return { data: null, error: readErr?.message ?? "Set list not found." };
    const { error } = await supabase
      .from("set_lists")
      .update(existing.deck_id ? row : { ...row, song_ids: input.songIds })
      .eq("id", id);
    if (error) return { data: null, error: error.message };
  } else {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("set_lists")
      .insert({ ...row, song_ids: input.songIds, created_by: user?.id ?? null })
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
  const { error } = await supabase.from("set_lists").delete().eq("id", id);
  if (!error) revalidateSetLists();
  return { error: error?.message ?? null };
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
  const { data: existing } = await supabase.from("set_lists").select("id").eq("deck_id", deckId).maybeSingle();

  let id: string;
  if (existing) {
    const { error } = await supabase.from("set_lists").update(fields).eq("id", existing.id);
    if (error) return { data: null, error: error.message };
    id = existing.id;
  } else {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("set_lists")
      .insert({ ...fields, deck_id: deckId, created_by: user?.id ?? null })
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
    .select("title, service_date, song_ids, deck_id")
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
  const { data: deck, error: deckErr } = await saveDeck(null, doc);
  if (deckErr || !deck) return { data: null, error: deckErr ?? "Couldn't create the deck." };

  const { error: linkErr } = await supabase.from("set_lists").update({ deck_id: deck.id }).eq("id", id);
  if (linkErr) return { data: null, error: linkErr.message };
  revalidateSetLists();
  return { data: { deckId: deck.id }, error: null };
}
