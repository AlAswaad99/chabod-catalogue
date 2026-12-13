import type { LyricsSection, LyricsSectionType, MetadataFieldType } from "@/types/song";

export interface MetadataGuess {
  fieldName: string;
  fieldType: MetadataFieldType;
  value: string;
}

export interface ParsedSongDraft {
  id: string;
  title: string;
  titleIsGuess: boolean;
  /** From a "No. 14" header line, if the paste had one. */
  number: number | null;
  lyrics: LyricsSection[];
  metadataGuesses: MetadataGuess[];
  rawBlock: string;
}

/** Fields that already exist in the catalogue, so header labels map onto them. */
export interface KnownField {
  name: string;
  type: MetadataFieldType;
}

// The importer reads two layouts:
//
// 1. The plain layout the app exports (src/lib/export/song-text.ts):
//
//      ክብር ይሁን            ← title (or a "Title: ክብር ይሁን" line)
//      No. 14               ← optional song number
//      Key: G               ← optional "Label: value" details
//
//      1. first verse line  ← numbered verse
//      …
//
//      አዝ                   ← chorus heading, then its text
//      …
//
//      አዝ                   ← a bare chorus heading = sing the chorus again
//
//    Intro / Bridge / Outro / Chorus / "Verse 3 Part 1" / Pre-Chorus on their
//    own line start those sections, blank line or not. A paragraph whose lines
//    are all indented continues the section above as an indented response,
//    unless two or more blank lines set it apart.
//    Songs are separated by a "---" line, or by two or more blank lines when
//    what follows opens like a song: a header, a title on its own line or
//    running into verse 1 or its chorus, or verses numbered from 1 again.
//
// 2. The older 🎤-tag layout ("🎤Key, G" lines above a song), still accepted.
//
// A copy of Telegram messages also works: each "[date time] Name:" starts a
// new song, and "26. Title" alone above verses numbered from 1 is the header.

// Maps a recognized label to one of our metadata fields when no existing
// field matches it by name.
const LABEL_FIELD_MAP: Record<string, { fieldName: string; fieldType: MetadataFieldType }> = {
  "time sign": { fieldName: "Time Signature", fieldType: "single_select" },
  "time signature": { fieldName: "Time Signature", fieldType: "single_select" },
  "key sign": { fieldName: "Key", fieldType: "single_select" },
  key: { fieldName: "Key", fieldType: "single_select" },
  genre: { fieldName: "Genre", fieldType: "single_select" },
  form: { fieldName: "Form", fieldType: "single_select" },
  "chant type": { fieldName: "Chant Type", fieldType: "single_select" },
};

const HEADINGS: Record<string, LyricsSectionType> = {
  intro: "intro",
  bridge: "bridge",
  outro: "outro",
  ending: "outro",
};

// "Verse 1" / "Verse 3 Part 2", as English worship sheets head their parts.
const VERSE_HEADING = /^verse(\s+\d{1,2}(\s+part\s+\d{1,2})?)?$/i;
const PRE_CHORUS = /^pre[- ]?chorus$/i;
const BARE_CHORUS = /^(አዝ|አዝማች|cho(rus)?)$/i;
const FIRST_VERSE = /^1[.)]/;

const NUMBER_LINE = /^no\.?\s*(\d{1,4})$/i;
const LABEL_LINE = /^([^:：]{1,40}?)\s*[:：]\s*(.+)$/;
const SEPARATOR_LINE = /^-{3,}$/;
// "[12/10/2026 10:40 PM] Name: " at the start of each message in a Telegram copy.
const TELEGRAM_HEADER = /^\[\d{1,2}[./-]\d{1,2}[./-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?\]\s+[^:\n]{1,64}:\s*/i;
const NUMBERED_TITLE = /^(\d{1,4})[.)]\s*(\S.*)$/;

interface RawDraft {
  contentLines: string[];
  tagLines: string[];
}

// Whether the paragraph at `from`, after a wide gap, begins another song
// rather than the next verse of this one.
function opensSong(lines: string[], from: number, current: string[]): boolean {
  let end = from;
  while (end < lines.length && lines[end].trim() !== "") end++;
  const para = lines.slice(from, end).map((l) => l.trim());
  if (readHeader([para])) return true;
  if (FIRST_VERSE.test(para[0]) && current.some((l) => FIRST_VERSE.test(l.trim()))) return true;
  // A title run straight into its first verse, or into its chorus.
  if (para.length > 1 && (isTitleLine(para[0]) || NUMBERED_TITLE.test(para[0]))) {
    if (FIRST_VERSE.test(para[1])) return true;
    if (para.length > 2 && BARE_CHORUS.test(stripMarker(para[1]))) return true;
  }
  const next = lines.slice(end).find((l) => l.trim() !== "")?.trim();
  if (para.length !== 1 || next === undefined) return false;
  // Any line on its own, long or with a colon too, unless it names a part or a number.
  const line = para[0];
  if (NUMBERED_TITLE.test(line)) return FIRST_VERSE.test(next);
  return !isChorusMarker(line) && partHeading(line) === null && !NUMBER_LINE.test(line);
}

// Splits raw pasted text into song-sized chunks. A run of 🎤-tagged lines is
// always metadata for whatever song content follows it. A "---" line always
// ends a song. A run of 2+ blank lines does too when a song opens after it;
// otherwise blank lines are paragraph breaks within the same song.
function splitIntoRawDrafts(raw: string): RawDraft[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const drafts: RawDraft[] = [];

  let mode: "content" | "metadata" = "content";
  let currentContent: string[] = [];
  let currentTags: string[] = [];
  let blankRun = 0;

  function flush() {
    const hasContent = currentContent.some((l) => l.trim() !== "");
    const hasTags = currentTags.length > 0;
    if (hasContent || hasTags) {
      drafts.push({ contentLines: currentContent, tagLines: currentTags });
    }
    currentContent = [];
    currentTags = [];
  }

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    // Each Telegram message is a new song; the rest of its first line is content.
    const telegram = line.match(TELEGRAM_HEADER);
    if (telegram) {
      flush();
      mode = "content";
      blankRun = 0;
      line = line.slice(telegram[0].length);
      if (line.trim() === "") continue;
    }
    const trimmed = line.trim();

    if (SEPARATOR_LINE.test(trimmed)) {
      flush();
      mode = "content";
      blankRun = 0;
      continue;
    }

    if (trimmed.startsWith("🎤")) {
      if (mode === "content" && currentContent.some((l) => l.trim() !== "")) {
        flush();
      }
      mode = "metadata";
      currentTags.push(trimmed);
      blankRun = 0;
      continue;
    }

    if (trimmed === "") {
      blankRun++;
      if (mode === "content") currentContent.push(line);
      continue;
    }

    if (mode === "metadata") {
      mode = "content";
      currentContent = [line];
      blankRun = 0;
      continue;
    }

    const filled = currentContent.filter((l) => l.trim() !== "");
    // A song's title on its own line, followed by blank lines, belongs to the
    // lyrics that follow it — it is not a one-line song.
    const onlyATitle = filled.length === 1 && isTitleLine(filled[0]);
    if (blankRun >= 2 && filled.length > 0 && !onlyATitle && opensSong(lines, i, filled)) {
      flush();
      currentContent = [line];
    } else {
      currentContent.push(line);
    }
    blankRun = 0;
  }
  flush();

  return drafts;
}

function stripMarker(line: string): string {
  return line.replace(/[.…:：]+$/, "").trim();
}

function isChorusMarker(firstLine: string): boolean {
  const stripped = stripMarker(firstLine);
  return stripped === "አዝ" || stripped.startsWith("አዝማች") || /^cho(rus)?$/i.test(stripped);
}

/** The part a line names, if that is all it does. */
export function partHeading(line: string): { type: LyricsSectionType; label?: string } | null {
  const t = stripMarker(line.trim()).replace(/\s+/g, " ").toLowerCase();
  if (VERSE_HEADING.test(t)) {
    return t === "verse" ? { type: "verse" } : { type: "verse", label: t.replace(/\b[a-z]/g, (c) => c.toUpperCase()) };
  }
  if (PRE_CHORUS.test(t)) return { type: "other", label: "Pre-Chorus" };
  return HEADINGS[t] ? { type: HEADINGS[t] } : null;
}

const startsPart = (line: string) => partHeading(line) !== null || BARE_CHORUS.test(stripMarker(line.trim()));

// A part name or chorus marker starts its own paragraph, blank line or not.
function splitAtParts(para: string[]): string[][] {
  const out: string[][] = [];
  for (const line of para) {
    if (out.length === 0 || startsPart(line)) out.push([line]);
    else out[out.length - 1].push(line);
  }
  return out;
}

// A plausible title: one short line that isn't a verse number, a chorus or
// section heading, or a "Label: value" / "No. N" header line.
function isTitleLine(line: string): boolean {
  const t = line.trim();
  return (
    t.length > 0 &&
    t.length <= 60 &&
    !/^\d{1,2}[.)]/.test(t) &&
    !isChorusMarker(t) &&
    partHeading(t) === null &&
    !NUMBER_LINE.test(t) &&
    !LABEL_LINE.test(t)
  );
}

function parseVerseNumber(firstLine: string): { number: string; rest: string } | null {
  const match = firstLine.match(/^(\d{1,2})[.)]?\s*/);
  if (!match) return null;
  return { number: match[1], rest: firstLine.slice(match[0].length) };
}

// Turns one "Label: value" into a guess: an existing field (by name), a known
// alias, or — for anything else — a line of Notes, so stray labels can't
// create junk fields.
function guessForLabel(
  label: string,
  value: string,
  knownFields: KnownField[],
): { guess: MetadataGuess | null; note: string | null } {
  const known = knownFields.find((f) => f.name.toLowerCase() === label.toLowerCase());
  if (known) return { guess: { fieldName: known.name, fieldType: known.type, value }, note: null };
  const mapped = LABEL_FIELD_MAP[label.toLowerCase()];
  if (mapped) return { guess: { fieldName: mapped.fieldName, fieldType: mapped.fieldType, value }, note: null };
  return { guess: null, note: `${label}: ${value}` };
}

function parseTagLines(
  tagLines: string[],
  knownFields: KnownField[],
): { titleOverride: string | null; metadataGuesses: MetadataGuess[]; notes: string[] } {
  let titleOverride: string | null = null;
  const metadataGuesses: MetadataGuess[] = [];
  const notes: string[] = [];

  for (const tagLine of tagLines) {
    const withoutEmoji = tagLine.replace(/^🎤+\s*/, "").trim();
    const commaIdx = withoutEmoji.indexOf(",");

    if (commaIdx === -1) {
      notes.push(withoutEmoji);
      continue;
    }

    const label = withoutEmoji.slice(0, commaIdx).trim();
    const value = withoutEmoji
      .slice(commaIdx + 1)
      .trim()
      .replace(/\.$/, "");

    if (label.toLowerCase() === "title") {
      titleOverride = value;
      continue;
    }
    if (!value) {
      notes.push(withoutEmoji);
      continue;
    }
    const { guess, note } = guessForLabel(label, value, knownFields);
    if (guess) metadataGuesses.push(guess);
    if (note) notes.push(withoutEmoji);
  }

  return { titleOverride, metadataGuesses, notes };
}

// An indented paragraph this far down is a verse of its own, not a response.
const afterWideGap = new WeakSet<string[]>();

// Splits content into paragraphs (runs of non-blank lines), keeping each
// line's indentation so indented responses can be recognised.
function paragraphsOf(lines: string[], { markGaps = false } = {}): string[][] {
  const out: string[][] = [];
  let current: string[] = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line.trim() === "") {
      if (current.length) out.push(current);
      current = [];
      blankRun++;
    } else {
      if (markGaps && blankRun >= 2 && out.length > 0) afterWideGap.add(current);
      blankRun = 0;
      current.push(line.replace(/\s+$/, ""));
    }
  }
  if (current.length) out.push(current);
  return out;
}

function dedent(lines: string[]): string {
  const indent = Math.min(...lines.map((l) => l.match(/^\s*/)![0].length));
  return lines.map((l) => l.slice(indent)).join("\n");
}

const isHeaderLine = (l: string) => NUMBER_LINE.test(l) || LABEL_LINE.test(l);
const titleLabel = (l: string) => l.match(LABEL_LINE)?.[1].trim().toLowerCase() === "title";

// The header is the first paragraph when either
//   • every line after its first is a "No. 14" or "Label: value" line — the
//     first line is then the title (the layout the app exports); or
//   • every line is a "No." / "Label: value" line and one of them is
//     "Title: …" — so "Title: ድነት" alone on top works too.
function readHeader(paragraphs: string[][]): {
  title: string;
  number: number | null;
  labels: { label: string; value: string }[];
} | null {
  const first = paragraphs[0]?.map((l) => l.trim());
  if (!first) return null;

  let title: string;
  let rest: string[];
  if (first.every(isHeaderLine) && first.some(titleLabel)) {
    title = first.find(titleLabel)!.match(LABEL_LINE)![2].trim();
    rest = first.filter((l) => !titleLabel(l));
  } else if (first.length >= 2 && first.slice(1).every(isHeaderLine)) {
    title = first[0];
    rest = first.slice(1);
  } else {
    return null;
  }

  let number: number | null = null;
  const labels: { label: string; value: string }[] = [];
  for (const line of rest) {
    const n = line.match(NUMBER_LINE);
    if (n) {
      number = parseInt(n[1], 10);
      continue;
    }
    const m = line.match(LABEL_LINE)!;
    // The export's own "Link: https://…" line is the song's address, not a detail.
    if (m[1].trim().toLowerCase() === "link" && /^https?:\/\//.test(m[2].trim())) continue;
    labels.push({ label: m[1].trim(), value: m[2].trim() });
  }
  return { title, number, labels };
}

const indentOf = (l: string) => l.match(/^\s*/)![0].length;

// A paragraph that ends in lines indented well past the lines above them
// carries an indented response with no blank line before it: split it off.
function splitIndentedTail(para: string[]): string[][] {
  for (let k = 2; k < para.length; k++) {
    const headIndent = Math.min(...para.slice(1, k).map(indentOf));
    if (para.slice(k).every((l) => indentOf(l) >= headIndent + 4)) return [para.slice(0, k), para.slice(k)];
  }
  return [para];
}

function parseLyrics(paragraphs: string[][]): LyricsSection[] {
  const lyrics: LyricsSection[] = [];
  // A heading alone, with its lines in the next paragraph.
  let pending: ReturnType<typeof partHeading> = null;

  const pieces = paragraphs.flatMap((block) =>
    splitAtParts(block)
      .flatMap(splitIndentedTail)
      .map((para, i) => ({ para, apart: i === 0 && afterWideGap.has(block), within: i > 0 })),
  );

  for (const { para, apart, within } of pieces) {
    // An all-indented paragraph continues the section above (an indented response).
    if (!pending && !apart && lyrics.length > 0 && para.every((l) => /^\s+\S/.test(l))) {
      const prev = lyrics[lyrics.length - 1];
      lyrics[lyrics.length - 1] = { ...prev, text: `${prev.text}\n\n${dedent(para)}` };
      continue;
    }

    const lines = para.map((l) => l.trim());
    const firstLine = lines[0];
    const rest = lines.slice(1).join("\n").trim();

    if (isChorusMarker(firstLine)) {
      pending = null;
      if (rest) {
        lyrics.push({ type: "chorus", label: "Chorus", text: rest });
      } else {
        // Bare marker: sing the chorus again here.
        const previous = [...lyrics].reverse().find((s) => s.type === "chorus");
        const last = lyrics[lyrics.length - 1];
        if (previous) lyrics.push({ ...previous });
        // Nothing marked to repeat: the line stays where it was written.
        else if (within && last) lyrics[lyrics.length - 1] = { ...last, text: `${last.text}\n${firstLine}` };
      }
      continue;
    }

    const heading = partHeading(firstLine);
    if (heading) {
      if (rest) lyrics.push({ ...heading, text: rest });
      pending = rest ? null : heading;
      continue;
    }

    const verseNumber = parseVerseNumber(firstLine);
    if (pending && !verseNumber) {
      lyrics.push({ ...pending, text: lines.join("\n") });
      pending = null;
      continue;
    }
    pending = null;
    if (verseNumber) {
      const text = [verseNumber.rest, ...lines.slice(1)].join("\n").trim();
      lyrics.push({ type: "verse", label: `Verse ${verseNumber.number}`, text });
    } else {
      lyrics.push({ type: "verse", text: lines.join("\n") });
    }
  }

  return lyrics;
}

// Songs often number their verses ("1.", "2.") and leave the chorus
// unmarked. When a song has numbered verses, its unnumbered verse paragraphs
// are taken to be the chorus (shown as such in the import editor, where the
// type can still be changed).
// An unmarked paragraph that repeats a marked chorus word for word is that chorus.
function chorusFromUnnumbered(lyrics: LyricsSection[]): LyricsSection[] {
  const isNumbered = (s: LyricsSection) => s.type === "verse" && /^verse\s+\d+$/i.test(s.label ?? "");
  const choruses = new Set(lyrics.filter((s) => s.type === "chorus").map((s) => s.text));
  if (choruses.size > 0) {
    return lyrics.map((s) => (s.type === "verse" && !s.label && choruses.has(s.text) ? { ...s, type: "chorus" as const, label: "Chorus" } : s));
  }
  if (!lyrics.some(isNumbered)) return lyrics;
  return lyrics.map((s) => (s.type === "verse" && !s.label ? { ...s, type: "chorus" as const, label: "Chorus" } : s));
}

function toDraft(raw: RawDraft, knownFields: KnownField[]): Omit<ParsedSongDraft, "id"> {
  const tags = parseTagLines(raw.tagLines, knownFields);
  let paragraphs = paragraphsOf(raw.contentLines, { markGaps: true });
  const header = readHeader(paragraphs);

  const metadataGuesses = [...tags.metadataGuesses];
  const notes = [...tags.notes];
  if (header) {
    paragraphs = paragraphs.slice(1);
    for (const { label, value } of header.labels) {
      if (label.toLowerCase() === "title") continue;
      const { guess, note } = guessForLabel(label, value, knownFields);
      if (guess && !metadataGuesses.some((g) => g.fieldName.toLowerCase() === guess.fieldName.toLowerCase())) {
        metadataGuesses.push(guess);
      }
      if (note) notes.push(note);
    }
  }
  if (notes.length > 0) {
    metadataGuesses.push({ fieldName: "Notes", fieldType: "text", value: notes.join("; ") });
  }

  let loneTitle: string | null = null;
  let loneNumber: number | null = null;
  const numberedTitle = paragraphs[0]?.length === 1 ? paragraphs[0][0].trim().match(NUMBERED_TITLE) : null;
  if (!header && paragraphs.length > 1 && paragraphs[0].length === 1 && isTitleLine(paragraphs[0][0])) {
    loneTitle = paragraphs[0][0].trim();
    paragraphs = paragraphs.slice(1);
  } else if (!header && numberedTitle && paragraphs.slice(1).some((p) => parseVerseNumber(p[0].trim())?.number === "1")) {
    // "26. ልቤ መልካም ነገር" on its own above verses that start again at 1 is the song's number and title.
    loneNumber = parseInt(numberedTitle[1], 10);
    loneTitle = numberedTitle[2].trim();
    paragraphs = paragraphs.slice(1);
  }

  const parsedLyrics = chorusFromUnnumbered(parseLyrics(paragraphs));
  const contentText = raw.contentLines.join("\n").trim();
  const lyrics = parsedLyrics.length > 0 ? parsedLyrics : contentText ? [{ type: "verse" as const, text: contentText }] : [];

  const firstLineOfContent = paragraphs.flat().map((l) => l.trim()).find((l) => !startsPart(l)) ?? "";
  const fallbackTitle = parseVerseNumber(firstLineOfContent)?.rest || firstLineOfContent;
  const title = tags.titleOverride ?? header?.title ?? loneTitle;

  return {
    title: title ?? (fallbackTitle.slice(0, 60) || "Untitled song"),
    titleIsGuess: title === null,
    number: header?.number ?? loneNumber,
    lyrics,
    metadataGuesses,
    rawBlock: [...raw.tagLines, ...raw.contentLines].join("\n"),
  };
}

// One song's lyrics only (Edit song's text mode): no title, header or song
// splitting, so a short first verse or a "Label: value"-like line stays lyrics.
export function parseLyricsText(raw: string): LyricsSection[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  return chorusFromUnnumbered(parseLyrics(paragraphsOf(lines)));
}

export function parseBulkImportText(raw: string, knownFields: KnownField[] = []): ParsedSongDraft[] {
  return splitIntoRawDrafts(raw).map((rawDraft) => ({
    id: crypto.randomUUID(),
    ...toDraft(rawDraft, knownFields),
  }));
}
