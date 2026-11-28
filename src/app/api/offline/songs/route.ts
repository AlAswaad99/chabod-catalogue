import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { isEmptyValue } from "@/lib/fields";
import type { Song } from "@/types/song";

// GET /api/offline/songs: the whole catalogue (a few hundred songs) with
// lyrics and details, saved on the device by OfflineSync so songs can be read
// with no connection. Any signed-in member.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const supabase = await createClient();
  const [{ data, error }, fieldDefs] = await Promise.all([
    supabase.from("songs").select("id, number, title, lyrics, metadata").order("number").limit(2000),
    getFieldDefs(),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const songs = ((data ?? []) as unknown as Pick<Song, "id" | "number" | "title" | "lyrics" | "metadata">[]).map((s) => ({
    id: s.id,
    number: s.number,
    title: s.title,
    lyrics: s.lyrics,
    details: fieldDefs
      .filter((d) => !isEmptyValue(s.metadata?.[d.id]))
      .map((d) => {
        const v = s.metadata[d.id];
        return { name: d.name, value: Array.isArray(v) ? v.join(", ") : String(v) };
      }),
  }));

  return NextResponse.json(
    { generatedAt: new Date().toISOString(), songs },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
