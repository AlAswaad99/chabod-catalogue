import { describe, expect, it } from "vitest";
import { foldForSearch } from "./geez";
import { defaultMetaLine, searchSongs, type SearchableSong } from "./rank";
import type { MetadataFieldDefinition } from "@/types/song";

describe("foldForSearch", () => {
  it.each([
    ["ሐ", "ሀ"],
    ["ኀ", "ሀ"],
    ["ሃ", "ሀ"],
    ["ሠ", "ሰ"],
    ["ዐ", "አ"],
    ["ዓ", "አ"],
    ["ኣ", "አ"],
    ["ፀ", "ጸ"],
  ])("folds %s to %s", (variant, canonical) => {
    expect(foldForSearch(variant)).toBe(canonical);
  });

  it("folds whole words and Latin case", () => {
    expect(foldForSearch("ሐሌሉያ")).toBe(foldForSearch("ሀሌሉያ"));
    expect(foldForSearch("ፀጋ")).toBe(foldForSearch("ጸጋ"));
    expect(foldForSearch("Key: D♭")).toBe("key: d♭");
  });

  it("keeps other letters and the string length", () => {
    const s = "የማይመረመር ዳርቻ የሌለው";
    expect(foldForSearch(s)).toBe(s);
    const mixed = "ሐሠዐፀ abc";
    expect(foldForSearch(mixed)).toHaveLength(mixed.length);
  });
});

const field = (id: string, name: string): MetadataFieldDefinition => ({
  id,
  name,
  type: "single_select",
  options: [],
  created_by: null,
  created_at: "",
  updated_at: "",
});

const FIELDS = [field("key", "Key"), field("time", "Time Signature")];

const song = (number: number, title: string, lyrics: string[], metadata: SearchableSong["metadata"] = {}): SearchableSong => ({
  id: `s${number}`,
  number,
  title,
  lyrics: lyrics.map((text) => ({ text })),
  metadata,
});

const SONGS = [
  song(3, "ሀሌሉያ", ["ሰማያትን የፈጠርህ አምላክ"], { key: "G" }),
  song(1, "ካቦድ ይሆናል", ["እግዚአብሔር ክብሩን ይመልሳል", "አይቀርም እንደሆነ ኢካቦድ"], { key: "D", time: "6/8" }),
  song(12, "ቅዱስ", ["ሀሌሉያ ለዘላለም"]),
  song(21, "በታላቅነቱ ግርማ", ["ምድረ በዳው ለመለመ"], { time: "4/4" }),
];

describe("searchSongs", () => {
  it("lists every song by number for an empty query", () => {
    expect(searchSongs(SONGS, FIELDS, "  ").map((r) => r.song.number)).toEqual([1, 3, 12, 21]);
  });

  it("ranks title matches before lyric matches", () => {
    const results = searchSongs(SONGS, FIELDS, "ሀሌሉያ");
    expect(results.map((r) => [r.song.number, r.tier])).toEqual([
      [3, 0],
      [12, 1],
    ]);
    expect(results[0].titleMatch).toEqual({ start: 0, end: 4 });
    expect(results[1].matchBadge).toBe("Lyrics");
  });

  it("ignores Ge'ez letter variants", () => {
    expect(searchSongs(SONGS, FIELDS, "ሐሌሉያ").map((r) => r.song.number)).toEqual([3, 12]);
    expect(searchSongs(SONGS, FIELDS, "ሠማያትን").map((r) => r.song.number)).toEqual([3]);
  });

  it("finds a song by its number", () => {
    const [hit] = searchSongs(SONGS, FIELDS, "21");
    expect(hit).toMatchObject({ tier: 0, matchBadge: "Number" });
    expect(hit.song.number).toBe(21);
  });

  it("shows a lyric snippet around the hit", () => {
    const [hit] = searchSongs(SONGS, FIELDS, "ኢካቦድ");
    expect(hit.song.number).toBe(1);
    expect(hit.snippet).toEqual({ before: "አይቀርም እንደሆነ ", hit: "ኢካቦድ", after: "" });
  });

  it("matches field values last, naming the field", () => {
    const results = searchSongs(SONGS, FIELDS, "6/8");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ tier: 2, matchBadge: "Time Signature", metaLine: "Time Signature: 6/8" });
  });

  it("finds nothing for an unknown word", () => {
    expect(searchSongs(SONGS, FIELDS, "ያህዌ")).toEqual([]);
  });
});

describe("defaultMetaLine", () => {
  it("joins up to two filled fields", () => {
    expect(defaultMetaLine(SONGS[1], FIELDS)).toBe("Key: D · Time Signature: 6/8");
    expect(defaultMetaLine(SONGS[2], FIELDS)).toBeUndefined();
  });
});
