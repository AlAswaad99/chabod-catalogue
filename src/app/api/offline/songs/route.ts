import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { fieldsFor, isEmptyValue } from "@/lib/fields";
import type { Song } from "@/types/song";
import { alignedExtras, extraLine } from "@/lib/set-lists";

// GET /api/offline/songs: the whole catalogue (a few hundred songs) with
// lyrics and details, saved on the device by OfflineSync so songs can be read
// with no connection. Any signed-in member.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const supabase = await createClient();
  const [{ data, error }, fieldDefs, { data: lists }] = await Promise.all([
    supabase.from("songs").select("id, collection, number, title, lyrics, metadata").order("number").limit(2000),
    getFieldDefs(),
    supabase
      .from("set_lists")
      .select("id, kind, title, service_date, song_ids, song_extras")
      .eq("shared", true)
      .order("service_date", { ascending: false, nullsFirst: true })
      .limit(20),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data ?? []) as unknown as Pick<Song, "id" | "collection" | "number" | "title" | "lyrics" | "metadata">[];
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
      setLists: (lists ?? []).map((l) => ({
        id: l.id,
        kind: l.kind,
        title: l.title,
        serviceDate: l.service_date,
        songIds: l.song_ids,
        lines: alignedExtras(l.song_extras, l.song_ids.length).map(extraLine),
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
