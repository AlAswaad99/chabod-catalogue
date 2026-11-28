import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getHouseStyle } from "@/lib/actions/slide-decks";
import { loadEditorData } from "@/lib/slides/load";
import { DeckEditor } from "@/components/slides/deck-editor";
import type { DeckDoc } from "@/lib/slides/types";

export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data, error }, houseStyle] = await Promise.all([
    supabase.from("slide_decks").select("id, doc").eq("id", id).maybeSingle(),
    getHouseStyle(),
  ]);
  if (error || !data) notFound();

  const doc = data.doc as unknown as DeckDoc;
  const { songs, backgroundUrls } = await loadEditorData([houseStyle, doc.style]);
  return <DeckEditor deckId={data.id} initialDoc={doc} houseStyle={houseStyle} songs={songs} backgroundUrls={backgroundUrls} />;
}
