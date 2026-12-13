import { createClient } from "@/lib/supabase/server";
import { getFieldDefs } from "@/lib/data";
import { SongForm } from "@/components/song-form";
import type { SongCollection } from "@/types/song";

export default async function NewSongPage({ searchParams }: { searchParams: Promise<{ collection?: string }> }) {
  const { collection } = await searchParams;
  const supabase = await createClient();
  const [fieldDefs, { data: numberRows }] = await Promise.all([
    getFieldDefs(),
    // id/collection/number/title of every song: gives the form the next number
    // and lets it name the song a typed number would clash with.
    supabase.from("songs").select("id, collection, number, title").order("number"),
  ]);
  const initialCollection: SongCollection = collection === "worship" ? "worship" : "choir";

  return (
    <SongForm
      initialFieldDefs={fieldDefs}
      closeHref={initialCollection === "worship" ? "/catalogue?tab=worship" : "/catalogue"}
      songNumbers={(numberRows ?? []) as { id: string; collection: SongCollection; number: number; title: string }[]}
      initialCollection={initialCollection}
      isAdmin
    />
  );
}
