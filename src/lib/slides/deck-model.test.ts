import { describe, expect, it } from "vitest";
import {
  addFreeSlide,
  addSongs,
  applyLook,
  defaultArrangement,
  deleteSlide,
  emptyDeck,
  mergeWithNext,
  moveFirstLineToPrevious,
  moveLastLineToNext,
  moveSlide,
  moveSong,
  newSongEntry,
  refreshSongSnapshot,
  removeSong,
  renderSlides,
  resetAllLooks,
  setArrangement,
  setMaxLines,
  setSlideLines,
  splitSlide,
} from "./deck-model";
import { chunkLines } from "./chunk-lines";
import { DEFAULT_STYLE, slideStyle, type DeckDoc, type DeckSlide } from "./types";
import type { LyricsSection } from "@/types/song";

const VERSE_1: LyricsSection = { type: "verse", label: "Verse 1", text: "v1a\nv1b" };
const VERSE_2: LyricsSection = { type: "verse", label: "Verse 2", text: "v2a\nv2b" };
const CHORUS: LyricsSection = { type: "chorus", label: "Chorus", text: "ca\ncb" };

const songA = { id: "a", number: 1, title: "Song A", lyrics: [VERSE_1, CHORUS, VERSE_2], updated_at: "2026-01-01" };
const songB = { id: "b", number: 2, title: "Song B", lyrics: [{ type: "verse" as const, text: "b1\nb2\nb3\nb4\nb5" }], updated_at: "2026-01-01" };

// Deck title, Song A (title + 4 lyric slides), Song B (title + 2), closing.
function deck(): DeckDoc {
  return addSongs({ ...emptyDeck(), maxLinesPerSlide: 4 }, [newSongEntry(songA), newSongEntry(songB)]);
}

const kinds = (doc: DeckDoc) => doc.slides.map((s) => s.kind);
const linesAt = (doc: DeckDoc, i: number) => (doc.slides[i] as Extract<DeckSlide, { lines: string[] }>).lines;
const keyOf = (doc: DeckDoc, i: number) => (doc.slides[i] as { songKey?: string }).songKey;

describe("chunkLines", () => {
  it("splits into slides of at most maxLines, skipping blank lines", () => {
    expect(chunkLines("1\n2\n\n3\n4\n5", 2)).toEqual([["1", "2"], ["3", "4"], ["5"]]);
    expect(chunkLines("", 4)).toEqual([[]]);
  });
});

describe("defaultArrangement", () => {
  it("repeats a single chorus after every verse", () => {
    expect(defaultArrangement([CHORUS, VERSE_1, VERSE_2]).map((a) => a.type)).toEqual([
      "chorus",
      "verse",
      "chorus",
      "verse",
      "chorus",
    ]);
  });

  it("doesn't add a chorus where the song already has it", () => {
    expect(defaultArrangement([VERSE_1, CHORUS, VERSE_2, CHORUS]).map((a) => a.type)).toEqual([
      "verse",
      "chorus",
      "verse",
      "chorus",
    ]);
  });

  it("keeps stored order when there are two different choruses", () => {
    const other = { ...CHORUS, text: "other" };
    expect(defaultArrangement([VERSE_1, CHORUS, VERSE_2, other]).map((a) => a.text)).toEqual([
      VERSE_1.text,
      CHORUS.text,
      VERSE_2.text,
      "other",
    ]);
  });
});

describe("songs in a deck", () => {
  it("puts songs between the deck title and the closing slide", () => {
    expect(kinds(deck())).toEqual([
      "deck-title",
      "song-title",
      "lyrics",
      "lyrics",
      "lyrics",
      "lyrics",
      "song-title",
      "lyrics",
      "lyrics",
      "closing",
    ]);
    expect(linesAt(deck(), 7)).toEqual(["b1", "b2", "b3", "b4"]);
    expect(linesAt(deck(), 8)).toEqual(["b5"]);
  });

  it("removes a song's slides", () => {
    const doc = deck();
    const next = removeSong(doc, doc.songs[0].key);
    expect(next.songs.map((s) => s.title)).toEqual(["Song B"]);
    expect(kinds(next)).toEqual(["deck-title", "song-title", "lyrics", "lyrics", "closing"]);
  });

  it("moves a song with the free slides that follow it", () => {
    let doc = deck();
    doc = addFreeSlide(doc, 5, "blank"); // after Song A's last slide
    const moved = moveSong(doc, 0, 1);
    expect(moved.songs.map((s) => s.title)).toEqual(["Song B", "Song A"]);
    expect(kinds(moved)).toEqual([
      "deck-title",
      "song-title",
      "lyrics",
      "lyrics",
      "song-title",
      "lyrics",
      "lyrics",
      "lyrics",
      "lyrics",
      "blank",
      "closing",
    ]);
  });

  it("regenerates an untouched song when its order changes", () => {
    const doc = deck();
    const key = doc.songs[0].key;
    const onlyChorus = setArrangement(doc, key, [{ id: "x", type: "chorus", text: "ca\ncb" }]);
    expect(onlyChorus.slides.filter((s) => (s as { songKey?: string }).songKey === key)).toHaveLength(2);
  });

  it("waits for a decision before regenerating a hand-edited song", () => {
    const doc = setSlideLines(deck(), 2, "edited");
    const key = doc.songs[0].key;
    expect(doc.songs[0].slidesEdited).toBe(true);
    const next = setArrangement(doc, key, [{ id: "x", type: "chorus", text: "ca" }]);
    expect(next.songs[0].pendingRegen).toBe(true);
    expect(linesAt(next, 2)).toEqual(["edited"]);
  });

  it("re-chunks untouched songs when the line limit changes", () => {
    const next = setMaxLines(deck(), 5);
    expect(next.slides.filter((s) => keyOf(next, next.slides.indexOf(s)) === next.songs[1].key)).toHaveLength(2);
    expect(linesAt(next, next.slides.length - 2)).toEqual(["b1", "b2", "b3", "b4", "b5"]);
  });

  it("takes a song's new lyrics and drops its slide edits", () => {
    const doc = setSlideLines(deck(), 2, "edited");
    const next = refreshSongSnapshot(doc, doc.songs[0].key, {
      ...songA,
      title: "Song A (new)",
      lyrics: [VERSE_1],
      updated_at: "2026-02-01",
    });
    expect(next.songs[0]).toMatchObject({ title: "Song A (new)", songUpdatedAt: "2026-02-01", slidesEdited: false });
    expect(linesAt(next, 2)).toEqual(["v1a", "v1b"]);
  });
});

describe("slide editing", () => {
  it("moves the last line to the next slide of the same song", () => {
    const next = moveLastLineToNext(deck(), 7);
    expect(linesAt(next, 7)).toEqual(["b1", "b2", "b3"]);
    expect(linesAt(next, 8)).toEqual(["b4", "b5"]);
  });

  it("creates a slide when the next one belongs to another song", () => {
    const doc = deck();
    const next = moveLastLineToNext(doc, 5); // Song A's last slide; Song B's title follows
    expect(linesAt(next, 5)).toEqual(["ca"]);
    expect(linesAt(next, 6)).toEqual(["cb"]);
    expect(keyOf(next, 6)).toBe(doc.songs[0].key);
  });

  it("moves the first line to the previous slide", () => {
    const next = moveFirstLineToPrevious(deck(), 3);
    expect(linesAt(next, 2)).toEqual(["v1a", "v1b", "ca"]);
    expect(linesAt(next, 3)).toEqual(["cb"]);
  });

  it("splits a slide in the middle and merges it back", () => {
    const split = splitSlide(deck(), 7);
    expect(linesAt(split, 7)).toEqual(["b1", "b2"]);
    expect(linesAt(split, 8)).toEqual(["b3", "b4"]);
    expect(linesAt(mergeWithNext(split, 7), 7)).toEqual(["b1", "b2", "b3", "b4"]);
  });

  it("never moves or deletes the deck title and closing slides", () => {
    const doc = deck();
    expect(moveSlide(doc, 0, 1)).toBe(doc);
    expect(moveSlide(doc, 1, -1)).toBe(doc);
    expect(moveSlide(doc, 8, 1)).toBe(doc);
    expect(deleteSlide(doc, doc.slides.length - 1)).toBe(doc);
  });

  it("marks a song as hand-edited when one of its slides changes", () => {
    const next = deleteSlide(deck(), 8);
    expect(next.songs.map((s) => s.slidesEdited)).toEqual([false, true]);
  });
});

describe("renderSlides", () => {
  it("fills in titles and drops blank lines", () => {
    let doc = { ...deck(), title: "", closingPhrase: "ተባረኩ" };
    doc = setSlideLines(doc, 7, "b1\n\nb2");
    const slides = renderSlides(doc);
    expect(slides[0]).toMatchObject({ kind: "title", title: "Songs" });
    expect(slides[1]).toMatchObject({ kind: "title", title: "Song A" });
    expect(slides[7]).toMatchObject({ kind: "lyrics", lines: ["b1", "b2"] });
    expect(slides.at(-1)).toMatchObject({ kind: "title", title: "ተባረኩ" });
  });
});

describe("looks", () => {
  it("changes the whole deck and clears per-slide values for that setting", () => {
    const doc = deck();
    const picked = applyLook(doc, DEFAULT_STYLE, [doc.slides[2].id], { textColor: "#ff0000" });
    const all = applyLook(picked, DEFAULT_STYLE, "all", { textColor: "#00ff00" });
    expect(all.style?.textColor).toBe("#00ff00");
    expect(all.slides[2].override).toBeUndefined();
  });

  it("applies only the settings that make sense for each selected slide", () => {
    const doc = deck();
    const ids = [doc.slides[1].id, doc.slides[2].id]; // a title slide and a lyric slide
    const next = applyLook(doc, DEFAULT_STYLE, ids, { lyricsAlign: "left", titleLayout: "centered" });
    expect(next.slides[1].override).toEqual({ titleLayout: "centered" });
    expect(next.slides[2].override).toEqual({ lyricsAlign: "left" });
    expect(next.songs[0].slidesEdited).toBe(true);
  });

  it("resets every look to the house style", () => {
    const doc = deck();
    const styled = applyLook(applyLook(doc, DEFAULT_STYLE, "all", { fontFace: "Nyala" }), DEFAULT_STYLE, [doc.slides[2].id], {
      lyricsFontSize: 60,
    });
    const reset = resetAllLooks(styled);
    expect(reset.style).toBeNull();
    expect(reset.slides.every((s) => !s.override)).toBe(true);
  });

  it("hides the background image on a slide that asks for it", () => {
    const style = { ...DEFAULT_STYLE, backgroundImagePath: "backgrounds/x.png" };
    expect(slideStyle(style, { hideBackgroundImage: true }).backgroundImagePath).toBeNull();
    expect(slideStyle(style, { textColor: "#ffffff" })).toMatchObject({
      textColor: "#ffffff",
      backgroundImagePath: "backgrounds/x.png",
    });
  });
});
