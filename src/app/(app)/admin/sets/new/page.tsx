import { SetListEditor } from "@/components/set-list-editor";
import { loadSetListSongs } from "@/lib/session-songs";

export default async function NewSetListPage() {
  const catalogue = await loadSetListSongs("choir");
  return <SetListEditor setList={null} kind="choir" catalogue={catalogue} deckTitle={null} slidesPath="/admin/slides" />;
}
