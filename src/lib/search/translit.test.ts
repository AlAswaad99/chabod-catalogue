import { describe, expect, it } from "vitest";
import { isLatinQuery, looseMatch, skeleton } from "./translit";
import { searchSongs, type SearchableSong } from "./rank";
import catalogue from "@/lib/bulk-import/__fixtures__/catalogue-songs.json";
import spellings from "./__fixtures__/latin-spellings.json";

const songs: SearchableSong[] = (catalogue as { number: number; title: string; lyrics: { text: string }[] }[]).map((s) => ({
  id: String(s.number),
  number: s.number,
  title: s.title,
  lyrics: s.lyrics,
  metadata: {},
}));

describe("skeleton", () => {
  it("spells Ge'ez and Latin the same loose way", () => {
    expect(skeleton("ካቦድ ይሆናል").key).toBe(skeleton("kabod yihonal").key);
    expect(skeleton("ትችላለህ").key).toBe(skeleton("tichilaleh").key);
    expect(skeleton("ፀሎቴ").key).toBe(skeleton("ts'elote").key);
    expect(skeleton("ሕይወት").key).toBe(skeleton("hiwot").key);
  });

  it("keeps adjacent Ge'ez letters apart (ት + ስ isn't ጸ)", () => {
    expect(skeleton("ትስ").key).toBe("ts");
    expect(skeleton("ጽ").key).toBe("s");
  });
});

describe("looseMatch", () => {
  it("returns the matched range in the original text", () => {
    expect(looseMatch("ካቦድ ይሆናል", "kabod")).toEqual({ start: 0, end: 3 });
    expect(looseMatch("ካቦድ ይሆናል", "yihonal")).toEqual({ start: 4, end: 8 });
  });

  it("covers vowel-only letters at either end of the word", () => {
    expect(looseMatch("ስለ እግዚአብሄር ነው", "egziabher")).toEqual({ start: 3, end: 10 });
    expect(looseMatch("ሀሌሉያ", "haleluya")).toEqual({ start: 0, end: 4 });
  });

  it("ignores queries too short to mean anything", () => {
    expect(looseMatch("ካቦድ ይሆናል", "ka")).toBeNull();
  });
});

describe("isLatinQuery", () => {
  it("is true only for Latin letters without Ge'ez", () => {
    expect(isLatinQuery("kabod")).toBe(true);
    expect(isLatinQuery("ካቦድ")).toBe(false);
    expect(isLatinQuery("22")).toBe(false);
  });
});

describe("Latin-letter search over the catalogue", () => {
  it.each(spellings as { query: string; number: number }[])("“$query” finds No. $number", ({ query, number }) => {
    const top = searchSongs(songs, [], query).slice(0, 3).map((r) => r.song.number);
    expect(top).toContain(number);
  });

  it("highlights the Ge'ez title for a Latin query", () => {
    const [first] = searchSongs(songs, [], "kabod");
    expect(first.song.number).toBe(1);
    expect(first.titleMatch).toEqual({ start: 0, end: 3 });
  });

  it("shows a Ge'ez lyric snippet for a Latin lyric match", () => {
    const hit = searchSongs(songs, [], "tselote").find((r) => r.song.number === 10)!;
    expect(hit.matchBadge).toBe("Lyrics");
    expect(hit.snippet!.hit).toBe("ፀሎቴ");
  });

  it("finds nothing for nonsense", () => {
    expect(searchSongs(songs, [], "zzzqqq")).toEqual([]);
  });
});
