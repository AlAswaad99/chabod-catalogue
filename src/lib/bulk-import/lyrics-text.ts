import { lyricsToText } from "@/lib/export/song-text";
import { parseLyricsText, partHeading } from "@/lib/bulk-import/parse";
import type { LyricsSection } from "@/types/song";

const VERSE_LABEL = /^verse\s+\d+$/i;

function normalText(text: string): string {
  return text
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalLabel(s: LyricsSection): string {
  const label = s.label?.trim() ?? "";
  return s.type === "chorus" && label.toLowerCase() === "chorus" ? "" : label;
}

/** Sections compared the way the text layout can express them. */
export function normalizeSections(sections: LyricsSection[]): { type: string; label: string; text: string }[] {
  return sections
    .filter((s) => s.text.trim() !== "")
    .map((s) => ({ type: s.type, label: normalLabel(s), text: normalText(s.text) }));
}

export function roundTrips(sections: LyricsSection[]): boolean {
  const before = normalizeSections(sections);
  const after = normalizeSections(parseLyricsText(lyricsToText(sections)));
  return JSON.stringify(before) === JSON.stringify(after);
}

// What the text layout can't hold for these sections, in words for the
// editor; empty when writing them as text and reading back changes nothing.
export function lyricsTextLosses(sections: LyricsSection[]): string[] {
  if (roundTrips(sections)) return [];
  const losses: string[] = [];
  const kept = sections.filter((s) => s.text.trim() !== "");

  // Names the text writes as headings, so they survive.
  const named = (s: LyricsSection) => partHeading(normalLabel(s))?.type === s.type;
  const others = kept.filter((s) => s.type === "other" && !named(s)).length;
  if (others) losses.push(`${others} “Other” ${others === 1 ? "section becomes a verse" : "sections become verses"}`);

  const labels = kept
    .filter((s) => s.type !== "other" && !(s.type === "verse" && (VERSE_LABEL.test(normalLabel(s)) || named(s))))
    .map(normalLabel)
    .filter((l, i, all) => l !== "" && all.indexOf(l) === i);
  if (labels.length) losses.push(`labels are dropped: ${labels.map((l) => `“${l}”`).join(", ")}`);

  if (!losses.length) losses.push("some sections read back differently; check the preview");
  return losses;
}
