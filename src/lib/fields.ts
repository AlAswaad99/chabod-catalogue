import type { MetadataFieldDefinition } from "@/types/song";

/** Default fields in their chosen form order (then by name). */
export function defaultFieldsInOrder(defs: MetadataFieldDefinition[]): MetadataFieldDefinition[] {
  return defs
    .filter((f) => f.is_default)
    .sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || a.name.localeCompare(b.name));
}

/** True when a stored metadata value is empty and shouldn't be saved. */
export function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}
