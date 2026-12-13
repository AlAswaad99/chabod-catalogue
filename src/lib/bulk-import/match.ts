import { foldForSearch } from "@/lib/search/geez";
import type { LyricsSection, SongCollection } from "@/types/song";

/** What the import page knows about each song already in the catalogue. */
export interface CatalogueSong {
  id: string;
  /** Choir when omitted. */
  collection?: SongCollection;
  number: number;
  title: string;
  /** First line of each section, as written. */
  firstLines: string[];
}

export type MatchReason = "same-title-and-lyrics" | "same-lyrics" | "same-title" | "similar-title";

export interface SongMatch {
  songId: string;
  reason: MatchReason;
  /** A shared lyric line: safe to act on by default. Title-only matches are not. */
  strong: boolean;
}

export type MatchChoice = "skip" | "renumber" | "replace" | "new";

const MIN_LINE_LETTERS = 6;
const MIN_CONTAINED_TITLE = 4;

// Letters only, Ge'ez variants folded: "ወደ ቅዱሱ መቅደሱ (2*)" and "ወደቅዱሱ መቅደሱ" agree.
export function matchKey(s: string): string {
  return foldForSearch(s)
    .replace(/\([^)]*\)/g, "")
    .replace(/[^\p{L}]+/gu, "");
}

export function sectionFirstLines(sections: LyricsSection[]): string[] {
  return sections.map((s) => (s.text.split("\n").find((l) => l.trim() !== "") ?? "").trim()).filter(Boolean);
}

function lineKeys(lines: string[]): Set<string> {
  return new Set(lines.map(matchKey).filter((k) => k.length >= MIN_LINE_LETTERS));
}

const SCORE: Record<MatchReason, number> = {
  "same-title-and-lyrics": 4,
  "same-lyrics": 3,
  "same-title": 2,
  "similar-title": 1,
};

// The catalogue song a pasted song most likely is: a shared section first
// line beats a shared title, which beats one title containing the other.
// Both collections are searched; ties go to the one being imported into, then
// to the lowest number.
export function findMatch(
  draft: { title: string; lyrics: LyricsSection[] },
  catalogue: CatalogueSong[],
  into: SongCollection = "choir",
): SongMatch | null {
  const title = matchKey(draft.title);
  const lines = lineKeys(sectionFirstLines(draft.lyrics));
  let best: { song: CatalogueSong; reason: MatchReason } | null = null;

  for (const song of catalogue) {
    const other = matchKey(song.title);
    const sameTitle = title !== "" && title === other;
    const [shorter, longer] = title.length <= other.length ? [title, other] : [other, title];
    const similarTitle = !sameTitle && shorter.length >= MIN_CONTAINED_TITLE && longer.includes(shorter);
    const sharesLine = [...lineKeys(song.firstLines)].some((k) => lines.has(k));

    const reason: MatchReason | null =
      sameTitle && sharesLine
        ? "same-title-and-lyrics"
        : sharesLine
          ? "same-lyrics"
          : sameTitle
            ? "same-title"
            : similarTitle
              ? "similar-title"
              : null;
    if (!reason) continue;

    const elsewhere = (s: CatalogueSong) => Number((s.collection ?? "choir") !== into);
    const better =
      !best ||
      SCORE[reason] > SCORE[best.reason] ||
      (SCORE[reason] === SCORE[best.reason] &&
        (elsewhere(song) - elsewhere(best.song) || song.number - best.song.number) < 0);
    if (better) best = { song, reason };
  }

  if (!best) return null;
  const strong = best.reason === "same-title-and-lyrics" || best.reason === "same-lyrics";
  return { songId: best.song.id, reason: best.reason, strong };
}

// What may be done about a match. A song in the other collection is never
// changed, and only admins change a number.
export function allowedChoices(sameCollection: boolean, isAdmin: boolean): MatchChoice[] {
  if (!sameCollection) return ["skip", "new"];
  return isAdmin ? ["skip", "renumber", "replace", "new"] : ["skip", "replace", "new"];
}

// Strong match: give it the pasted number if that differs, else leave it.
// A title-only match may be a different song, so it imports as new.
export function defaultChoice(
  match: SongMatch,
  pastedNumber: number | null,
  currentNumber: number,
  sameCollection = true,
): MatchChoice {
  if (!match.strong) return "new";
  return sameCollection && pastedNumber !== null && pastedNumber !== currentNumber ? "renumber" : "skip";
}
