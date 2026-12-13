import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseBulkImportText, parseLyricsText } from "./parse";
import { lyricsTextLosses, roundTrips } from "./lyrics-text";
import { lyricsToText, songToText } from "@/lib/export/song-text";
import type { LyricsSection } from "@/types/song";
import catalogue from "./__fixtures__/catalogue-songs.json";

const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

const importedSongs = [...parseBulkImportText(fixture("songs-1-20.txt")), ...parseBulkImportText(fixture("songs-23-25.txt"))];

const v = (n: number, text: string): LyricsSection => ({ type: "verse", label: `Verse ${n}`, text });
const chorus = (text: string): LyricsSection => ({ type: "chorus", label: "Chorus", text });

describe("text mode round trip", () => {
  it.each(importedSongs.map((s) => [s.title, s.lyrics] as const))("%s reads back unchanged", (_title, lyrics) => {
    expect(roundTrips(lyrics)).toBe(true);
    expect(lyricsTextLosses(lyrics)).toEqual([]);
  });

  it("covers every imported fixture song", () => {
    expect(importedSongs).toHaveLength(21);
  });

  it("keeps all 28 catalogue songs, except No. 26's verse labelled “Bridge”", () => {
    const losses = (catalogue as { number: number; lyrics: LyricsSection[] }[])
      .map((s) => [s.number, lyricsTextLosses(s.lyrics)] as const)
      .filter(([, l]) => l.length > 0);
    expect(catalogue).toHaveLength(28);
    expect(losses).toEqual([[26, ["labels are dropped: “Bridge”"]]]);
  });
});

describe("lyricsToText", () => {
  it("writes numbered verses, the chorus once and a bare አዝ for repeats", () => {
    const text = lyricsToText([v(1, "a\nb"), chorus("c\nd"), v(2, "e"), chorus("c\nd")]);
    expect(text).toBe("1. a\nb\n\nአዝ\nc\nd\n\n2. e\n\nአዝ");
  });

  it("writes an earlier, different chorus in full when it comes back", () => {
    const sections = [chorus("first"), chorus("second"), chorus("first")];
    expect(lyricsToText(sections)).toBe("አዝ\nfirst\n\nአዝ\nsecond\n\nአዝ\nfirst");
    expect(roundTrips(sections)).toBe(true);
  });

  it("indents a response and reads it back into the same section", () => {
    const sections = [v(1, "call\n\nresponse one\nresponse two")];
    expect(lyricsToText(sections)).toBe("1. call\n\n    response one\n    response two");
    expect(parseLyricsText(lyricsToText(sections))).toEqual(sections);
  });

  it("writes intro, bridge and outro headings", () => {
    const sections: LyricsSection[] = [
      { type: "intro", text: "in" },
      v(1, "a"),
      { type: "bridge", text: "br" },
      { type: "outro", text: "out" },
    ];
    expect(lyricsToText(sections)).toBe("Intro\nin\n\n1. a\n\nBridge\nbr\n\nOutro\nout");
    expect(roundTrips(sections)).toBe(true);
  });

  it("keeps songToText's header and trailing newline", () => {
    const text = songToText({ number: 14, title: "ክብር ይሁን", lyrics: [v(1, "a")], details: [{ name: "Key", value: "G" }] });
    expect(text).toBe("ክብር ይሁን\nNo. 14\nKey: G\n\n1. a\n");
  });

  it("writes the song's link in the header and the importer skips it", () => {
    const link = "https://chabod-catalogue.vercel.app/songs/abc";
    const text = songToText({ number: 14, title: "ክብር ይሁን", lyrics: [v(1, "a")], details: [{ name: "Key", value: "G" }], link });
    expect(text).toBe(`ክብር ይሁን\nNo. 14\nKey: G\nLink: ${link}\n\n1. a\n`);
    const [draft] = parseBulkImportText(text);
    expect(draft.title).toBe("ክብር ይሁን");
    expect(draft.number).toBe(14);
    expect(draft.metadataGuesses.map((g) => g.fieldName)).toEqual(["Key"]);
    expect(draft.lyrics).toEqual([v(1, "a")]);
  });
});

describe("parseLyricsText", () => {
  it("keeps named parts through a round trip", () => {
    const sections = [
      { type: "verse" as const, label: "Verse 3 Part 1", text: "one" },
      { type: "other" as const, label: "Pre-Chorus", text: "two" },
    ];
    expect(roundTrips(sections)).toBe(true);
  });

  it("keeps a one-line first part as lyrics, not a title", () => {
    expect(parseLyricsText("ሀሌሉያ\n\n1. a\nb")).toEqual([
      { type: "chorus", label: "Chorus", text: "ሀሌሉያ" },
      v(1, "a\nb"),
    ]);
  });

  it("keeps lines that look like “Label: value” as lyrics", () => {
    expect(parseLyricsText("Lord: you are good\nNo. 1 in my heart")).toEqual([
      { type: "verse", text: "Lord: you are good\nNo. 1 in my heart" },
    ]);
  });

  it("folds an indented response into the part above, however far down", () => {
    expect(parseLyricsText("1. call\n\n\n    answer")).toEqual([v(1, "call\n\nanswer")]);
  });

  it("reads two blank lines as one part break, not a new song", () => {
    expect(parseLyricsText("1. a\n\n\n2. b")).toEqual([v(1, "a"), v(2, "b")]);
  });
});

describe("lyricsTextLosses", () => {
  it("names “Other” sections and custom labels", () => {
    const sections: LyricsSection[] = [
      { type: "verse", label: "Pre-chorus", text: "a" },
      { type: "other", text: "b" },
      v(1, "c"),
    ];
    expect(lyricsTextLosses(sections)).toEqual(["1 “Other” section becomes a verse", "labels are dropped: “Pre-chorus”"]);
  });

  it("treats an unlabelled chorus like one labelled Chorus", () => {
    expect(lyricsTextLosses([v(1, "a"), { type: "chorus", text: "c" }])).toEqual([]);
  });

  it("flags an unlabelled verse that would read back as the chorus", () => {
    expect(lyricsTextLosses([v(1, "a"), { type: "verse", text: "b" }])).toEqual([
      "some sections read back differently; check the preview",
    ]);
  });
});
