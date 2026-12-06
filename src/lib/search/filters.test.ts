import { describe, expect, it } from "vitest";
import { buildFilterOptions, filterParam, matchesFilters, readFilters, writeFilters } from "./filters";
import type { MetadataFieldDefinition, SongMetadata } from "@/types/song";

const def = (id: string, name: string, extra: Partial<MetadataFieldDefinition> = {}): MetadataFieldDefinition => ({
  id,
  name,
  type: "single_select",
  options: [],
  created_by: null,
  created_at: "",
  updated_at: "",
  ...extra,
});

const fields = [
  def("time", "Time Signature", { is_default: true, sort_order: 2 }),
  def("key", "Key", { is_default: true, sort_order: 1, options: ["G", "D", "A"] }),
  def("tags", "Tags", { type: "multi_select" }),
  def("notes", "Notes", { type: "text" }),
];

const songs: { metadata: SongMetadata }[] = [
  { metadata: { key: "D", time: "12/8", tags: ["Praise", "Fast"] } },
  { metadata: { key: "G", time: "2/4", tags: ["Praise"] } },
  { metadata: { key: "G", time: "6/8", notes: "" } },
  { metadata: {} },
];

describe("buildFilterOptions", () => {
  const options = buildFilterOptions(songs, fields);

  it("offers default fields first, only fields in use, with counts", () => {
    expect(options.map((o) => o.name)).toEqual(["Key", "Time Signature", "Tags"]);
    expect(options[0].values).toEqual([
      { value: "G", count: 2 },
      { value: "D", count: 1 },
    ]);
  });

  it("sorts unlisted values naturally and flattens multi-select values", () => {
    expect(options[1].values.map((v) => v.value)).toEqual(["2/4", "6/8", "12/8"]);
    expect(options[2].values).toEqual([
      { value: "Fast", count: 1 },
      { value: "Praise", count: 2 },
    ]);
  });

  it("skips free-text fields with too many values", () => {
    const many = Array.from({ length: 41 }, (_, i) => ({ metadata: { notes: `n${i}` } }));
    expect(buildFilterOptions(many, fields).map((o) => o.name)).toEqual([]);
  });
});

describe("URL round trip", () => {
  const options = buildFilterOptions(songs, fields);

  it("reads known values, keeps other params, and writes them back", () => {
    const params = new URLSearchParams("q=ab&key=G&key=Z&time-signature=6%2F8");
    const active = readFilters(params, options);
    expect(active).toEqual({ key: ["G"], time: ["6/8"] });
    expect(writeFilters(params, options, { key: ["G", "D"] }).toString()).toBe("q=ab&key=G&key=D");
  });

  it("names parameters after the field", () => {
    expect(filterParam("Time Signature")).toBe("time-signature");
  });
});

describe("matchesFilters", () => {
  it("ORs values within a field and ANDs across fields", () => {
    const keep = (active: Record<string, string[]>) => songs.filter((s) => matchesFilters(s.metadata, active)).length;
    expect(keep({ key: ["G", "D"] })).toBe(3);
    expect(keep({ key: ["G"], time: ["6/8"] })).toBe(1);
    expect(keep({ tags: ["Praise"] })).toBe(2);
    expect(keep({})).toBe(4);
  });
});
