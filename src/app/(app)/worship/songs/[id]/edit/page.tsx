import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { canDeleteSong } from "@/lib/permissions";
import { SongForm } from "@/components/song-form";
import type { Song } from "@/types/song";

export default async function EditWorshipSongPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const [user, { data: song, error }, fieldDefs, { data: numberRows }, { count: recordingCount }] = await Promise.all([
    getSessionUser(),
    supabase.from("songs").select("*").eq("id", id).eq("collection", "worship").maybeSingle(),
    getFieldDefs(),
    supabase.from("songs").select("id, number, title").eq("collection", "worship").order("number"),
    supabase.from("song_attachments").select("id", { count: "exact", head: true }).eq("song_id", id),
  ]);

  if (error || !song) notFound();

  return (
    <SongForm
      initialSong={song as unknown as Song}
      initialFieldDefs={fieldDefs}
      closeHref={`/songs/${id}`}
      songNumbers={(numberRows ?? []).map((r) => ({ ...r, collection: "worship" as const }))}
      recordingCount={recordingCount ?? 0}
      canDelete={canDeleteSong(user, song as unknown as Song)}
    />
  );
}
