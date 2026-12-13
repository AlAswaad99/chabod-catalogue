"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { realignExtras } from "@/lib/set-lists";
import type { Json } from "@/types/database";
import { withStyleDefaults, type DeckDoc, type DeckStyle } from "@/lib/slides/types";

// Saved slide decks and the slide "house style". Admins work with all of it;
// leaders with their own decks, reading the house style (RLS).

const HOUSE_STYLE_KEY = "slide_house_style";

export interface DeckSummary {
  id: string;
  title: string;
  service_date: string | null;
  updated_at: string;
  songCount: number;
}

export async function saveDeck(
  id: string | null,
  doc: DeckDoc,
  /** A new deck's owner, when it isn't whoever is saving it. */
  ownerId?: string | null,
): Promise<{ data: { id: string } | null; error: string | null }> {
  const supabase = await createClient();
  const row = {
    title: doc.title.trim() || "Untitled deck",
    service_date: doc.date || null,
    doc: doc as unknown as Json,
  };

  if (id) {
    const { error } = await supabase.from("slide_decks").update(row).eq("id", id);
    if (error) return { data: null, error: error.message };
    // A set list made from this deck follows its title, date and song order,
    // and each song keeps its key and note.
    const songIds = doc.songs.map((s) => s.songId);
    const { data: linked } = await supabase.from("set_lists").select("song_ids, song_extras").eq("deck_id", id).maybeSingle();
    const { data: synced } = linked
      ? await supabase
          .from("set_lists")
          .update({
            title: row.title,
            service_date: row.service_date,
            song_ids: songIds,
            song_extras: realignExtras(linked.song_ids, linked.song_extras, songIds) as unknown as Json,
          })
          .eq("deck_id", id)
          .select("id")
      : { data: null };
    if (synced?.length) {
      revalidatePath("/admin/sets");
      revalidatePath("/sets", "layout");
    }
    revalidatePath("/admin/slides");
    return { data: { id }, error: null };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("slide_decks")
    .insert({ ...row, created_by: ownerId ?? user?.id ?? null })
    .select("id")
    .single();
  if (error || !data) return { data: null, error: error?.message ?? "Couldn't save the deck." };
  revalidatePath("/admin/slides");
  return { data: { id: data.id }, error: null };
}

export async function duplicateDeck(id: string): Promise<{ data: { id: string } | null; error: string | null }> {
  const supabase = await createClient();
  const { data: source, error } = await supabase.from("slide_decks").select("title, doc").eq("id", id).single();
  if (error || !source) return { data: null, error: error?.message ?? "Deck not found." };

  const doc = source.doc as unknown as DeckDoc;
  const copy: DeckDoc = { ...doc, title: `${doc.title || source.title} (copy)` };
  return saveDeck(null, copy);
}

export async function deleteDeck(id: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase.from("slide_decks").delete().eq("id", id);
  if (!error) revalidatePath("/admin/slides");
  return { error: error?.message ?? null };
}

export async function getHouseStyle(): Promise<DeckStyle> {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", HOUSE_STYLE_KEY).maybeSingle();
  return withStyleDefaults((data?.value as Partial<DeckStyle> | undefined) ?? null);
}

export async function saveHouseStyle(style: DeckStyle): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .upsert({ key: HOUSE_STYLE_KEY, value: style as unknown as Json });
  if (!error) revalidatePath("/admin/slides");
  return { error: error?.message ?? null };
}
