import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { StageView, type StageSong } from "@/components/stage-view";
import type { LyricsSection } from "@/types/song";

export default async function SetListStagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: list } = await supabase.from("set_lists").select("id, song_ids").eq("id", id).maybeSingle();
  if (!list) notFound();

  const { data: rows } = list.song_ids.length
    ? await supabase.from("songs").select("id, number, title, lyrics").in("id", list.song_ids)
    : { data: [] };
  const byId = new Map((rows ?? []).map((s) => [s.id, s]));
  const songs: StageSong[] = list.song_ids
    .map((sid) => byId.get(sid))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map((s) => ({ id: s.id, number: s.number, title: s.title, lyrics: s.lyrics as unknown as LyricsSection[] }));

  return <StageView songs={songs} exitHref={`/sets/${list.id}`} />;
}
