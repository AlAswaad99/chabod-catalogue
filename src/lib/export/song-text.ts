import { annotateSections } from "@/lib/lyrics";
import type { LyricsSection, LyricsSectionType } from "@/types/song";

export interface ExportableSong {
  number: number;
  title: string;
  lyrics: LyricsSection[];
  /** Field name and display value, e.g. { name: "Key", value: "G" }. */
  details: { name: string; value: string }[];
}

const HEADINGS: Partial<Record<LyricsSectionType, string>> = {
  intro: "Intro",
  bridge: "Bridge",
  outro: "Outro",
};

const CHORUS = "አዝ";
const RESPONSE_INDENT = "    ";

// A section's text may hold an indented response after a blank line
// (see LyricSection). Write the response indented so the importer folds it
// back into the same section.
function body(text: string): string {
  const [main, ...responses] = text.split(/\n\s*\n/);
  return [main, ...responses.map((r) => r.split("\n").map((l) => RESPONSE_INDENT + l).join("\n"))].join("\n\n");
}

// The plain layout the importer reads back (src/lib/bulk-import/parse.ts):
// title, "No. N", "Label: value" details, then the sections — numbered verses,
// "አዝ" + text for a chorus, a bare "አዝ" where the chorus is sung again, and
// Intro/Bridge/Outro headings.
export function songToText(song: ExportableSong): string {
  const header = [song.title, `No. ${song.number}`, ...song.details.map((d) => `${d.name}: ${d.value}`)];
  const blocks: string[] = [header.join("\n")];

  for (const section of annotateSections(song.lyrics)) {
    if (section.type === "chorus") {
      blocks.push(section.isRepeat ? CHORUS : `${CHORUS}\n${body(section.text)}`);
      continue;
    }

    const heading = HEADINGS[section.type];
    if (heading) {
      blocks.push(`${heading}\n${body(section.text)}`);
      continue;
    }

    const text = body(section.text);
    const verseNo = section.type === "verse" ? section.label?.match(/^verse\s+(\d+)$/i)?.[1] : undefined;
    blocks.push(verseNo ? `${verseNo}. ${text}` : text);
  }

  return blocks.join("\n\n") + "\n";
}

export function songsToText(songs: ExportableSong[]): string {
  return songs.map(songToText).join("\n---\n\n");
}

/** A safe-ish file name: "014 ክብር ይሁን". */
export function exportFileName(song: Pick<ExportableSong, "number" | "title">, ext: string): string {
  const title = song.title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${String(song.number).padStart(3, "0")} ${title || "song"}.${ext}`;
}
