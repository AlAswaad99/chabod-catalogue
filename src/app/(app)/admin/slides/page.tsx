import { createClient } from "@/lib/supabase/server";
import { DeckList } from "@/components/slides/deck-list";
import type { DeckDoc } from "@/lib/slides/types";

// Saved decks, shared by all admins. "New deck" opens the editor.
export default async function SlidesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("slide_decks")
    .select("id, title, service_date, updated_at, doc")
    .order("updated_at", { ascending: false });

  const decks = (data ?? []).map((d) => ({
    id: d.id,
    title: d.title,
    service_date: d.service_date,
    updated_at: d.updated_at,
    songCount: ((d.doc as unknown as DeckDoc)?.songs ?? []).length,
  }));

  return <DeckList decks={decks} loadError={error ? error.message : null} />;
}
