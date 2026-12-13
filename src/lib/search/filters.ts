import { defaultFieldsInOrder, isEmptyValue } from "@/lib/fields";
import type { MetadataFieldDefinition, SongMetadata } from "@/types/song";

// Catalogue filters: one per field that songs actually use, with the values in
// use. Several values of one field widen the filter (Key G or D); filters on
// different fields narrow it (Key G and 6/8). Kept in the URL by field name,
// e.g. ?key=G&key=D&time-signature=6%2F8.

/** Fields with more distinct values than this are free text, not worth a filter. */
export const MAX_FILTER_VALUES = 40;
/** Higher for a collection's own fields (Singer), which have many values. */
export const MAX_COLLECTION_FILTER_VALUES = 300;

export interface FilterOption {
  fieldId: string;
  name: string;
  /** URL parameter name. */
  param: string;
  values: { value: string; count: number }[];
}

/** fieldId → selected values. */
export type ActiveFilters = Record<string, string[]>;

export const filterParam = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

function valuesOf(raw: SongMetadata[string] | undefined): string[] {
  if (isEmptyValue(raw)) return [];
  return Array.isArray(raw) ? raw.map(String) : [String(raw)];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// Default fields first (form order), then the rest by name. Select fields keep
// their option order; others sort naturally (2/4 before 12/8).
export function buildFilterOptions(
  songs: { metadata: SongMetadata }[],
  fieldDefs: MetadataFieldDefinition[],
): FilterOption[] {
  const defaults = defaultFieldsInOrder(fieldDefs);
  const rest = fieldDefs.filter((f) => !defaults.includes(f)).sort((a, b) => a.name.localeCompare(b.name));
  const options: FilterOption[] = [];
  for (const def of [...defaults, ...rest]) {
    const counts = new Map<string, number>();
    for (const song of songs) {
      for (const v of new Set(valuesOf(song.metadata?.[def.id]))) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    if (counts.size === 0 || counts.size > (def.collection ? MAX_COLLECTION_FILTER_VALUES : MAX_FILTER_VALUES)) continue;
    const order = def.options ?? [];
    const values = [...counts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => {
        const ia = order.indexOf(a.value);
        const ib = order.indexOf(b.value);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? Infinity : ia) - (ib === -1 ? Infinity : ib);
        return collator.compare(a.value, b.value);
      });
    options.push({ fieldId: def.id, name: def.name, param: filterParam(def.name), values });
  }
  return options;
}

/** Selected filters from the URL, ignoring unknown fields and values. */
export function readFilters(params: URLSearchParams, options: FilterOption[]): ActiveFilters {
  const active: ActiveFilters = {};
  for (const o of options) {
    const known = new Set(o.values.map((v) => v.value));
    const picked = params.getAll(o.param).filter((v) => known.has(v));
    if (picked.length) active[o.fieldId] = [...new Set(picked)];
  }
  return active;
}

/** `params` with the filter parameters replaced by `active`. */
export function writeFilters(params: URLSearchParams, options: FilterOption[], active: ActiveFilters): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const o of options) {
    next.delete(o.param);
    for (const v of active[o.fieldId] ?? []) next.append(o.param, v);
  }
  return next;
}

export const hasFilters = (active: ActiveFilters) => Object.values(active).some((v) => v.length > 0);

export function matchesFilters(metadata: SongMetadata, active: ActiveFilters): boolean {
  return Object.entries(active).every(([fieldId, picked]) => {
    if (picked.length === 0) return true;
    const values = valuesOf(metadata?.[fieldId]);
    return values.some((v) => picked.includes(v));
  });
}
