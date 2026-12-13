import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getFieldDefs } from "@/lib/data";
import type { EditorSong } from "@/lib/slides/load";
import type { SetListKind } from "@/lib/set-lists";
import type { LyricsSection, SongCollection, SongMetadata } from "@/types/song";

// The songs a set list can pick from: choir lists take choir songs, worship
// sessions take both (worship first).
export async function loadSetListSongs(kind: SetListKind): Promise<EditorSong[]> {
  const supabase = await createClient();
  let query = supabase
    .from("songs")
    .select("id, collection, number, title, lyrics, metadata, updated_at")
    .order("collection", { ascending: false })
    .order("number");
  if (kind === "choir") query = query.eq("collection", "choir");
  const [{ data }, fieldDefs] = await Promise.all([query, getFieldDefs()]);
  const keyId = fieldDefs.find((f) => f.name.toLowerCase() === "key")?.id;

  return (data ?? []).map((s) => {
    const raw = keyId ? (s.metadata as unknown as SongMetadata | null)?.[keyId] : undefined;
    return {
      id: s.id,
      collection: s.collection as SongCollection,
      number: s.number,
      title: s.title,
      lyrics: s.lyrics as unknown as LyricsSection[],
      updated_at: s.updated_at,
      key: Array.isArray(raw) ? raw.join(", ") : raw ? String(raw) : undefined,
    };
  });
}
