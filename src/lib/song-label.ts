import type { SongCollection } from "@/types/song";

/** "022" for a choir song, "W3" for a worship song. */
export const songLabel = (collection: SongCollection | undefined, number: number) =>
  collection === "worship" ? `W${number}` : String(number).padStart(3, "0");

/** The number as a heading: "No. 022" or "W3". */
export const songNumberText = (collection: SongCollection | undefined, number: number) =>
  collection === "worship" ? `W${number}` : `No. ${songLabel(collection, number)}`;
