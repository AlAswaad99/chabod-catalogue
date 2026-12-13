import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { fieldsFor, isEmptyValue } from "@/lib/fields";
import type { Song } from "@/types/song";
import { alignedExtras, extraLine } from "@/lib/set-lists";

// GET /api/offline/songs: the choir catalogue (a few hundred songs) and the
// songs of shared sessions, with lyrics and details, saved on the device by OfflineSync so songs can be read
// with no connection. Any signed-in member.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const supabase = await createClient();
  const sharedLists = () =>
    supabase
      .from("set_lists")
      .select("id, kind, title, service_date, song_ids, song_extras, linked_song_ids")
      .eq("shared", true)
      .order("service_date", { ascending: false, nullsFirst: true });
  const [{ data, error }, fieldDefs, { data: recent }, { data: linking }] = await Promise.all([
    supabase.from("songs").select("id, collection, number, title, lyrics, metadata").order("number").limit(2000),
    getFieldDefs(),
    sharedLists().limit(20),
    // A linked session is saved however old it is.
    sharedLists().filter("linked_song_ids", "neq", "{}").limit(20),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const lists = [...new Map([...(recent ?? []), ...(linking ?? [])].map((l) => [l.id, l])).values()];
  const inSessions = new Set(lists.flatMap((l) => l.song_ids));
  const all = (data ?? []) as unknown as Pick<Song, "id" | "collection" | "number" | "title" | "lyrics" | "metadata">[];
  // Worship songs are saved only as part of a session.
  const rows = all.filter((s) => s.collection !== "worship" || inSessions.has(s.id));
  const songs = rows.map((s) => ({
    id: s.id,
    collection: s.collection,
    number: s.number,
    title: s.title,
    lyrics: s.lyrics,
    details: fieldsFor(fieldDefs, s.collection)
      .filter((d) => !isEmptyValue(s.metadata?.[d.id]))
      .map((d) => {
        const v = s.metadata[d.id];
        return { name: d.name, value: Array.isArray(v) ? v.join(", ") : String(v) };
      }),
  }));

  return NextResponse.json(
    {
      generatedAt: new Date().toISOString(),
      songs,
      setLists: lists.map((l) => ({
        id: l.id,
        kind: l.kind,
        title: l.title,
        serviceDate: l.service_date,
        songIds: l.song_ids,
        lines: alignedExtras(l.song_extras, l.song_ids.length).map(extraLine),
        linkedSongIds: l.linked_song_ids,
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
