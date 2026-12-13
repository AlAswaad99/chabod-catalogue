import { describe, expect, it } from "vitest";
import { keepToExistingFields } from "./existing-fields";
import type { MetadataFieldDefinition } from "@/types/song";

const field = (name: string, type: MetadataFieldDefinition["type"], options: string[] = []) =>
  ({ id: name, name, type, options }) as MetadataFieldDefinition;

describe("keepToExistingFields", () => {
  const defs = [field("Key", "single_select", ["G", "Am"]), field("Singer", "text"), field("Notes", "text")];

  it("keeps known fields, using the option's spelling", () => {
    expect(
      keepToExistingFields(
        [
          { fieldName: "Key", fieldType: "single_select", value: "am" },
          { fieldName: "singer", fieldType: "text", value: "Someone" },
        ],
        defs,
      ),
    ).toEqual([
      { fieldName: "Key", fieldType: "single_select", value: "Am" },
      { fieldName: "Singer", fieldType: "text", value: "Someone" },
    ]);
  });

  it("moves unknown fields and new options into one Notes value", () => {
    expect(
      keepToExistingFields(
        [
          { fieldName: "Key", fieldType: "single_select", value: "B" },
          { fieldName: "Genre", fieldType: "single_select", value: "Slow" },
          { fieldName: "Notes", fieldType: "text", value: "Tempo: 70" },
        ],
        defs,
      ),
    ).toEqual([{ fieldName: "Notes", fieldType: "text", value: "Key: B; Genre: Slow; Tempo: 70" }]);
  });
});
