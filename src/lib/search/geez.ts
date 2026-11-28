// Ge'ez letter-variant folding for search. Amharic writes several sounds with
// more than one letter row, and people type whichever they're used to:
//
//   ሀ = ሐ = ኀ   (and ሃ = ሀ: the 1st and 4th orders sound the same here)
//   ሰ = ሠ
//   አ = ዐ       (and ኣ = አ, ዓ = ዐ)
//   ጸ = ፀ
//
// Folding maps each variant onto one canonical row, character for character,
// so a string keeps its length and search highlight positions stay correct.

// [variant row start, canonical row start] — each row is 8 consecutive code points.
const ROW_MAP: [number, number][] = [
  [0x1210, 0x1200], // ሐ → ሀ
  [0x1280, 0x1200], // ኀ → ሀ
  [0x1220, 0x1230], // ሠ → ሰ
  [0x12d0, 0x12a0], // ዐ → አ
  [0x1340, 0x1338], // ፀ → ጸ
];

// Rows where the 4th order (ä vs a) is pronounced the same as the 1st.
const FOLD_FOURTH = [0x1200, 0x12a0];

function foldCode(code: number): number {
  for (const [from, to] of ROW_MAP) {
    if (code >= from && code < from + 8) {
      code = to + (code - from);
      break;
    }
  }
  for (const row of FOLD_FOURTH) {
    if (code === row + 3) return row;
  }
  return code;
}

/** Case- and Ge'ez-variant-insensitive form of `s`, same length as `s`. */
export function foldForSearch(s: string): string {
  let out = "";
  for (const ch of s.toLowerCase()) {
    const code = ch.codePointAt(0)!;
    out += code >= 0x1200 && code <= 0x137f ? String.fromCodePoint(foldCode(code)) : ch;
  }
  return out;
}
