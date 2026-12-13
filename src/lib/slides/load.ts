import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { LyricsSection, SongCollection } from "@/types/song";
import type { DeckStyle } from "./types";
import { loadSetListSongs } from "@/lib/session-songs";
import type { SetListKind } from "@/lib/set-lists";

export interface EditorSong {
  id: string;
  /** Choir when omitted. */
  collection?: SongCollection;
  /** The song's own Key detail, to start a session entry with. */
  key?: string;
  number: number;
  title: string;
  lyrics: LyricsSection[];
  updated_at: string;
}

// Everything the deck editor needs besides the deck itself: the catalogue (for
// the song picker and "this song changed" checks) and signed preview URLs for
// any background images in use. A worship session's deck draws on both
// collections.
export async function loadEditorData(styles: (DeckStyle | null)[], kind: SetListKind = "choir") {
  const supabase = await createClient();
  const songs = await loadSetListSongs(kind);

  const paths = [...new Set(styles.map((s) => s?.backgroundImagePath).filter(Boolean) as string[])];
  const backgroundUrls: Record<string, string> = {};
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage.from("slide-assets").createSignedUrls(paths, 60 * 60 * 6);
    for (const s of signed ?? []) if (s.path && s.signedUrl) backgroundUrls[s.path] = s.signedUrl;
  }
  return { songs, backgroundUrls };
}
