import { SetListEditor } from "@/components/set-list-editor";
import { getSessionUser } from "@/lib/auth";
import { loadSetListSongs } from "@/lib/session-songs";

export default async function NewSessionPage() {
  const [user, catalogue] = await Promise.all([getSessionUser(), loadSetListSongs("worship")]);
  return (
    <SetListEditor setList={null} kind="worship" catalogue={catalogue} deckTitle={null} canMakeSlides={user?.isAdmin ?? false} />
  );
}
