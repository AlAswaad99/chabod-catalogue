import { BulkImport } from "@/components/bulk-import";
import { loadImportData } from "@/lib/bulk-import/load";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ collection?: string }> }) {
  const [{ collection }, { fieldDefs, catalogue }] = await Promise.all([searchParams, loadImportData()]);

  return (
    <BulkImport
      fieldDefs={fieldDefs}
      catalogue={catalogue}
      initialCollection={collection === "worship" ? "worship" : "choir"}
      isAdmin
    />
  );
}
