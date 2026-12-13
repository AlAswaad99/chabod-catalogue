import { createClient } from "@/lib/supabase/server";
import { SetListEditor } from "@/components/set-list-editor";
import type { EditorSong } from "@/lib/slides/load";

export default async function NewSetListPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("songs")
    .select("id, number, title, lyrics, updated_at")
    .eq("collection", "choir")
    .order("number");
  return <SetListEditor setList={null} catalogue={(data ?? []) as unknown as EditorSong[]} deckTitle={null} />;
}
