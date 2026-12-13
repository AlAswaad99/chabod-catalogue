import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getFieldDefs } from "@/lib/data";
import { sectionFirstLines, type CatalogueSong } from "./match";
import type { LyricsSection, SongCollection } from "@/types/song";

// Every song of both collections: its number and title (to name number
// clashes) and the first line of each section (to spot a pasted song that's
// already here).
export async function loadImportData() {
  const supabase = await createClient();
  const [fieldDefs, { data: rows }] = await Promise.all([
    getFieldDefs(),
    supabase.from("songs").select("id, collection, number, title, lyrics").order("number").limit(2000),
  ]);
  const catalogue: CatalogueSong[] = (rows ?? []).map((r) => ({
    id: r.id,
    collection: r.collection as SongCollection,
    number: r.number,
    title: r.title,
    firstLines: sectionFirstLines((r.lyrics ?? []) as unknown as LyricsSection[]),
  }));
  return { fieldDefs, catalogue };
}
