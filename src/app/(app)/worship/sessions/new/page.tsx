import { SetListEditor } from "@/components/set-list-editor";
import { getSessionUser } from "@/lib/auth";
import { loadSetListSongs } from "@/lib/session-songs";

export default async function NewSessionPage() {
  const [user, catalogue] = await Promise.all([getSessionUser(), loadSetListSongs("worship")]);
  const slidesPath = user?.isAdmin ? "/admin/slides" : "/worship/slides";
  return <SetListEditor setList={null} kind="worship" catalogue={catalogue} deckTitle={null} slidesPath={slidesPath} />;
}
