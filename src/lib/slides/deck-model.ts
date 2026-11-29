// Pure functions over a DeckDoc: building song slides, the slide editing
// operations, and turning a deck into the slides the PowerPoint builder draws.
// No React, no I/O — the editor calls these and stores the result.

import type { LyricsSection } from "@/types/song";
import { chunkLines } from "./chunk-lines";
import {
  CHOIR_NAME,
  type ArrangedItem,
  type DeckDoc,
  type DeckSlide,
  type DeckSongEntry,
  type RenderSlide,
  type DeckStyle,
  type SlideOverride,
} from "./types";

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function emptyDeck(): DeckDoc {
  return {
    version: 1,
    title: "",
    date: todayIso(),
    closingPhrase: "ተባረኩ",
    maxLinesPerSlide: 4,
    songs: [],
    slides: [
      { id: newId(), kind: "deck-title" },
      { id: newId(), kind: "closing" },
    ],
    style: null,
  };
}

// Default performance order: stored order, with a single chorus
// auto-repeated after every verse (matching the choir's own reference deck)
// — skipped where the admin already placed that chorus right there in the
// stored data. Ambiguous cases (zero or multiple distinct choruses) are
// left as plain stored order rather than guessed.
export function defaultArrangement(lyrics: LyricsSection[]): ArrangedItem[] {
  const choruses = lyrics.filter((s) => s.type === "chorus");
  const singleChorus = choruses.length === 1 ? choruses[0] : null;

  const result: ArrangedItem[] = [];
  lyrics.forEach((section, i) => {
    result.push({ id: newId(), type: section.type, text: section.text });
    if (singleChorus && section.type === "verse") {
      const next = lyrics[i + 1];
      const nextIsChorus =
        next && next.type === "chorus" && next.text === singleChorus.text;
      if (!nextIsChorus) {
        result.push({ id: newId(), type: "chorus", text: singleChorus.text });
      }
    }
  });
  return result;
}

export function songSlides(
  entry: DeckSongEntry,
  maxLines: number,
): DeckSlide[] {
  const slides: DeckSlide[] = [
    { id: newId(), kind: "song-title", songKey: entry.key, title: entry.title },
  ];
  for (const item of entry.arranged) {
    for (const chunk of chunkLines(item.text, maxLines)) {
      if (chunk.length > 0)
        slides.push({
          id: newId(),
          kind: "lyrics",
          songKey: entry.key,
          lines: chunk,
        });
    }
  }
  return slides;
}

export function newSongEntry(song: {
  id: string;
  number: number;
  title: string;
  lyrics: LyricsSection[];
  updated_at: string;
}): DeckSongEntry {
  return {
    key: newId(),
    songId: song.id,
    number: song.number,
    title: song.title,
    lyrics: song.lyrics,
    songUpdatedAt: song.updated_at,
    arranged: defaultArrangement(song.lyrics),
    slidesEdited: false,
    pendingRegen: false,
  };
}

const songKeyOf = (s: DeckSlide): string | null =>
  "songKey" in s ? s.songKey : null;

function closingIndex(slides: DeckSlide[]): number {
  const i = slides.findIndex((s) => s.kind === "closing");
  return i === -1 ? slides.length : i;
}

// ── songs ─────────────────────────────────────────────────────────────────

export function addSongs(doc: DeckDoc, entries: DeckSongEntry[]): DeckDoc {
  const slides = [...doc.slides];
  const at = closingIndex(slides);
  slides.splice(
    at,
    0,
    ...entries.flatMap((e) => songSlides(e, doc.maxLinesPerSlide)),
  );
  return { ...doc, songs: [...doc.songs, ...entries], slides };
}

export function removeSong(doc: DeckDoc, key: string): DeckDoc {
  return {
    ...doc,
    songs: doc.songs.filter((s) => s.key !== key),
    slides: doc.slides.filter((s) => songKeyOf(s) !== key),
  };
}

/** Replaces a song's slides with freshly generated ones, in the same place. */
export function regenerateSong(doc: DeckDoc, key: string): DeckDoc {
  const entry = doc.songs.find((s) => s.key === key);
  if (!entry) return doc;
  const first = doc.slides.findIndex((s) => songKeyOf(s) === key);
  const kept = doc.slides.filter((s) => songKeyOf(s) !== key);
  const at = first === -1 ? closingIndex(kept) : Math.min(first, kept.length);
  kept.splice(at, 0, ...songSlides(entry, doc.maxLinesPerSlide));
  return {
    ...doc,
    slides: kept,
    songs: doc.songs.map((s) =>
      s.key === key ? { ...s, slidesEdited: false, pendingRegen: false } : s,
    ),
  };
}

/** New sung order. Untouched songs regenerate; hand-edited ones wait for a decision. */
export function setArrangement(
  doc: DeckDoc,
  key: string,
  arranged: ArrangedItem[],
): DeckDoc {
  const entry = doc.songs.find((s) => s.key === key);
  if (!entry) return doc;
  const next = {
    ...doc,
    songs: doc.songs.map((s) => (s.key === key ? { ...s, arranged } : s)),
  };
  return entry.slidesEdited
    ? {
        ...next,
        songs: next.songs.map((s) =>
          s.key === key ? { ...s, pendingRegen: true } : s,
        ),
      }
    : regenerateSong(next, key);
}

export function setMaxLines(doc: DeckDoc, maxLinesPerSlide: number): DeckDoc {
  let next: DeckDoc = { ...doc, maxLinesPerSlide };
  for (const s of doc.songs) {
    next = s.slidesEdited
      ? {
          ...next,
          songs: next.songs.map((x) =>
            x.key === s.key ? { ...x, pendingRegen: true } : x,
          ),
        }
      : regenerateSong(next, s.key);
  }
  return next;
}

/** Takes the current lyrics of a song that changed since it was added (discards its slide edits). */
export function refreshSongSnapshot(
  doc: DeckDoc,
  key: string,
  song: {
    title: string;
    number: number;
    lyrics: LyricsSection[];
    updated_at: string;
  },
): DeckDoc {
  const next: DeckDoc = {
    ...doc,
    songs: doc.songs.map((s) =>
      s.key === key
        ? {
            ...s,
            title: song.title,
            number: song.number,
            lyrics: song.lyrics,
            songUpdatedAt: song.updated_at,
            arranged: defaultArrangement(song.lyrics),
          }
        : s,
    ),
  };
  return regenerateSong(next, key);
}

// Moves a whole song (its slides, plus any free slides that follow them) up or
// down past its neighbour. Free slides before the first song stay at the top.
export function moveSong(doc: DeckDoc, index: number, dir: -1 | 1): DeckDoc {
  const j = index + dir;
  if (j < 0 || j >= doc.songs.length) return doc;
  const songs = [...doc.songs];
  [songs[index], songs[j]] = [songs[j], songs[index]];

  const head: DeckSlide[] = [];
  const blocks = new Map<string, DeckSlide[]>();
  let tail: DeckSlide | null = null;
  let current: string | null = null;
  for (const slide of doc.slides) {
    if (slide.kind === "closing") {
      tail = slide;
      continue;
    }
    const key = songKeyOf(slide);
    if (key) current = key;
    if (current === null) head.push(slide);
    else blocks.set(current, [...(blocks.get(current) ?? []), slide]);
  }
  const slides = [
    ...head,
    ...songs.flatMap((s) => blocks.get(s.key) ?? []),
    ...(tail ? [tail] : []),
  ];
  return { ...doc, songs, slides };
}

// ── slide editing ─────────────────────────────────────────────────────────

function markEdited(
  doc: DeckDoc,
  slides: DeckSlide[],
  ...touched: (DeckSlide | undefined)[]
): DeckDoc {
  const keys = new Set(
    touched.map((s) => (s ? songKeyOf(s) : null)).filter(Boolean) as string[],
  );
  return {
    ...doc,
    slides,
    songs: keys.size
      ? doc.songs.map((s) =>
          keys.has(s.key) ? { ...s, slidesEdited: true } : s,
        )
      : doc.songs,
  };
}

const hasLines = (
  s: DeckSlide | undefined,
): s is Extract<DeckSlide, { lines: string[] }> =>
  !!s && (s.kind === "lyrics" || s.kind === "text");

export function setSlideLines(
  doc: DeckDoc,
  index: number,
  text: string,
): DeckDoc {
  const slide = doc.slides[index];
  if (!hasLines(slide)) return doc;
  const slides = [...doc.slides];
  slides[index] = { ...slide, lines: text.split("\n") };
  return markEdited(doc, slides, slide);
}

export function setSongTitleSlide(
  doc: DeckDoc,
  index: number,
  title: string,
): DeckDoc {
  const slide = doc.slides[index];
  if (slide?.kind !== "song-title") return doc;
  const slides = [...doc.slides];
  slides[index] = { ...slide, title };
  return markEdited(doc, slides, slide);
}

/** Moves the last line of a slide to the start of the next one (creating it if needed). */
export function moveLastLineToNext(doc: DeckDoc, index: number): DeckDoc {
  const slide = doc.slides[index];
  if (!hasLines(slide) || slide.lines.length < 2) return doc;
  const slides = [...doc.slides];
  const line = slide.lines[slide.lines.length - 1];
  slides[index] = { ...slide, lines: slide.lines.slice(0, -1) };
  const next = slides[index + 1];
  if (hasLines(next) && songKeyOf(next) === songKeyOf(slide)) {
    slides[index + 1] = { ...next, lines: [line, ...next.lines] };
  } else {
    slides.splice(index + 1, 0, { ...slide, id: newId(), lines: [line] });
  }
  return markEdited(doc, slides, slide);
}

/** Moves the first line of a slide to the end of the previous one (creating it if needed). */
export function moveFirstLineToPrevious(doc: DeckDoc, index: number): DeckDoc {
  const slide = doc.slides[index];
  if (!hasLines(slide) || slide.lines.length < 2) return doc;
  const slides = [...doc.slides];
  const line = slide.lines[0];
  slides[index] = { ...slide, lines: slide.lines.slice(1) };
  const prev = slides[index - 1];
  if (hasLines(prev) && songKeyOf(prev) === songKeyOf(slide)) {
    slides[index - 1] = { ...prev, lines: [...prev.lines, line] };
  } else {
    slides.splice(index, 0, { ...slide, id: newId(), lines: [line] });
  }
  return markEdited(doc, slides, slide);
}

/** Splits a slide in two at `atLine` (default: the middle). */
export function splitSlide(
  doc: DeckDoc,
  index: number,
  atLine?: number,
): DeckDoc {
  const slide = doc.slides[index];
  if (!hasLines(slide) || slide.lines.length < 2) return doc;
  const at = Math.min(
    Math.max(atLine ?? Math.ceil(slide.lines.length / 2), 1),
    slide.lines.length - 1,
  );
  const slides = [...doc.slides];
  slides.splice(
    index,
    1,
    { ...slide, lines: slide.lines.slice(0, at) },
    { ...slide, id: newId(), lines: slide.lines.slice(at) },
  );
  return markEdited(doc, slides, slide);
}

export function canMergeWithNext(doc: DeckDoc, index: number): boolean {
  return hasLines(doc.slides[index]) && hasLines(doc.slides[index + 1]);
}

export function mergeWithNext(doc: DeckDoc, index: number): DeckDoc {
  const slide = doc.slides[index];
  const next = doc.slides[index + 1];
  if (!hasLines(slide) || !hasLines(next)) return doc;
  const slides = [...doc.slides];
  slides.splice(index, 2, { ...slide, lines: [...slide.lines, ...next.lines] });
  return markEdited(doc, slides, slide, next);
}

export function isFixedSlide(slide: DeckSlide | undefined): boolean {
  return slide?.kind === "deck-title" || slide?.kind === "closing";
}

/** Moves one slide; the deck title stays first and the closing slide stays last. */
export function moveSlide(doc: DeckDoc, index: number, dir: -1 | 1): DeckDoc {
  const j = index + dir;
  const slide = doc.slides[index];
  if (
    !slide ||
    isFixedSlide(slide) ||
    j < 0 ||
    j >= doc.slides.length ||
    isFixedSlide(doc.slides[j])
  )
    return doc;
  const slides = [...doc.slides];
  [slides[index], slides[j]] = [slides[j], slides[index]];
  return markEdited(doc, slides, slide);
}

export function deleteSlide(doc: DeckDoc, index: number): DeckDoc {
  const slide = doc.slides[index];
  if (!slide || isFixedSlide(slide)) return doc;
  return markEdited(
    doc,
    doc.slides.filter((_, i) => i !== index),
    slide,
  );
}

/** Adds a free slide (announcement / custom text, or blank) after `index`. */
export function addFreeSlide(
  doc: DeckDoc,
  index: number,
  kind: "text" | "blank",
): DeckDoc {
  const slides = [...doc.slides];
  const at = Math.min(index + 1, closingIndex(slides));
  slides.splice(
    at,
    0,
    kind === "text"
      ? { id: newId(), kind: "text", lines: ["New slide"] }
      : { id: newId(), kind: "blank" },
  );
  return { ...doc, slides };
}

// ── rendering ─────────────────────────────────────────────────────────────

/**
 * Sets (or with `null`, clears) one slide's own look. Like any slide edit it
 * counts as hand-editing that song, so regenerating its slides asks first.
 */
export function setSlideOverride(
  doc: DeckDoc,
  index: number,
  patch: SlideOverride | null,
): DeckDoc {
  const slide = doc.slides[index];
  if (!slide) return doc;
  const slides = [...doc.slides];
  const merged =
    patch === null ? undefined : { ...(slide.override ?? {}), ...patch };
  slides[index] = { ...slide, override: merged } as DeckSlide;
  return markEdited(doc, slides, slide);
}

export function renderSlides(doc: DeckDoc): RenderSlide[] {
  return doc.slides.map((slide) => ({
    ...renderOne(doc, slide),
    override: slide.override,
  }));
}

function renderOne(doc: DeckDoc, slide: DeckSlide): RenderSlide {
  switch (slide.kind) {
    case "deck-title":
      return {
        kind: "title",
        title: doc.title.trim() || "Songs",
        subtitle: CHOIR_NAME,
        date: formatDisplayDate(doc.date),
      };
    case "closing":
      return { kind: "title", title: doc.closingPhrase, subtitle: CHOIR_NAME };
    case "song-title":
      return { kind: "title", title: slide.title, subtitle: CHOIR_NAME };
    case "lyrics":
    case "text":
      return {
        kind: "lyrics",
        lines: slide.lines.filter((l) => l.trim() !== ""),
      };
    case "blank":
      return { kind: "blank" };
  }
}

// ── looks for a selection of slides ───────────────────────────────────────

/** A change to the look of the selected slides. */
export type LookPatch = Partial<DeckStyle> & { hideBackgroundImage?: boolean };

const LYRIC_KEYS = new Set(["lyricsAlign", "lyricsPosition", "lyricsFontSize"]);
const TITLE_KEYS = new Set(["titleLayout", "titleFontSize", "accentColor"]);
const TEXT_KEYS = new Set(["fontFace", "textColor"]);
const ANY_KEYS = new Set(["backgroundColor", "hideBackgroundImage"]);

export type SlideGroup = "lyrics" | "title" | "blank";

export function slideGroup(slide: DeckSlide): SlideGroup {
  if (slide.kind === "lyrics" || slide.kind === "text") return "lyrics";
  if (slide.kind === "blank") return "blank";
  return "title";
}

/** Which look settings mean something on this kind of slide. */
export function appliesTo(slide: DeckSlide, key: string): boolean {
  if (ANY_KEYS.has(key)) return true;
  const group = slideGroup(slide);
  if (TEXT_KEYS.has(key)) return group !== "blank";
  if (LYRIC_KEYS.has(key)) return group === "lyrics";
  if (TITLE_KEYS.has(key)) return group === "title";
  return false;
}

function withoutKeys(override: SlideOverride | undefined, keys: string[]): SlideOverride | undefined {
  if (!override) return undefined;
  const next = { ...override } as Record<string, unknown>;
  for (const k of keys) delete next[k];
  return Object.values(next).some((v) => v !== undefined && v !== false) ? (next as SlideOverride) : undefined;
}

/**
 * Applies a look change to the selection.
 *  • "all": the deck's own look changes (it stops following the house style)
 *    and every slide drops its own value for those settings, so the change
 *    really shows everywhere.
 *  • a list of slide ids: the change is stored on just those slides, for the
 *    settings that apply to each slide's kind.
 */
export function applyLook(doc: DeckDoc, deckStyle: DeckStyle, target: "all" | string[], patch: LookPatch): DeckDoc {
  const keys = Object.keys(patch).filter((k) => (patch as Record<string, unknown>)[k] !== undefined);
  if (target === "all") {
    const { hideBackgroundImage: _ignored, ...styleChanges } = patch;
    void _ignored;
    return {
      ...doc,
      style: { ...deckStyle, ...styleChanges },
      slides: doc.slides.map((s) => {
        const override = withoutKeys(s.override, keys);
        return override === s.override ? s : ({ ...s, override } as DeckSlide);
      }),
    };
  }

  const ids = new Set(target);
  const touched: DeckSlide[] = [];
  const slides = doc.slides.map((s) => {
    if (!ids.has(s.id)) return s;
    const relevant = Object.fromEntries(keys.filter((k) => appliesTo(s, k)).map((k) => [k, (patch as Record<string, unknown>)[k]]));
    if (Object.keys(relevant).length === 0) return s;
    touched.push(s);
    const merged = { ...(s.override ?? {}), ...relevant } as SlideOverride;
    return { ...s, override: hasLook(merged) ? merged : undefined } as DeckSlide;
  });
  return markEdited(doc, slides, ...touched);
}

const hasLook = (o: SlideOverride) => Object.values(o).some((v) => v !== undefined && v !== false);

/** Every slide back to the deck look, and the deck back to the house style. */
export function resetAllLooks(doc: DeckDoc): DeckDoc {
  return {
    ...doc,
    style: null,
    slides: doc.slides.map((s) => (s.override ? ({ ...s, override: undefined } as DeckSlide) : s)),
  };
}
