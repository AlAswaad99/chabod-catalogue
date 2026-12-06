export interface SetListRow {
  id: string;
  title: string;
  service_date: string | null;
  song_ids: string[];
  deck_id: string | null;
  shared: boolean;
  announced_at: string | null;
  updated_at: string;
}

export const SET_LIST_COLUMNS = "id, title, service_date, song_ids, deck_id, shared, announced_at, updated_at";

/** Local yyyy-mm-dd, so "today" matches the choir's calendar day, not UTC. */
export function localIsoDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Upcoming (today or later, soonest first; undated last), then past (latest first).
export function splitByDate<T extends { service_date: string | null }>(lists: T[], today: string): { upcoming: T[]; past: T[] } {
  const upcoming = lists
    .filter((l) => !l.service_date || l.service_date >= today)
    .sort((a, b) => (a.service_date ?? "9999").localeCompare(b.service_date ?? "9999"));
  const past = lists
    .filter((l) => l.service_date && l.service_date < today)
    .sort((a, b) => b.service_date!.localeCompare(a.service_date!));
  return { upcoming, past };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sunday 14 Dec" (adds the year when it isn't this year). */
export function formatServiceDate(iso: string | null, today = localIsoDate()): string {
  if (!iso) return "No date";
  const [y, m, d] = iso.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  const year = iso.slice(0, 4) === today.slice(0, 4) ? "" : ` ${y}`;
  return `${weekday} ${d} ${MONTHS[m - 1]}${year}`;
}

export interface ListPosition {
  index: number;
  count: number;
  prev: { id: string; index: number } | null;
  next: { id: string; index: number } | null;
}

// Where a song sits in a set list. A song can be in a list twice, so the
// position comes from the index in the link when it points at this song.
export function positionInList(songIds: string[], songId: string, hintIndex: number | null): ListPosition | null {
  const index =
    hintIndex !== null && songIds[hintIndex] === songId ? hintIndex : songIds.indexOf(songId);
  if (index === -1) return null;
  const at = (i: number) => (i >= 0 && i < songIds.length ? { id: songIds[i], index: i } : null);
  return { index, count: songIds.length, prev: at(index - 1), next: at(index + 1) };
}

export const songInListHref = (setListId: string, songId: string, index: number) =>
  `/songs/${songId}?list=${setListId}&i=${index}`;
