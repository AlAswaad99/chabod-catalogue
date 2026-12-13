import { createClient } from "@/lib/supabase/server";
import { getFieldDefs } from "@/lib/data";
import { SongForm } from "@/components/song-form";

export default async function NewWorshipSongPage() {
  const supabase = await createClient();
  const [fieldDefs, { data: numberRows }] = await Promise.all([
    getFieldDefs(),
    supabase.from("songs").select("id, number, title").eq("collection", "worship").order("number"),
  ]);

  return (
    <SongForm
      initialFieldDefs={fieldDefs}
      closeHref="/catalogue?tab=worship"
      songNumbers={(numberRows ?? []).map((r) => ({ ...r, collection: "worship" as const }))}
      initialCollection="worship"
    />
  );
}
