import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseBulkImportText } from "./parse";
import type { LyricsSection } from "@/types/song";

const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

const LETTER: Record<string, string> = { verse: "v", chorus: "c", intro: "i", outro: "o", bridge: "b", other: "x" };

// One letter per section; "r" after it when the section has an indented response.
const shape = (lyrics: LyricsSection[]) =>
  lyrics.map((l) => LETTER[l.type] + (l.text.includes("\n\n") ? "r" : "")).join("");

const summary = (raw: string) => parseBulkImportText(raw).map((s) => [s.number, s.title, shape(s.lyrics)]);

describe("import fixtures", () => {
  it("reads songs 1–20 (16 and 18 were already in the catalogue)", () => {
    expect(summary(fixture("songs-1-20.txt"))).toEqual([
      [1, "ካቦድ ይሆናል", "cvcvc"],
      [2, "ልዩ ነው ፍቅርህ", "icvrcvrc"],
      [3, "የህይወትን መንገድ", "cvrvro"],
      [4, "ሀሌሉያ", "vcvo"],
      [5, "በልብህ አምነህ", "cvrvrvr"],
      [6, "ናፈኩህ", "vcvcvc"],
      [7, "ናፍቄ ነበር", "vrcvrco"],
      [8, "ፍቅር እንደዚ ነው", "vcrvrcr"],
      [9, "ፍቅሩን ሳየው", "vcvcvcvc"],
      [10, "አመሰግናለሁ", "vcvcvc"],
      [11, "በደግነቱ", "cvrcvrcbc"],
      [12, "ከቶ ሰው እንደሚያይ", "vcvcvcvc"],
      [13, "ቅዱስ", "vrcvrcvrcvrc"],
      [14, "የለህም ስል", "vrcvrcvrcvrc"],
      [15, "የጠራሁት እግዚአብሄር", "cvrcvrcvrcvrc"],
      [17, "ይውጣ ድንቅ ዜማ", "vrcvrcvrc"],
      [19, "ቃል ስጋ ሆኖ", "vrcvcvrc"],
      [20, "የዓለም ታላቅ", "vrcvrcvrcvrc"],
    ]);
  });

  it("reads songs 23–25", () => {
    expect(summary(fixture("songs-23-25.txt"))).toEqual([
      [23, "ያህዌ", "vrcvrcvrc"],
      [24, "ትላንት የረዳኸኝ", "cvcvcvcvc"],
      [25, "ትችላለህ", "ivcvcvc"],
    ]);
  });

  it("reads songs 26–29 copied straight from a Telegram chat", () => {
    const songs = parseBulkImportText(fixture("songs-26-29-telegram.txt"));
    expect(songs.map((s) => [s.number, s.title, shape(s.lyrics)])).toEqual([
      [26, "ልቤ መልካም ነገር", "cvrcvrcvrc"],
      [27, "ሚሳንህ የለም", "vcvcvcvcv"],
      [28, "አንተ አግዚአብሔር ነህ", "vcrvcrvcrvr"],
      [29, "እንዳመሰግንህ", "vcvcvcvc"],
    ]);
    expect(songs.every((s) => !s.titleIsGuess && !s.rawBlock.includes("Choir Member"))).toBe(true);
    expect(songs[0].lyrics[1].text).toBe(
      "እድል አገኘች ልታወራህ ምላሴ\nቀን መጣላት ልትሰጥ ውዳሴ\nሃዘን ለቅሶ ተረሳና ዛሬ\nታዜማለች ለስምህ ዝማሬ\n\nየደስታ ጊዜን ለሰጠሃት\nበልቧ ዝማሬን ለሞላሃት\nከፍ ያለ ምስጋና ታኑርልህ\nበፊትህ ለክብረህ ትስገድልህ",
    );
  });

  it("never guesses a title when the header gives one", () => {
    const all = [...parseBulkImportText(fixture("songs-1-20.txt")), ...parseBulkImportText(fixture("songs-23-25.txt"))];
    expect(all.every((s) => !s.titleIsGuess)).toBe(true);
  });
});

describe("header", () => {
  it("takes Title: and No. lines", () => {
    const [song] = parseBulkImportText("Title: ድነት\nNo. 18\n\n1. line one\nline two");
    expect(song).toMatchObject({ title: "ድነት", number: 18, titleIsGuess: false });
    expect(song.lyrics).toEqual([{ type: "verse", label: "Verse 1", text: "line one\nline two" }]);
  });

  it("takes the exported layout: title line, then No. and Label: value lines", () => {
    const [song] = parseBulkImportText("ክብር ይሁን\nNo. 14\nKey: G\n\n1. a\nb", [{ name: "Key", type: "single_select" }]);
    expect(song).toMatchObject({ title: "ክብር ይሁን", number: 14 });
    expect(song.metadataGuesses).toEqual([{ fieldName: "Key", fieldType: "single_select", value: "G" }]);
  });

  it("maps known aliases and keeps unknown labels as Notes", () => {
    const [song] = parseBulkImportText("Song\nTime sign: 6/8\nComposer: Someone\n\n1. a");
    expect(song.metadataGuesses).toEqual([
      { fieldName: "Time Signature", fieldType: "single_select", value: "6/8" },
      { fieldName: "Notes", fieldType: "text", value: "Composer: Someone" },
    ]);
  });

  it("guesses the title from the first line when there is no header", () => {
    const [song] = parseBulkImportText("1. ከብዙ እግረ መንገድ\nline two");
    expect(song).toMatchObject({ title: "ከብዙ እግረ መንገድ", titleIsGuess: true, number: null });
  });

  it("reads the older 🎤 tag layout", () => {
    const [song] = parseBulkImportText("🎤Title, ቅዱስ\n🎤Key, D.\nfirst line\nsecond line");
    expect(song).toMatchObject({ title: "ቅዱስ", titleIsGuess: false });
    expect(song.metadataGuesses).toEqual([{ fieldName: "Key", fieldType: "single_select", value: "D" }]);
  });
});

describe("sections", () => {
  it("reads አዝ as a chorus, with trailing dots or colons", () => {
    const [song] = parseBulkImportText("T\nNo. 1\n\n1. v\n\nአዝ....\nc1\nc2");
    expect(song.lyrics[1]).toEqual({ type: "chorus", label: "Chorus", text: "c1\nc2" });
  });

  it("repeats the last chorus for a bare አዝ", () => {
    const [song] = parseBulkImportText("T\nNo. 1\n\nአዝ\nc1\n\n1. v1\n\nአዝ\n\n2. v2\n\nአዝ");
    expect(shape(song.lyrics)).toBe("cvcvc");
    expect(song.lyrics[2]).toEqual(song.lyrics[0]);
    expect(song.lyrics[4]).toEqual(song.lyrics[0]);
  });

  it("turns an indented paragraph into the previous section's response", () => {
    const [song] = parseBulkImportText("T\nNo. 1\n\n1. call one\ncall two\n\n    answer one\n    answer two");
    expect(song.lyrics).toEqual([
      { type: "verse", label: "Verse 1", text: "call one\ncall two\n\nanswer one\nanswer two" },
    ]);
  });

  it("reads Intro, Bridge, Outro and Ending headings", () => {
    const [song] = parseBulkImportText("T\nNo. 1\n\nIntro\ni\n\n1. v\n\nBridge:\nb\n\nEnding\ne");
    expect(song.lyrics.map((l) => l.type)).toEqual(["intro", "verse", "bridge", "outro"]);
  });

  it("makes unnumbered paragraphs the chorus when verses are numbered", () => {
    const [song] = parseBulkImportText("T\nNo. 1\n\n1. v1\n\nrefrain\n\n2. v2");
    expect(song.lyrics.map((l) => [l.type, l.label])).toEqual([
      ["verse", "Verse 1"],
      ["chorus", "Chorus"],
      ["verse", "Verse 2"],
    ]);
  });

  it("leaves unnumbered paragraphs as verses when no verse is numbered", () => {
    const [song] = parseBulkImportText("T\nNo. 1\n\nfirst\n\nsecond");
    expect(song.lyrics.map((l) => l.type)).toEqual(["verse", "verse"]);
  });

  it("accepts 1) as a verse number", () => {
    const [song] = parseBulkImportText("T\nNo. 1\n\n1) a");
    expect(song.lyrics[0]).toEqual({ type: "verse", label: "Verse 1", text: "a" });
  });
});

describe("named parts", () => {
  const parts = (raw: string) => parseBulkImportText(raw)[0].lyrics.map((l) => [l.type, l.label, l.text]);

  it("starts a part at Verse, Pre-Chorus and Chorus lines with no blank line", () => {
    expect(parts("Song\nopening line\nVerse 1\nv one\nPre-Chorus\nlift\nChorus\nsing\nverse 3 part 2\nv three")).toEqual([
      ["verse", undefined, "Song\nopening line"],
      ["verse", "Verse 1", "v one"],
      ["other", "Pre-Chorus", "lift"],
      ["chorus", "Chorus", "sing"],
      ["verse", "Verse 3 Part 2", "v three"],
    ]);
  });

  it("applies a heading on its own to the paragraph after it", () => {
    expect(parts("Song\nNo. 1\n\nVerse 2\n\nv two\n\nBridge\n\nover")).toEqual([
      ["verse", "Verse 2", "v two"],
      ["bridge", undefined, "over"],
    ]);
  });

  it("repeats the chorus for a bare Chorus line inside a verse", () => {
    expect(parts("Song\nNo. 1\n\nChorus\nsing\nVerse 1\nv\nChorus").map((p) => p[0])).toEqual(["chorus", "verse", "chorus"]);
  });

  it("guesses the title from the first lyric line, not a heading", () => {
    expect(parseBulkImportText("Verse 1\nfirst words")[0].title).toBe("first words");
  });
});

describe("splitting songs", () => {
  it("splits on ---", () => {
    expect(parseBulkImportText("A\nNo. 1\n\n1. a\n---\nB\nNo. 2\n\n1. b")).toHaveLength(2);
  });

  it("keeps verses spaced by two blank lines in one song", () => {
    const songs = parseBulkImportText("Name\n\na one\na two\n\n\nb one\nb two\n\n\n\nc one\nc two");
    expect(songs).toHaveLength(1);
    expect(songs[0].lyrics).toHaveLength(3);
  });

  it("reads an indented verse set well apart as its own part, not a response", () => {
    const [song] = parseBulkImportText("Name\n\nfirst\n\n\n    second\n    more\n\n    answer");
    expect(song.lyrics.map((l) => l.text)).toEqual(["first", "second\nmore\n\nanswer"]);
  });

  it("splits after two blank lines when a title or header follows", () => {
    expect(parseBulkImportText("A\n\nwords\n\n\nB\n\nmore words")).toHaveLength(2);
    expect(parseBulkImportText("A\n\nwords\n\n\nB\nNo. 2\n\nmore words")).toHaveLength(2);
  });

  it.each([
    "B\n1. one\ntwo",
    "26. B\n1. one\ntwo",
    "B\nአዝ\nrefrain",
    "Psalm 23: The Shepherd\n\n1. one",
    "A title that runs on well past sixty characters, which some song titles really do\n\n1. one",
  ])("splits after two blank lines before %j", (second) => {
    expect(parseBulkImportText(`A\n\nwords\n\n\n${second}`)).toHaveLength(2);
  });

  it("keeps a bare chorus line as written when there is no marked chorus to repeat", () => {
    const [song] = parseBulkImportText("A\nNo. 1\n\n1. v\nአዝ");
    expect(song.lyrics).toEqual([{ type: "verse", label: "Verse 1", text: "v\nአዝ" }]);
  });

  it("splits on verses numbered from 1 again after two blank lines, not one", () => {
    expect(parseBulkImportText("1. a\n\n2. b")).toHaveLength(1);
    expect(parseBulkImportText("1. a\n\n\n1. b")).toHaveLength(2);
  });

  it("keeps a lone title line with the lyrics after it", () => {
    const songs = parseBulkImportText("የማይመረመር\n\n\n1. first line\nsecond line");
    expect(songs).toHaveLength(1);
    expect(songs[0]).toMatchObject({ title: "የማይመረመር", titleIsGuess: false });
    expect(songs[0].lyrics).toHaveLength(1);
  });

  it("handles Windows line endings", () => {
    const songs = parseBulkImportText("Title: A\r\nNo. 3\r\n\r\n1. a\r\n---\r\nTitle: B\r\nNo. 4\r\n\r\n1. b");
    expect(songs.map((s) => [s.title, s.number])).toEqual([
      ["A", 3],
      ["B", 4],
    ]);
  });

  it("returns nothing for blank input", () => {
    expect(parseBulkImportText("  \n\n  ")).toEqual([]);
  });
});
