import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getHouseStyle } from "@/lib/actions/slide-decks";
import { loadEditorData } from "@/lib/slides/load";
import { DeckEditor } from "@/components/slides/deck-editor";
import type { DeckDoc } from "@/lib/slides/types";
import type { SetListKind } from "@/lib/set-lists";

// A leader's editor for their own session's slides. The database only returns
// decks they made; admins use the full editor.
export default async function LeaderDeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if ((await getSessionUser())?.isAdmin) redirect(`/admin/slides/${id}`);

  const supabase = await createClient();
  const [{ data, error }, houseStyle, { data: setList }] = await Promise.all([
    supabase.from("slide_decks").select("id, doc").eq("id", id).maybeSingle(),
    getHouseStyle(),
    supabase.from("set_lists").select("id, shared, kind").eq("deck_id", id).maybeSingle(),
  ]);
  if (error || !data) notFound();

  const doc = data.doc as unknown as DeckDoc;
  const { songs, backgroundUrls } = await loadEditorData([houseStyle, doc.style], "worship");
  return (
    <DeckEditor
      deckId={data.id}
      initialDoc={doc}
      houseStyle={houseStyle}
      songs={songs}
      backgroundUrls={backgroundUrls}
      setList={setList ? { ...setList, kind: setList.kind as SetListKind } : null}
      isAdmin={false}
    />
  );
}
