import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { defaultFieldsInOrder, fieldsFor, isEmptyValue } from "@/lib/fields";
import { canEditSong } from "@/lib/permissions";
import { renderSongPdf } from "@/lib/export/song-pdf";
import { exportFileName } from "@/lib/export/song-text";
import type { Song } from "@/types/song";

// GET /api/songs/:id/pdf: a printable A4 lyric sheet, for whoever may edit the
// song. Details shown are the default fields, in their form order.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const supabase = await createClient();
  const [{ data, error }, fieldDefs] = await Promise.all([
    supabase.from("songs").select("*").eq("id", id).maybeSingle(),
    getFieldDefs(),
  ]);
  if (error || !data) {
    return NextResponse.json({ error: "Song not found." }, { status: 404 });
  }
  const song = data as unknown as Song;
  if (!canEditSong(user.role, song.collection)) {
    return NextResponse.json({ error: "You can't export this song." }, { status: 403 });
  }

  const details = defaultFieldsInOrder(fieldsFor(fieldDefs, song.collection))
    .filter((def) => !isEmptyValue(song.metadata?.[def.id]))
    .map((def) => {
      const v = song.metadata[def.id];
      return { name: def.name, value: Array.isArray(v) ? v.join(", ") : String(v) };
    });

  const link = `${new URL(request.url).origin}/songs/${song.id}`;
  const pdf = await renderSongPdf({ collection: song.collection, number: song.number, title: song.title, lyrics: song.lyrics, details, link });
  const filename = exportFileName(song, "pdf");

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="song-${song.number}.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
