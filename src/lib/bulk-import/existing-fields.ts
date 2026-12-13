import type { MetadataFieldDefinition } from "@/types/song";
import type { MetadataGuess } from "./parse";

// Leaders can't create fields or dropdown options, so a detail that would need
// either is kept as a line of Notes.
export function keepToExistingFields(guesses: MetadataGuess[], fieldDefs: MetadataFieldDefinition[]): MetadataGuess[] {
  const kept: MetadataGuess[] = [];
  const notes: string[] = [];
  for (const guess of guesses) {
    const name = guess.fieldName.toLowerCase();
    if (name === "notes") {
      notes.push(guess.value);
      continue;
    }
    const field = fieldDefs.find((f) => f.name.toLowerCase() === name);
    const isSelect = field?.type === "single_select" || field?.type === "multi_select";
    const option = isSelect ? field.options.find((o) => o.toLowerCase() === guess.value.trim().toLowerCase()) : undefined;
    if (!field || (isSelect && option === undefined)) notes.push(`${guess.fieldName}: ${guess.value}`);
    else kept.push({ fieldName: field.name, fieldType: field.type, value: option ?? guess.value });
  }
  if (notes.length > 0) kept.push({ fieldName: "Notes", fieldType: "text", value: notes.join("; ") });
  return kept;
}
