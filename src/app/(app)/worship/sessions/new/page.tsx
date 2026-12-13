import { SetListEditor } from "@/components/set-list-editor";
import { getSessionUser } from "@/lib/auth";
import { loadSetListSongs } from "@/lib/session-songs";
import { loadImportData } from "@/lib/bulk-import/load";

export default async function NewSessionPage() {
  const [user, catalogue, importData] = await Promise.all([getSessionUser(), loadSetListSongs("worship"), loadImportData()]);
  const slidesPath = user?.isAdmin ? "/admin/slides" : "/worship/slides";
  return (
    <SetListEditor
      setList={null}
      kind="worship"
      catalogue={catalogue}
      deckTitle={null}
      slidesPath={slidesPath}
      importData={{ ...importData, isAdmin: user?.isAdmin ?? false }}
    />
  );
}
