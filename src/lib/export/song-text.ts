import { partHeading } from "@/lib/bulk-import/parse";
import { songLabel } from "@/lib/song-label";
import type { LyricsSection, LyricsSectionType, SongCollection } from "@/types/song";

export interface ExportableSong {
  /** Choir when omitted; affects only the file name. */
  collection?: SongCollection;
  number: number;
  title: string;
  lyrics: LyricsSection[];
  /** Field name and display value, e.g. { name: "Key", value: "G" }. */
  details: { name: string; value: string }[];
  /** The song's web address; the importer skips this line. */
  link?: string;
}

const HEADINGS: Partial<Record<LyricsSectionType, string>> = {
  intro: "Intro",
  bridge: "Bridge",
  outro: "Outro",
};

const CHORUS = "አዝ";
export const LINK_LABEL = "Link";
const RESPONSE_INDENT = "    ";

// A section's text may hold an indented response after a blank line
// (see LyricSection). Write the response indented so the importer folds it
// back into the same section.
function body(text: string): string {
  const [main, ...responses] = text.split(/\n\s*\n/);
  return [main, ...responses.map((r) => r.split("\n").map((l) => RESPONSE_INDENT + l).join("\n"))].join("\n\n");
}

// The lyrics in the plain layout the importer reads back
// (src/lib/bulk-import/parse.ts): numbered verses, "አዝ" + text for a chorus,
// a bare "አዝ" where the latest chorus is sung again, and Intro/Bridge/Outro
// headings, or the part's own name ("Verse 3 Part 1", "Pre-Chorus"). The importer reads a bare "አዝ" as the latest chorus, so an
// earlier, different chorus sung again is written out in full.
export function lyricsToText(sections: LyricsSection[]): string {
  const blocks: string[] = [];
  let lastChorus: string | null = null;

  for (const section of sections) {
    if (section.type === "chorus") {
      blocks.push(section.text === lastChorus ? CHORUS : `${CHORUS}\n${body(section.text)}`);
      lastChorus = section.text;
      continue;
    }

    const heading = HEADINGS[section.type];
    if (heading) {
      blocks.push(`${heading}\n${body(section.text)}`);
      continue;
    }

    const text = body(section.text);
    const verseNo = section.type === "verse" ? section.label?.match(/^verse\s+(\d+)$/i)?.[1] : undefined;
    const part = section.label ? partHeading(section.label) : null;
    if (verseNo) blocks.push(`${verseNo}. ${text}`);
    else if (part?.label && part.type === section.type) blocks.push(`${part.label}\n${text}`);
    else blocks.push(text);
  }

  return blocks.join("\n\n");
}

// A whole song: title, "No. N", "Label: value" details, then the lyrics.
export function songToText(song: ExportableSong): string {
  const header = [
    song.title,
    `No. ${song.number}`,
    ...song.details.map((d) => `${d.name}: ${d.value}`),
    ...(song.link ? [`${LINK_LABEL}: ${song.link}`] : []),
  ];
  const lyrics = lyricsToText(song.lyrics);
  return [header.join("\n"), ...(lyrics ? [lyrics] : [])].join("\n\n") + "\n";
}

export function songsToText(songs: ExportableSong[]): string {
  return songs.map(songToText).join("\n---\n\n");
}

/** A safe-ish file name: "014 ክብር ይሁን". */
export function exportFileName(song: Pick<ExportableSong, "collection" | "number" | "title">, ext: string): string {
  const title = song.title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${songLabel(song.collection, song.number)} ${title || "song"}.${ext}`;
}
