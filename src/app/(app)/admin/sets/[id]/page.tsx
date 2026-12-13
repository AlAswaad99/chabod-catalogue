import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SET_LIST_COLUMNS, setListEditHref, type SetListRow } from "@/lib/set-lists";
import { SetListEditor } from "@/components/set-list-editor";
import { loadSetListSongs } from "@/lib/session-songs";

export default async function EditSetListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data }, catalogue] = await Promise.all([
    supabase.from("set_lists").select(SET_LIST_COLUMNS).eq("id", id).maybeSingle(),
    loadSetListSongs("choir"),
  ]);
  if (!data) notFound();

  const setList = data as SetListRow;
  if (setList.kind === "worship") redirect(setListEditHref(setList));
  const { data: deck } = setList.deck_id
    ? await supabase.from("slide_decks").select("title").eq("id", setList.deck_id).maybeSingle()
    : { data: null };

  return (
    <SetListEditor
      key={setList.updated_at}
      setList={setList}
      kind="choir"
      catalogue={catalogue}
      deckTitle={deck?.title ?? null}
      slidesPath="/admin/slides"
    />
  );
}
