import type { LyricsSection, LyricsSectionType } from "@/types/song";

export const CHOIR_NAME = "ካቦድ መዘምራን";

// ── Look ──────────────────────────────────────────────────────────────────

/** Title slides: "classic" = left aligned (the reference deck), "centered", or "right". */
export type TitleLayout = "classic" | "centered" | "right";

/** Where lyric (and custom text) slides place their lines vertically. */
export type LyricsPosition = "top" | "middle" | "bottom";

/** How lyric (and custom text) lines line up across the slide. */
export type LyricsAlign = "left" | "center" | "right";

export interface DeckStyle {
  /** PowerPoint font name; "" = PowerPoint's default. It must be installed on the presenting computer. */
  fontFace: string;
  /** Lyric text size in points (PowerPoint still shrinks to fit). */
  lyricsFontSize: number;
  /** Title size in points; 0 = automatic by title length. */
  titleFontSize: number;
  textColor: string; // "#RRGGBB"
  backgroundColor: string;
  accentColor: string;
  /** Storage path in the slide-assets bucket, or null. */
  backgroundImagePath: string | null;
  titleLayout: TitleLayout;
  lyricsPosition: LyricsPosition;
  lyricsAlign: LyricsAlign;
}

// Matches the choir's reference deck, i.e. what the generator produced before
// styles existed.
export const DEFAULT_STYLE: DeckStyle = {
  fontFace: "",
  lyricsFontSize: 54,
  titleFontSize: 0,
  textColor: "#000000",
  backgroundColor: "#FFFFFF",
  accentColor: "#158158",
  backgroundImagePath: null,
  titleLayout: "classic",
  lyricsPosition: "top",
  lyricsAlign: "center",
};

export const FONT_CHOICES: { value: string; label: string }[] = [
  { value: "", label: "PowerPoint default" },
  { value: "Nyala", label: "Nyala (Windows)" },
  { value: "Ebrima", label: "Ebrima (Windows)" },
  { value: "Noto Sans Ethiopic", label: "Noto Sans Ethiopic" },
  { value: "Noto Serif Ethiopic", label: "Noto Serif Ethiopic" },
  { value: "Abyssinica SIL", label: "Abyssinica SIL" },
];

export function withStyleDefaults(style: Partial<DeckStyle> | null | undefined): DeckStyle {
  return { ...DEFAULT_STYLE, ...(style ?? {}) };
}

// ── Deck document (what is saved) ─────────────────────────────────────────

export interface ArrangedItem {
  id: string;
  type: LyricsSectionType;
  text: string;
}

export interface DeckSongEntry {
  /** Stable key for this song within the deck (a song can appear twice). */
  key: string;
  songId: string;
  number: number;
  title: string;
  /** Snapshot of the song's lyrics when it was added or last updated. */
  lyrics: LyricsSection[];
  /** songs.updated_at at snapshot time, to notice later edits. */
  songUpdatedAt: string;
  /** Sung order: which sections, in which order, repeats included. */
  arranged: ArrangedItem[];
  /** True once any of this song's slides were edited by hand. */
  slidesEdited: boolean;
  /** Arrangement or line count changed after hand edits: waiting for "Regenerate". */
  pendingRegen: boolean;
}

export type DeckSlide =
  | { id: string; kind: "deck-title" }
  | { id: string; kind: "closing" }
  | { id: string; kind: "song-title"; songKey: string; title: string }
  | { id: string; kind: "lyrics"; songKey: string; lines: string[] }
  | { id: string; kind: "text"; lines: string[] }
  | { id: string; kind: "blank" };

export interface DeckDoc {
  version: 1;
  title: string;
  /** ISO date (yyyy-mm-dd) or "". */
  date: string;
  closingPhrase: string;
  maxLinesPerSlide: number;
  songs: DeckSongEntry[];
  slides: DeckSlide[];
  /** null = follow the house style. */
  style: DeckStyle | null;
}

// ── What the PowerPoint builder receives ─────────────────────────────────

export type RenderSlide =
  | { kind: "title"; title: string; subtitle: string; date?: string }
  | { kind: "lyrics"; lines: string[] }
  | { kind: "blank" };

export interface RenderSpec {
  fileName: string;
  style: DeckStyle;
  slides: RenderSlide[];
}
