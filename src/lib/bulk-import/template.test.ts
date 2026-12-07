import { describe, expect, it } from "vitest";
import { parseBulkImportText } from "./parse";
import { importTemplateText } from "./template";

describe("import template", () => {
  const drafts = parseBulkImportText(importTemplateText(29));

  it("reads as two songs with titles, not guesses", () => {
    expect(drafts.map((d) => [d.title, d.titleIsGuess])).toEqual([
      ["Song title", false],
      ["Next song title", false],
    ]);
  });

  it("keeps the number and details of the first song", () => {
    expect(drafts[0].number).toBe(29);
    expect(drafts[0].metadataGuesses.map((g) => [g.fieldName, g.value])).toEqual([["Key", "G"]]);
    expect(drafts[1].number).toBeNull();
  });

  it("reads every kind of section the template shows", () => {
    expect(drafts[0].lyrics.map((s) => s.type)).toEqual(["verse", "chorus", "verse", "chorus", "bridge"]);
    expect(drafts[0].lyrics[2].text).toBe("First line of verse two\nSecond line of verse two\n\nIndented lines answer the verse");
    expect(drafts[0].lyrics[3].text).toBe(drafts[0].lyrics[1].text);
    expect(drafts[1].lyrics.map((s) => s.type)).toEqual(["verse", "chorus"]);
  });
});
