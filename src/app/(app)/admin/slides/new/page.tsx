import { getHouseStyle } from "@/lib/actions/slide-decks";
import { loadEditorData } from "@/lib/slides/load";
import { DeckEditor } from "@/components/slides/deck-editor";

export default async function NewDeckPage() {
  const houseStyle = await getHouseStyle();
  const { songs, backgroundUrls } = await loadEditorData([houseStyle]);
  return <DeckEditor deckId={null} initialDoc={null} houseStyle={houseStyle} songs={songs} backgroundUrls={backgroundUrls} setList={null} isAdmin />;
}
