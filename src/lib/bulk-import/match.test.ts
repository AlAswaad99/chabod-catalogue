import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseBulkImportText } from "./parse";
import { allowedChoices, defaultChoice, findMatch, matchKey, sectionFirstLines, type CatalogueSong } from "./match";
import { songsToText } from "@/lib/export/song-text";
import type { LyricsSection } from "@/types/song";
import catalogueSongs from "./__fixtures__/catalogue-songs.json";

const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

const asCatalogue = (songs: { number: number; title: string; lyrics: LyricsSection[] }[]): CatalogueSong[] =>
  songs.map((s) => ({ id: `id-${s.number}`, number: s.number, title: s.title, firstLines: sectionFirstLines(s.lyrics) }));

const today = asCatalogue(catalogueSongs as { number: number; title: string; lyrics: LyricsSection[] }[]);

// The catalogue before songs.txt was imported: 26–28, with ወደቅዱሱ መቅደሱ and
// ድነት still under other numbers.
const beforeFirstImport = today
  .filter((s) => s.number >= 26 || s.number === 16 || s.number === 18)
  .map((s) => (s.number === 16 ? { ...s, number: 30 } : s.number === 18 ? { ...s, number: 31 } : s));

// songs.txt as pasted: the fixture omits 16 and 18 (already in the catalogue
// then), so they're added back in the app's own text layout.
const songsTxt = [
  fixture("songs-1-20.txt"),
  songsToText(
    (catalogueSongs as { number: number; title: string; lyrics: LyricsSection[] }[])
      .filter((s) => s.number === 16 || s.number === 18)
      .map((s) => ({ ...s, details: [] })),
  ),
].join("\n---\n");

const matchesFor = (text: string, catalogue: CatalogueSong[]) =>
  parseBulkImportText(text).map((d) => {
    const m = findMatch(d, catalogue);
    const song = m && catalogue.find((s) => s.id === m.songId)!;
    return m && song ? { pasted: d.number, title: d.title, match: song.number, reason: m.reason, choice: defaultChoice(m, d.number, song.number) } : null;
  });

describe("findMatch on the real imports", () => {
  it("flags ወደቅዱሱ መቅደሱ and ድነት in songs.txt and gives them their pasted numbers", () => {
    const found = matchesFor(songsTxt, beforeFirstImport).filter(Boolean);
    expect(found).toEqual([
      { pasted: 4, title: "ሀሌሉያ", match: 26, reason: "same-title", choice: "new" },
      { pasted: 16, title: "ወደቅዱሱ መቅደሱ", match: 30, reason: "same-title-and-lyrics", choice: "renumber" },
      { pasted: 18, title: "ድነት", match: 31, reason: "same-title-and-lyrics", choice: "renumber" },
    ]);
  });

  it("finds every song of songs.txt in today's catalogue and leaves them alone", () => {
    const found = matchesFor(songsTxt, today);
    const rows = found.map((f) => f && [f.pasted, f.match, f.choice]).sort((a, b) => (a![0] as number) - (b![0] as number));
    expect(rows).toEqual(Array.from({ length: 20 }, (_, i) => [i + 1, i + 1, "skip"]));
  });

  it("matches songs 23–25 by title and lyrics", () => {
    expect(matchesFor(fixture("songs-23-25.txt"), today).map((f) => f && [f.match, f.reason])).toEqual([
      [23, "same-title-and-lyrics"],
      [24, "same-title-and-lyrics"],
      [25, "same-title-and-lyrics"],
    ]);
  });
});

describe("findMatch rules", () => {
  const song = (number: number, title: string, firstLines: string[]): CatalogueSong => ({ id: `id-${number}`, number, title, firstLines });
  const draft = (title: string, ...lines: string[]) => ({
    title,
    lyrics: lines.map((text) => ({ type: "verse" as const, text })),
  });

  it("matches on a shared first line even when the title differs", () => {
    const m = findMatch(draft("Another name", "የጠራሁት እግዚአብሄር ከኔ ጋር ነው"), [song(15, "የጠራሁት እግዚአብሄር", ["የጠራሁት እግዚአብሄር ከኔ ጋር ነው"])]);
    expect(m).toEqual({ songId: "id-15", reason: "same-lyrics", strong: true });
  });

  it("ignores Ge'ez letter variants, spacing, punctuation and (2*) marks", () => {
    expect(matchKey("ወደ ቅዱሱ መቅደሱ (2*)!")).toBe(matchKey("ወደቅዱሱ መቅደሱ"));
    expect(matchKey("ሐሌሉያ")).toBe(matchKey("ሀሌሉያ"));
    expect(findMatch(draft("ሐሌሉያ", "x"), [song(4, "ሀሌሉያ", ["y"])])?.reason).toBe("same-title");
  });

  it("matches a title contained in another, but not a very short one", () => {
    expect(findMatch(draft("ፍቅሩን ሳየው ጌታ", "x"), [song(9, "ፍቅሩን ሳየው", ["y"])])?.reason).toBe("similar-title");
    expect(findMatch(draft("ቅዱስ", "x"), [song(30, "ቅዱስ ቅዱስ ነህ", ["y"])])).toBeNull();
  });

  it("does not match on very short shared lines", () => {
    expect(findMatch(draft("A", "ሀሌሉያ"), [song(4, "B", ["ሀሌሉያ"])])).toBeNull();
  });

  it("prefers a lyric match over a title match, then the lowest number", () => {
    const catalogue = [song(26, "ሀሌሉያ", ["ሰማያትን የፈጠርህ አምላክ"]), song(4, "ሀሌሉያ", ["በአዳም ምክንያት አገኘን ሀጥያት"])];
    expect(findMatch(draft("ሀሌሉያ", "ሰማያትን የፈጠርህ አምላክ"), catalogue)?.songId).toBe("id-26");
    expect(findMatch(draft("ሀሌሉያ", "something else entirely"), catalogue)?.songId).toBe("id-4");
  });
});

describe("defaultChoice", () => {
  const strong = { songId: "a", reason: "same-lyrics" as const, strong: true };
  const weak = { songId: "a", reason: "same-title" as const, strong: false };

  it("renumbers a strong match when the pasted number differs, else skips", () => {
    expect(defaultChoice(strong, 16, 3)).toBe("renumber");
    expect(defaultChoice(strong, 16, 16)).toBe("skip");
    expect(defaultChoice(strong, null, 16)).toBe("skip");
  });

  it("imports a title-only match as new", () => {
    expect(defaultChoice(weak, 16, 3)).toBe("new");
  });
});

describe("matching across collections", () => {
  const catalogue: CatalogueSong[] = [
    { id: "choir", collection: "choir", number: 1, title: "ሀሌሉያ", firstLines: [] },
    { id: "worship", collection: "worship", number: 9, title: "ሀሌሉያ", firstLines: [] },
  ];
  const draft = { title: "ሀሌሉያ", lyrics: [] };

  it("prefers the collection being imported into", () => {
    expect(findMatch(draft, catalogue, "worship")?.songId).toBe("worship");
    expect(findMatch(draft, catalogue, "choir")?.songId).toBe("choir");
    expect(findMatch(draft, [catalogue[0]], "worship")?.songId).toBe("choir");
  });

  it("only skips or adds when the match is in the other collection", () => {
    expect(allowedChoices(false, true)).toEqual(["skip", "new"]);
    expect(allowedChoices(true, false)).toEqual(["skip", "replace", "new"]);
    expect(defaultChoice({ songId: "a", reason: "same-lyrics", strong: true }, 16, 3, false)).toBe("skip");
  });
});
