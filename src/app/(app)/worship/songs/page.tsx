import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { WorshipSongs } from "@/components/worship-songs";
import type { SearchableSong } from "@/lib/search/rank";
import type { LyricsSection, SongMetadata } from "@/types/song";

// The worship songs, for the people who manage them. They stay out of the
// catalogue: everyone else reaches them through a session.
export default async function WorshipSongsPage() {
  const supabase = await createClient();
  const [user, fieldDefs, { data, error }] = await Promise.all([
    getSessionUser(),
    getFieldDefs(),
    supabase.from("songs").select("id, number, title, lyrics, metadata").eq("collection", "worship").order("number").limit(2000),
  ]);
  const songs: SearchableSong[] = (data ?? []).map((row) => ({
    id: row.id,
    collection: "worship",
    number: row.number,
    title: row.title,
    lyrics: ((row.lyrics ?? []) as unknown as LyricsSection[]).map((s) => ({ text: s.text })),
    metadata: (row.metadata ?? {}) as unknown as SongMetadata,
  }));

  return (
    <WorshipSongs
      songs={songs}
      fieldDefs={fieldDefs}
      addHref={user?.isAdmin ? "/admin/songs/new?collection=worship" : "/worship/songs/new"}
      loadError={error?.message ?? null}
    />
  );
}
