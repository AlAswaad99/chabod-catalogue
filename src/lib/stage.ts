import { chunkLines } from "@/lib/slides/chunk-lines";
import type { LyricsSection, LyricsSectionType } from "@/types/song";

export interface StageSongInput {
  number: number;
  title: string;
  lyrics: LyricsSection[];
}

export type StageScreen =
  | { kind: "title"; song: number; number: number; title: string }
  | { kind: "lyrics"; song: number; type: LyricsSectionType; lines: string[]; part: number; parts: number }
  | { kind: "end" };

/** Lines per stage screen before a section is split; text is sized to fill the screen. */
export const STAGE_MAX_LINES = 6;

// Every screen of stage mode in order: each song's title, then its sections in
// the stored (sung) order, long ones split, then an end screen. So the last
// section of a song leads straight into the next song's title.
export function stageScreens(songs: StageSongInput[], maxLines = STAGE_MAX_LINES): StageScreen[] {
  const screens: StageScreen[] = [];
  songs.forEach((s, song) => {
    screens.push({ kind: "title", song, number: s.number, title: s.title });
    for (const section of s.lyrics) {
      if (section.text.trim() === "") continue;
      const chunks = chunkLines(section.text, maxLines);
      chunks.forEach((lines, i) => {
        screens.push({ kind: "lyrics", song, type: section.type, lines, part: i + 1, parts: chunks.length });
      });
    }
  });
  screens.push({ kind: "end" });
  return screens;
}
