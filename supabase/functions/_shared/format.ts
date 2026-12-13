// Pure formatting shared by the edge functions, kept free of Deno so the app's
// tests can cover it. Mirrors src/lib/song-label.ts and extraLine.

export type Collection = "choir" | "worship";

export const pad3 = (n: number) => String(n).padStart(3, "0");

export const songLabel = (collection: Collection | undefined, number: number) =>
  collection === "worship" ? `W${number}` : pad3(number);

/** "22" is a choir number and "W3" a worship one; anything else is null. */
export function parseNumberQuery(query: string): { collection: Collection; number: number } | null {
  const match = query.trim().match(/^(w ?)?(\d{1,4})$/i);
  return match ? { collection: match[1] ? "worship" : "choir", number: Number(match[2]) } : null;
}

/** "Key G · slow start" from a session's entry for a song, or "". */
export function extraLine(extra: unknown): string {
  const { key, note } = (extra ?? {}) as { key?: unknown; note?: unknown };
  return [typeof key === "string" && key ? `Key ${key}` : "", typeof note === "string" ? note : ""].filter(Boolean).join(" · ");
}

/** The sign-in code: tap it, or the button, to copy. */
export function loginCodeMessage(otp: string) {
  return {
    text: `<b>Chabod Choir Catalogue</b>\nYour login code:\n\n<code>${otp}</code>`,
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: [[{ text: "Copy code", copy_text: { text: otp } }]] },
  };
}
