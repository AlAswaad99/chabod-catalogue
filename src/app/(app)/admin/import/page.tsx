import { createClient } from "@/lib/supabase/server";
import { getFieldDefs } from "@/lib/data";
import { fieldsFor } from "@/lib/fields";
import { BulkImport } from "@/components/bulk-import";
import { sectionFirstLines } from "@/lib/bulk-import/match";
import type { LyricsSection } from "@/types/song";

export default async function ImportPage() {
  const supabase = await createClient();
  const [fieldDefs, { data: rows }] = await Promise.all([
    getFieldDefs(),
    // Every song's number and title (to name number clashes) and the first
    // line of each section (to spot a pasted song that's already here).
    supabase.from("songs").select("id, number, title, lyrics").eq("collection", "choir").order("number"),
  ]);

  return (
    <BulkImport
      fieldDefs={fieldsFor(fieldDefs, "choir")}
      catalogue={(rows ?? []).map((r) => ({
        id: r.id,
        number: r.number,
        title: r.title,
        firstLines: sectionFirstLines((r.lyrics ?? []) as unknown as LyricsSection[]),
      }))}
    />
  );
}
