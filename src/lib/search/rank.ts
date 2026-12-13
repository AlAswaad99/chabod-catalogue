import { foldForSearch } from "./geez";
import { isLatinQuery, looseMatch } from "./translit";
import type { LyricsSection, MetadataFieldDefinition, Song, SongMetadata, SongCollection } from "@/types/song";

// The catalogue list ships only what search and the row need — lyrics are
// reduced to their text (no section type/label) to keep the payload small,
// since the whole list is searched client-side.
export interface SearchableSong {
  id: string;
  collection?: SongCollection;
  number: number;
  title: string;
  lyrics: Pick<LyricsSection, "text">[];
  metadata: SongMetadata;
}

// Result tiers, in display order (redesign decisions.md Q4 / §4.2): title
// or number matches first, then lyrics, then field values. Substring
// matching that ignores case and Ge'ez letter variants (see ./geez.ts); a
// query in Latin letters also matches Ge'ez text by sound (see ./translit.ts).
export type SearchTier = 0 | 1 | 2;

export interface Snippet {
  before: string;
  hit: string;
  after: string;
}

export interface SearchMatch {
  song: SearchableSong;
  tier: SearchTier;
  titleMatch?: { start: number; end: number };
  matchBadge?: string;
  snippet?: Snippet;
  metaLine?: string;
}

const SNIPPET_CHARS_BEFORE = 16;
const SNIPPET_CHARS_AFTER = 60;

// Case-insensitive and Ge'ez-variant-insensitive (ሀ/ሐ/ኀ/ሃ, ሰ/ሠ, አ/ዐ, ጸ/ፀ).
// Folding keeps string length, so the returned index is valid in `haystack`.
function indexOfCi(haystack: string, needle: string): number {
  return foldForSearch(haystack).indexOf(foldForSearch(needle));
}

function formatFieldValue(value: string | number | string[]): string {
  return Array.isArray(value) ? value.join(", ") : String(value);
}

type Range = { start: number; end: number };

// Exact (folded) match first; a Latin query falls back to matching by sound.
function findIn(text: string, query: string, latin: boolean): Range | null {
  const idx = indexOfCi(text, query);
  if (idx !== -1) return { start: idx, end: idx + query.length };
  return latin ? looseMatch(text, query) : null;
}

function findLyricsSnippet(sections: Pick<LyricsSection, "text">[], query: string, latin: boolean): Snippet | null {
  // Exact matches anywhere win over sound matches, so one pass for each.
  for (const pass of latin ? [false, true] : [false]) {
    for (const section of sections) {
      for (const line of section.text.split("\n")) {
        const m = findIn(line, query, pass);
        if (!m) continue;
        const start = Math.max(0, m.start - SNIPPET_CHARS_BEFORE);
        const end = Math.min(line.length, m.end + SNIPPET_CHARS_AFTER);
        return {
          before: line.slice(start, m.start),
          hit: line.slice(m.start, m.end),
          after: line.slice(m.end, end),
        };
      }
    }
  }
  return null;
}

function findFieldMatch(
  metadata: SongMetadata,
  fieldDefs: MetadataFieldDefinition[],
  query: string,
): { fieldName: string; metaLine: string } | null {
  for (const def of fieldDefs) {
    const raw = metadata[def.id];
    if (raw === undefined || raw === null || raw === "") continue;
    const formatted = formatFieldValue(raw);
    if (indexOfCi(formatted, query) !== -1) {
      return { fieldName: def.name, metaLine: `${def.name}: ${formatted}` };
    }
  }
  return null;
}

/** Up to 2 populated fields, for the meta line of a row with no active search. */
export function defaultMetaLine(song: Pick<Song, "metadata">, fieldDefs: MetadataFieldDefinition[]): string | undefined {
  const parts: string[] = [];
  for (const def of fieldDefs) {
    const raw = song.metadata[def.id];
    if (raw === undefined || raw === null || raw === "") continue;
    parts.push(`${def.name}: ${formatFieldValue(raw)}`);
    if (parts.length === 2) break;
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function searchSongs(
  songs: SearchableSong[],
  fieldDefs: MetadataFieldDefinition[],
  rawQuery: string,
): SearchMatch[] {
  const query = rawQuery.trim();
  if (!query) {
    return songs
      .slice()
      .sort((a, b) => a.number - b.number)
      .map((song) => ({ song, tier: 0 as SearchTier }));
  }

  // "22" finds that number; "W3" only the worship song.
  const [, worshipOnly, digits] = query.match(/^(w?)(\d+)$/i) ?? [];
  const queryAsNumber = digits ? parseInt(digits, 10) : null;
  const latin = isLatinQuery(query);
  const results: SearchMatch[] = [];

  for (const song of songs) {
    const titleMatch = findIn(song.title, query, latin);
    if (titleMatch) {
      results.push({ song, tier: 0, titleMatch });
      continue;
    }

    if (queryAsNumber !== null && song.number === queryAsNumber && (!worshipOnly || song.collection === "worship")) {
      results.push({ song, tier: 0, matchBadge: "Number" });
      continue;
    }

    const snippet = findLyricsSnippet(song.lyrics, query, latin);
    if (snippet) {
      results.push({ song, tier: 1, matchBadge: "Lyrics", snippet });
      continue;
    }

    const fieldMatch = findFieldMatch(song.metadata, fieldDefs, query);
    if (fieldMatch) {
      results.push({ song, tier: 2, matchBadge: fieldMatch.fieldName, metaLine: fieldMatch.metaLine });
      continue;
    }
  }

  results.sort((a, b) => a.tier - b.tier || a.song.number - b.song.number);
  return results;
}
