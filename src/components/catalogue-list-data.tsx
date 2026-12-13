import { createClient } from "@/lib/supabase/server";
import { getFieldDefs } from "@/lib/data";
import { CatalogueList } from "@/components/catalogue-list";
import type { SearchableSong } from "@/lib/search/rank";
import type { LyricsSection, MemberRole, SongCollection, SongMetadata } from "@/types/song";

// Fetches the whole catalogue once, in the browse layout. That layout stays
// mounted while you move between the list and individual songs, so opening a
// song no longer re-queries (and re-ships) every song's lyrics. The list is
// searched in the browser, so typing never waits on a server round trip.
export async function CatalogueListData({ role }: { role: MemberRole | null }) {
  const supabase = await createClient();
  const [fieldDefs, { data, error }] = await Promise.all([
    getFieldDefs(),
    // Worship songs aren't listed here: they're reached through sessions.
    supabase.from("songs").select("id, collection, number, title, lyrics, metadata").eq("collection", "choir").order("number").limit(2000),
  ]);

  const songs: SearchableSong[] = (data ?? []).map((row) => ({
    id: row.id,
    collection: row.collection as SongCollection,
    number: row.number,
    title: row.title,
    lyrics: ((row.lyrics ?? []) as unknown as LyricsSection[]).map((s) => ({ text: s.text })),
    metadata: (row.metadata ?? {}) as unknown as SongMetadata,
  }));

  return <CatalogueList songs={songs} fieldDefs={fieldDefs} role={role} loadError={error?.message ?? null} />;
}
