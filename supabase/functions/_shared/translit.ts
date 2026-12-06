// Copy of src/lib/search/translit.ts (edge functions can't import app code); translit-copy.test.ts keeps them identical.
// Search in Latin letters: "kabod yihonal" finds ካቦድ ይሆናል.
//
// People spell Amharic in Latin letters many ways (kabod/kebod, tsion/zion,
// tichilaleh/tchlaleh), so both the Ge'ez text and the query are reduced to
// a loose "sound skeleton" before comparing:
//   • Ge'ez letters become Latin (ካ → ka, ቦ → bo, ድ → d);
//   • a, e, i and y are dropped (vowels are spelled every which way, and the
//     6th order is written with i, e or nothing); o and u are kept;
//   • q → k, ph → f, ts/tz → s, kh/x → h, ny → gn (ኘ), zh → z, j → y, w → u,
//     c(h) → ch, apostrophes go; o right after w goes (hiwot/hiwet);
//   • doubled letters collapse.
// Every skeleton letter remembers which character of the original it came
// from, so a match can be highlighted in the Ge'ez text.

// Ge'ez is spelled straight into skeleton letters: S = sh, C = ch, u = w.
/** Consonant of each 8-letter row of the Ethiopic block, from U+1200. */
const ROWS: Record<number, string> = {
  0x1200: "h", 0x1208: "l", 0x1210: "h", 0x1218: "m", 0x1220: "s", 0x1228: "r", 0x1230: "s",
  0x1238: "S", 0x1240: "k", 0x1248: "ku", 0x1250: "k", 0x1258: "ku", 0x1260: "b", 0x1268: "v",
  0x1270: "t", 0x1278: "C", 0x1280: "h", 0x1288: "hu", 0x1290: "n", 0x1298: "gn", 0x12a0: "",
  0x12a8: "k", 0x12b0: "ku", 0x12b8: "h", 0x12c0: "hu", 0x12c8: "u", 0x12d0: "", 0x12d8: "z",
  0x12e0: "z", 0x12e8: "y", 0x12f0: "d", 0x12f8: "d", 0x1300: "y", 0x1308: "g", 0x1310: "gu",
  0x1318: "g", 0x1320: "t", 0x1328: "C", 0x1330: "p", 0x1338: "s", 0x1340: "s", 0x1348: "f",
  0x1350: "p",
};
const LABIAL_ROWS = new Set([0x1248, 0x1258, 0x1288, 0x12b0, 0x12c0, 0x1310]);

// Vowel of each order (1st…7th, then the labialised 8th "wa").
const ORDERS = ["e", "u", "i", "a", "e", "", "o", "ua"];
// Rows that are already labialised (ቈ, ኈ, ኰ, ዀ, ጐ) lay their orders out differently.
const LABIAL_ORDERS = ["e", "", "i", "a", "e", "", "", ""];

function geezToSkeleton(code: number): string | null {
  if (code < 0x1200 || code > 0x1357) return null;
  const row = code - ((code - 0x1200) % 8);
  const consonant = ROWS[row];
  if (consonant === undefined) return null;
  return consonant + (LABIAL_ROWS.has(row) ? LABIAL_ORDERS : ORDERS)[code - row];
}

const DROP = new Set(["a", "e", "i", "y"]);
// Typed Latin only. Longest first.
const DIGRAPHS: [string, string][] = [
  ["ph", "f"],
  ["ts", "s"],
  ["tz", "s"],
  ["kh", "h"],
  ["ny", "gn"],
  ["zh", "z"],
  ["sh", "S"],
  ["ch", "C"],
];
const SINGLES: Record<string, string> = { q: "k", x: "h", j: "y", w: "u", c: "C" };

export interface Skeleton {
  /** The loose form, e.g. "kbod" for ካቦድ. */
  key: string;
  /** For each letter of `key`, the index in the original string it came from. */
  from: number[];
}

function skeletonOf(text: string): Skeleton {
  const out: Skeleton = { key: "", from: [] };
  // Word breaks are ignored (people split words differently), so doubling collapses across them too.
  const push = (letters: string, src: number) => {
    for (const letter of letters) {
      if (DROP.has(letter) || out.key.endsWith(letter)) continue;
      if (letter === "o" && out.key.endsWith("u")) continue;
      out.key += letter;
      out.from.push(src);
    }
  };

  const lower = text.toLowerCase();
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i)!;
    const geez = geezToSkeleton(code);
    if (geez !== null) {
      push(geez, i);
      continue;
    }
    const c = lower[i];
    const digraph = DIGRAPHS.find(([d]) => d === c + (lower[i + 1] ?? ""));
    if (digraph) {
      push(digraph[1], i);
      i++;
    } else if (/[a-z]/.test(c)) {
      push(SINGLES[c] ?? c, i);
    }
    // Spaces, punctuation, apostrophes, digits and anything else are left out.
    if (code > 0xffff) i++;
  }
  return out;
}

const cache = new Map<string, Skeleton>();

/** The loose Latin form of `text`, cached (titles and lines are searched on every keystroke). */
export function skeleton(text: string): Skeleton {
  let s = cache.get(text);
  if (!s) {
    s = skeletonOf(text);
    if (cache.size > 20000) cache.clear();
    cache.set(text, s);
  }
  return s;
}

/** True when a query should also be tried as Latin spelling (it has Latin letters and no Ge'ez). */
export function isLatinQuery(query: string): boolean {
  return /[a-z]/i.test(query) && !/[ሀ-፿]/.test(query);
}

/** Shortest skeleton worth matching; shorter ones would match almost everything. */
export const MIN_KEY = 3;

/**
 * Where a Latin `query` matches `text` loosely, as a [start, end) range of
 * `text`, or null. The range covers whole characters of the original.
 */
export function looseMatch(text: string, query: string): { start: number; end: number } | null {
  const q = skeleton(query).key;
  if (q.length < MIN_KEY) return null;
  const s = skeleton(text);
  const idx = s.key.indexOf(q);
  if (idx === -1) return null;
  // Widen over letters that add nothing to the skeleton (እ, ያ, a…), within the word.
  const isLetter = (i: number) => i >= 0 && i < text.length && /\p{L}/u.test(text[i]);
  const floor = idx > 0 ? s.from[idx - 1] : -1;
  let start = s.from[idx];
  while (start - 1 > floor && isLetter(start - 1)) start--;
  const ceiling = idx + q.length < s.from.length ? s.from[idx + q.length] : text.length;
  let end = s.from[idx + q.length - 1] + 1;
  while (end < ceiling && isLetter(end)) end++;
  return { start, end };
}
