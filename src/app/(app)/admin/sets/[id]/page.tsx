import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SET_LIST_COLUMNS, type SetListRow } from "@/lib/set-lists";
import { SetListEditor } from "@/components/set-list-editor";
import type { EditorSong } from "@/lib/slides/load";

export default async function EditSetListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: list }, { data: songs }] = await Promise.all([
    supabase.from("set_lists").select(SET_LIST_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("songs").select("id, number, title, lyrics, updated_at").eq("collection", "choir").order("number"),
  ]);
  if (!list) notFound();

  const setList = list as SetListRow;
  const { data: deck } = setList.deck_id
    ? await supabase.from("slide_decks").select("title").eq("id", setList.deck_id).maybeSingle()
    : { data: null };

  return (
    <SetListEditor
      key={setList.updated_at}
      setList={setList}
      catalogue={(songs ?? []) as unknown as EditorSong[]}
      deckTitle={deck?.title ?? null}
    />
  );
}
