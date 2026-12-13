import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { canEditSetList, SET_LIST_COLUMNS, setListEditHref, type SetListRow } from "@/lib/set-lists";
import { SetListEditor } from "@/components/set-list-editor";
import { loadSetListSongs } from "@/lib/session-songs";
import { loadImportData } from "@/lib/bulk-import/load";

export default async function EditSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [user, { data }, catalogue, importData] = await Promise.all([
    getSessionUser(),
    supabase.from("set_lists").select(SET_LIST_COLUMNS).eq("id", id).maybeSingle(),
    loadSetListSongs("worship"),
    loadImportData(),
  ]);
  if (!data) notFound();

  const setList = data as SetListRow;
  if (setList.kind !== "worship") redirect(setListEditHref(setList));
  if (!canEditSetList(user, setList)) redirect(`/sets/${setList.id}`);
  const { data: deck } = setList.deck_id
    ? await supabase.from("slide_decks").select("title").eq("id", setList.deck_id).maybeSingle()
    : { data: null };

  return (
    <SetListEditor
      key={setList.updated_at}
      setList={setList}
      kind="worship"
      catalogue={catalogue}
      deckTitle={deck?.title ?? null}
      slidesPath={user?.isAdmin ? "/admin/slides" : "/worship/slides"}
      importData={{ ...importData, isAdmin: user?.isAdmin ?? false }}
    />
  );
}
