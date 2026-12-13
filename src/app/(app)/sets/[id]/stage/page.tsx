import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { StageView, type StageSong } from "@/components/stage-view";
import { alignedExtras, extraLine } from "@/lib/set-lists";
import type { LyricsSection, SongCollection } from "@/types/song";

export default async function SetListStagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: list } = await supabase.from("set_lists").select("id, song_ids, song_extras").eq("id", id).maybeSingle();
  if (!list) notFound();

  const { data: rows } = list.song_ids.length
    ? await supabase.from("songs").select("id, collection, number, title, lyrics").in("id", list.song_ids)
    : { data: [] };
  const byId = new Map((rows ?? []).map((s) => [s.id, s]));
  const extras = alignedExtras(list.song_extras, list.song_ids.length);
  const songs: StageSong[] = list.song_ids.flatMap((sid, i) => {
    const s = byId.get(sid);
    return s
      ? [
          {
            id: s.id,
            collection: s.collection as SongCollection,
            number: s.number,
            title: s.title,
            lyrics: s.lyrics as unknown as LyricsSection[],
            detail: extraLine(extras[i]),
          },
        ]
      : [];
  });

  return <StageView songs={songs} exitHref={`/sets/${list.id}`} />;
}
