export type SetListKind = "choir" | "worship";

/** What a session says about one of its songs, this time. */
export interface SongExtra {
  key: string;
  note: string;
}

export interface SetListRow {
  id: string;
  kind: SetListKind;
  /** One per song, aligned with song_ids; read it with alignedExtras. */
  song_extras: unknown;
  created_by: string | null;
  /** Choir songs whose pages point to this worship session. */
  linked_song_ids: string[];
  title: string;
  service_date: string | null;
  song_ids: string[];
  deck_id: string | null;
  shared: boolean;
  announced_at: string | null;
  updated_at: string;
}

export const SET_LIST_COLUMNS =
  "id, kind, title, service_date, song_ids, song_extras, linked_song_ids, deck_id, shared, announced_at, created_by, updated_at";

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

/** Exactly one key and note per song, whatever was stored. */
export function alignedExtras(extras: unknown, count: number): SongExtra[] {
  const list = Array.isArray(extras) ? extras : [];
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  return Array.from({ length: count }, (_, i) => ({ key: text(list[i]?.key, 20), note: text(list[i]?.note, 200) }));
}

// Carries each song's key and note to where the song now is. A song listed
// twice keeps them in order of appearance.
export function realignExtras(oldIds: string[], extras: unknown, newIds: string[]): SongExtra[] {
  const queues = new Map<string, SongExtra[]>();
  alignedExtras(extras, oldIds.length).forEach((extra, i) => {
    queues.set(oldIds[i], [...(queues.get(oldIds[i]) ?? []), extra]);
  });
  return newIds.map((id) => queues.get(id)?.shift() ?? { key: "", note: "" });
}

export const canEditSetList = (
  user: { role: string | null; id: string } | null,
  list: { kind: SetListKind; created_by: string | null },
) => user?.role === "admin" || (user?.role === "leader" && list.kind === "worship" && list.created_by === user.id);

export const setListEditHref = (list: { id: string; kind: SetListKind }) =>
  list.kind === "worship" ? `/worship/sessions/${list.id}` : `/admin/sets/${list.id}`;

/** "Key G · slow start", or "" when the session says nothing about the song. */
export const extraLine = ({ key, note }: SongExtra) => [key && `Key ${key}`, note].filter(Boolean).join(" · ");
