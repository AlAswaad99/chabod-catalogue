export interface NumberedSong {
  id: string;
  number: number;
  title: string;
}

export interface ShiftPlan {
  from: number;
  to: number;
  delta: number;
  moves: { id: string; title: string; from: number; to: number }[];
  /** Why it can't run as typed; the database applies the same rules. */
  problem: string | null;
}

const MAX = 9999;

// "Make room at No. 21 for 3 songs": everything from 21 up moves by 3.
export function makeRoomPlan(songs: NumberedSong[], at: number, count: number): ShiftPlan {
  const top = Math.max(at, ...songs.map((s) => s.number));
  const plan = shiftPlan(songs, at, top, count);
  const nothingAbove = Number.isInteger(at) && at >= 1 && !songs.some((s) => s.number >= at);
  return nothingAbove ? { ...plan, problem: `Nothing is numbered ${at} or higher, so there's room already.` } : plan;
}

// "Move Nos. 21–28 by 3" (or by −3 to close a gap).
export function shiftPlan(songs: NumberedSong[], from: number, to: number, delta: number): ShiftPlan {
  const base = { from, to, delta, moves: [] };
  if (![from, to, delta].every(Number.isInteger) || from < 1 || to > MAX || to < from) {
    return { ...base, problem: `Pick a range of song numbers between 1 and ${MAX}.` };
  }
  if (delta === 0) return { ...base, problem: "Choose how far to move them." };
  if (from + delta < 1 || to + delta > MAX) {
    return { ...base, problem: `The moved numbers must stay between 1 and ${MAX}.` };
  }

  const inRange = (n: number) => n >= from && n <= to;
  const moves = songs
    .filter((s) => inRange(s.number))
    .sort((a, b) => a.number - b.number)
    .map((s) => ({ id: s.id, title: s.title, from: s.number, to: s.number + delta }));
  if (moves.length === 0) return { ...base, problem: `No songs are numbered ${from}–${to}.` };

  const clash = songs
    .filter((s) => !inRange(s.number) && s.number >= from + delta && s.number <= to + delta)
    .sort((a, b) => a.number - b.number)[0];
  const problem = clash
    ? `No. ${clash.number} is already used by “${clash.title}”, which isn't in the range being moved. Move it first, or choose a different range.`
    : null;
  return { ...base, moves, problem };
}
