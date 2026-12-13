// The import template: two short songs in exactly the layout the importer
// reads (and the text export writes), for admins to copy and fill in.
// template.test.ts checks it imports cleanly.

export interface TemplateLine {
  text: string;
  /** What this line does, shown beside it in the template view. */
  note?: string;
}

/** `nextNumber` null leaves the number line out; `singer` adds the worship detail. */
export function importTemplateLines(nextNumber: number | null, { singer = false } = {}): TemplateLine[] {
  return [
    { text: "Song title", note: "Title first, on its own line" },
    ...(nextNumber === null
      ? []
      : [{ text: `No. ${nextNumber}`, note: "Optional: the song's number (leave it out to use the next free one)" }]),
    { text: "Key: G", note: "Optional details, one “Name: value” per line" },
    ...(singer ? [{ text: "Singer: Name", note: "Optional: who sings it" }] : []),
    { text: "" },
    { text: "1. First line of verse one", note: "A verse starts with its number: 1., 2., …" },
    { text: "Second line of verse one" },
    { text: "" },
    { text: "አዝ", note: "አዝ on its own line, then the chorus" },
    { text: "First line of the chorus" },
    { text: "Second line of the chorus" },
    { text: "" },
    { text: "2. First line of verse two" },
    { text: "Second line of verse two" },
    { text: "" },
    { text: "    Indented lines answer the verse", note: "Optional: an indented block is a response sung after it" },
    { text: "" },
    { text: "አዝ", note: "A bare አዝ means “sing the chorus again”" },
    { text: "" },
    { text: "Bridge", note: "Optional: Intro, Bridge or Outro on its own line" },
    { text: "A line of the bridge" },
    { text: "" },
    { text: "---", note: "Between songs: --- (or two blank lines before the next title)" },
    { text: "" },
    { text: "Next song title" },
    { text: "" },
    { text: "1. Its first verse" },
    { text: "" },
    { text: "አዝ" },
    { text: "Its chorus" },
  ];
}

export const importTemplateText = (nextNumber: number | null, options?: { singer?: boolean }) =>
  importTemplateLines(nextNumber, options)
    .map((l) => l.text)
    .join("\n") + "\n";
