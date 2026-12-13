import { BulkImport } from "@/components/bulk-import";
import { loadImportData } from "@/lib/bulk-import/load";
import { getSessionUser } from "@/lib/auth";

export default async function WorshipImportPage() {
  const [user, { fieldDefs, catalogue }] = await Promise.all([getSessionUser(), loadImportData()]);

  return (
    <BulkImport
      fieldDefs={fieldDefs}
      catalogue={catalogue}
      initialCollection="worship"
      isAdmin={user?.isAdmin ?? false}
    />
  );
}
