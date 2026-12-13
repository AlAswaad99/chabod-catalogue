// Helpers shared by the Telegram edge functions.
import { type Collection, songLabel } from "./format.ts";

export const TELEGRAM_BOT_TOKEN = Deno.env.get("telegram_bot_token") ?? "";
export const APP_URL = (Deno.env.get("app_url") ?? "https://chabod-catalogue.vercel.app").replace(/\/$/, "");

/** Telegram's limit is 4096; leave room for the escaping and a footer. */
export const MESSAGE_LIMIT = 3800;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export type SendResult = { ok: true } | { ok: false; status: number };

// Sends an HTML message. Waits out one 429 (Telegram's flood limit) and retries.
export async function sendMessage(
  chatId: number,
  text: string,
  extra: Record<string, unknown> = {},
): Promise<SendResult> {
  if (!TELEGRAM_BOT_TOKEN) {
    console.log(`[telegram:DEV] would send to ${chatId}: ${text}`);
    return { ok: true };
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra }),
    });
    if (res.ok) return { ok: true };
    if (res.status === 429 && attempt === 0) {
      const body = await res.json().catch(() => ({}));
      const wait = Number(body?.parameters?.retry_after ?? 1);
      await new Promise((r) => setTimeout(r, Math.min(wait, 30) * 1000));
      continue;
    }
    return { ok: false, status: res.status };
  }
  return { ok: false, status: 429 };
}

// Ge'ez letter-variant folding; a copy of src/lib/search/geez.ts (edge functions can't import app code).
const ROW_MAP: [number, number][] = [
  [0x1210, 0x1200],
  [0x1280, 0x1200],
  [0x1220, 0x1230],
  [0x12d0, 0x12a0],
  [0x1340, 0x1338],
];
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

export function foldForSearch(s: string): string {
  let out = "";
  for (const ch of s.toLowerCase()) {
    const code = ch.codePointAt(0)!;
    out += code >= 0x1200 && code <= 0x137f ? String.fromCodePoint(foldCode(code)) : ch;
  }
  return out;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sunday 14 Dec", or "" with no date. */
export function formatServiceDate(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
}

interface Section {
  type: string;
  text: string;
}

const HEADINGS: Record<string, string> = { chorus: "አዝ", intro: "Intro", bridge: "Bridge", outro: "Outro" };

const link = (path: string, text: string) => `<a href="${APP_URL}${path}">${escapeHtml(text)}</a>`;

interface SessionRef {
  id: string;
  title: string;
  service_date: string | null;
}

// A song as one or more HTML messages, split between sections to stay under
// the limit. `sessions` are the worship sessions the song links to.
export function songMessages(
  song: { id: string; collection?: Collection; number: number; title: string; lyrics: Section[] },
  sessions: SessionRef[] = [],
): string[] {
  const number = song.collection === "worship" ? songLabel("worship", song.number) : `No. ${songLabel("choir", song.number)}`;
  const header = `<b>${number} · ${escapeHtml(song.title)}</b>`;
  const footer = [
    link(`/songs/${song.id}`, "Open in the catalogue"),
    ...sessions.map((s) => {
      const date = formatServiceDate(s.service_date);
      return `<b>Worship session:</b> ${link(`/sets/${s.id}`, s.title)}${date ? ` · <i>${date}</i>` : ""}`;
    }),
  ].join("\n");
  const blocks: string[] = [];
  let verse = 0;
  for (const s of song.lyrics ?? []) {
    if (!s.text?.trim()) continue;
    const text = escapeHtml(s.text.trim());
    if (s.type === "verse") blocks.push(`<b>${++verse}.</b> ${text}`);
    else blocks.push(HEADINGS[s.type] ? `<b><i>${HEADINGS[s.type]}</i></b>\n${text}` : text);
  }

  const messages: string[] = [];
  let current = header;
  for (const block of blocks) {
    const piece = block.length > MESSAGE_LIMIT ? block.slice(0, MESSAGE_LIMIT) : block;
    if (current.length + piece.length + 2 > MESSAGE_LIMIT) {
      messages.push(current);
      current = piece;
    } else {
      current += `\n\n${piece}`;
    }
  }
  if (current.length + footer.length + 2 > MESSAGE_LIMIT) {
    messages.push(current);
    current = footer;
  } else {
    current += `\n\n${footer}`;
  }
  messages.push(current);
  return messages;
}

// "Set list" message: the songs in order, for /set, /worship and announcements.
// `line` is a session's key and note for the song; `tappable` adds a command
// under each song that sends its lyrics.
export function setListMessage(
  list: SessionRef,
  songs: { collection?: Collection; number: number; title: string; line?: string }[],
  heading: string,
  tappable = false,
): string {
  const date = formatServiceDate(list.service_date);
  const lines = songs.map((s, i) => {
    const command = `/song_${s.collection === "worship" ? "w" : ""}${s.number}`;
    const entry = `<b>${i + 1}.</b> ${songLabel(s.collection, s.number)} · ${escapeHtml(s.title)}`;
    const under = [tappable ? command : "", s.line ? `<i>${escapeHtml(s.line)}</i>` : ""].filter(Boolean).join(" · ");
    return under ? `${entry}\n    ${under}` : entry;
  });
  return [
    `<b>${escapeHtml(heading)}</b>`,
    `<b>${escapeHtml(list.title)}</b>${date ? ` · <i>${date}</i>` : ""}`,
    "",
    ...(lines.length ? lines : ["<i>(no songs yet)</i>"]),
    "",
    link(`/sets/${list.id}`, "Open in the catalogue"),
  ].join("\n");
}
