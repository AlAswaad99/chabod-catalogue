// Receives updates from the Telegram Bot API (configured via setWebhook,
// see docs/telegram-bot-setup.md).
//
// Not linked yet: /start asks for the phone number through Telegram's
// "request contact" button (proving the sender owns it); a shared contact
// links phone_number -> telegram_chat_id if the phone is on the allowlist.
//
// Linked members: /song <number, W-number or words> sends the lyrics, /set the
// next shared choir set list, /worship the next shared worship session, /stop
// and /start turn set-list announcements off and on. A plain message is read
// as /song.
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  APP_URL,
  escapeHtml,
  foldForSearch,
  sendMessage,
  setListMessage,
  songMessages,
} from "../_shared/telegram.ts";
import { isLatinQuery, looseMatch } from "../_shared/translit.ts";
import { type Collection, extraLine, parseNumberQuery, songLabel } from "../_shared/format.ts";

const TELEGRAM_WEBHOOK_SECRET = Deno.env.get("telegram_webhook_secret") ?? "";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const ok = () => new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });

function normalizePhone(raw: string): string {
  return raw.startsWith("+") ? raw : `+${raw}`;
}

const SHARE_KEYBOARD = {
  reply_markup: {
    keyboard: [[{ text: "Share my phone number", request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  },
};

const HELP = [
  "<b>What I can do</b>",
  "/song 22 — the lyrics of song No. 22",
  "/song W3 — the lyrics of worship song W3",
  "/song words — find a choir song by its title or lyrics, in Ge'ez or Latin letters (kabod yihonal)",
  "/set — the next set list",
  "/worship — the next worship session: tap a song for its lyrics",
  "/stop — stop set-list announcements",
  "/start — turn them back on",
  "",
  "You can also just send a number or a few words.",
  "",
  `Login codes for the catalogue arrive here too: ${APP_URL}`,
].join("\n");

interface SongRow {
  id: string;
  collection: Collection;
  number: number;
  title: string;
  lyrics: { type: string; text: string }[];
}

async function sendSong(chatId: number, song: SongRow) {
  // The service key skips the database rules, so only shared sessions here.
  const { data: sessions } = await supabase
    .from("set_lists")
    .select("id, title, service_date")
    .eq("kind", "worship")
    .eq("shared", true)
    .contains("linked_song_ids", [song.id])
    .order("service_date", { ascending: false });
  for (const text of songMessages(song, sessions ?? [])) await sendMessage(chatId, text);
}

async function findSong(chatId: number, query: string) {
  const q = query.trim();
  if (!q) {
    await sendMessage(chatId, "Send a song number or a few words, e.g. <code>/song 22</code>.");
    return;
  }

  const byNumber = parseNumberQuery(q);
  if (byNumber) {
    const { data } = await supabase
      .from("songs")
      .select("id, collection, number, title, lyrics")
      .eq("collection", byNumber.collection)
      .eq("number", byNumber.number)
      .maybeSingle();
    if (data) await sendSong(chatId, data as SongRow);
    else await sendMessage(chatId, `There's no song ${songLabel(byNumber.collection, byNumber.number)}.`);
    return;
  }

  // Words search the choir's songs only; worship songs are found through /worship.
  const { data } = await supabase
    .from("songs")
    .select("id, collection, number, title, lyrics")
    .eq("collection", "choir")
    .order("number")
    .limit(2000);
  const songs = (data ?? []) as SongRow[];
  // Title, then lyrics; each tried as typed, then (for Latin letters) by sound: "kabod" finds ካቦድ.
  const needle = foldForSearch(q);
  const latin = isLatinQuery(q);
  const inText = (text: string, loose: boolean) =>
    loose ? looseMatch(text, q) !== null : foldForSearch(text).includes(needle);
  const passes = latin ? [false, true] : [false];
  let matches: SongRow[] = [];
  for (const loose of passes) {
    matches = songs.filter((s) => inText(s.title, loose));
    if (matches.length) break;
  }
  if (!matches.length) {
    for (const loose of passes) {
      matches = songs.filter((s) => (s.lyrics ?? []).some((l) => inText(l.text ?? "", loose)));
      if (matches.length) break;
    }
  }

  if (matches.length === 0) {
    await sendMessage(chatId, `No song matches “${escapeHtml(q)}”.`);
  } else if (matches.length === 1) {
    await sendSong(chatId, matches[0]);
  } else {
    const shown = matches.slice(0, 12);
    const lines = shown.map((s) => `/song_${s.number} · ${escapeHtml(s.title)}`);
    const more = matches.length > shown.length ? `\n…and ${matches.length - shown.length} more. Add a word to narrow it down.` : "";
    await sendMessage(chatId, `${matches.length} songs match. Tap one:\n\n${lines.join("\n")}${more}`);
  }
}

async function nextSetList(chatId: number, kind: Collection) {
  // Yesterday in UTC, so a Sunday list is still "next" all of Sunday in any nearby time zone.
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  const columns = "id, title, service_date, song_ids, song_extras";
  const { data: upcoming } = await supabase
    .from("set_lists")
    .select(columns)
    .eq("kind", kind)
    .eq("shared", true)
    .gte("service_date", since)
    .order("service_date")
    .limit(1);
  let list = upcoming?.[0];
  if (!list) {
    const { data: latest } = await supabase
      .from("set_lists")
      .select(columns)
      .eq("kind", kind)
      .eq("shared", true)
      .order("updated_at", { ascending: false })
      .limit(1);
    list = latest?.[0];
  }
  if (!list) {
    await sendMessage(chatId, `No ${kind === "worship" ? "worship session" : "set list"} has been shared yet.`);
    return;
  }
  const ids = list.song_ids as string[];
  const { data: rows } = ids.length
    ? await supabase.from("songs").select("id, collection, number, title").in("id", ids)
    : { data: [] };
  const byId = new Map((rows ?? []).map((s) => [s.id, s]));
  const extras = (list.song_extras ?? []) as unknown[];
  const songs = ids.flatMap((id, i) => {
    const song = byId.get(id);
    return song ? [{ ...song, line: kind === "worship" ? extraLine(extras[i]) : "" }] : [];
  });
  await sendMessage(chatId, setListMessage(list, songs, kind === "worship" ? "Worship" : "Set list", kind === "worship"));
}

Deno.serve(async (req) => {
  // Fail closed: without the secret anyone could post fake updates here.
  const token = req.headers.get("x-telegram-bot-api-secret-token");
  if (!TELEGRAM_WEBHOOK_SECRET || token !== TELEGRAM_WEBHOOK_SECRET) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const update = await req.json();
  const message = update.message;
  if (!message) return ok();

  const chatId = message.chat.id as number;

  if (message.contact) {
    // Only the sender's own number may be linked; a forwarded contact card
    // would otherwise send someone else's login codes to this chat.
    if (message.chat.type !== "private" || !message.from || message.contact.user_id !== message.from.id) {
      await sendMessage(chatId, "Please use the “Share my phone number” button to link your own number.", SHARE_KEYBOARD);
      return ok();
    }

    const phone = normalizePhone(message.contact.phone_number);
    const { data: allowed } = await supabase
      .from("allowed_users")
      .select("phone_number")
      .eq("phone_number", phone)
      .maybeSingle();

    if (!allowed) {
      await sendMessage(chatId, `<b>${escapeHtml(phone)}</b> isn't on the choir's member list yet. Ask an admin to add you, then try again.`);
      return ok();
    }

    await supabase.from("telegram_links").upsert({
      phone_number: phone,
      telegram_chat_id: chatId,
      telegram_username: message.from?.username ?? null,
    });

    await sendMessage(
      chatId,
      "<b>Phone number linked!</b> Go back to the catalogue and request your login code — it'll show up right here.\n\nSend /help to see what else I can do.",
      { reply_markup: { remove_keyboard: true } },
    );
    return ok();
  }

  if (typeof message.text !== "string") return ok();
  const text = message.text.trim();
  const [rawCommand, ...rest] = text.split(/\s+/);
  // "/song@ChabodBot 22" in groups carries the bot's name.
  const command = rawCommand.startsWith("/") ? rawCommand.split("@")[0].toLowerCase() : null;
  const args = rest.join(" ");

  const { data: link } = await supabase
    .from("telegram_links")
    .select("phone_number")
    .eq("telegram_chat_id", chatId)
    .maybeSingle();

  if (!link) {
    await sendMessage(
      chatId,
      command === "/start"
        ? "Welcome to the Chabod Choir Catalogue bot! Tap the button below to link your phone number so login codes can be sent here."
        : "Link your phone number first: tap the button below. Only choir members can use this bot.",
      SHARE_KEYBOARD,
    );
    return ok();
  }

  // Tappable "/song_22" from a list of matches.
  const tapped = command?.match(/^\/song_(w?\d+)$/);
  if (tapped) {
    await findSong(chatId, tapped[1]);
    return ok();
  }

  switch (command) {
    case "/start":
      await supabase.from("telegram_links").update({ announcements: true }).eq("phone_number", link.phone_number);
      await sendMessage(chatId, `<b>You're linked</b>, and set-list announcements are on.\n\n${HELP}`);
      break;
    case "/stop":
      await supabase.from("telegram_links").update({ announcements: false }).eq("phone_number", link.phone_number);
      await sendMessage(chatId, "<b>Set-list announcements are off.</b> Send /start to turn them back on. Login codes still come here.");
      break;
    case "/help":
      await sendMessage(chatId, HELP);
      break;
    case "/set":
      await nextSetList(chatId, "choir");
      break;
    case "/worship":
      await nextSetList(chatId, "worship");
      break;
    case "/song":
      await findSong(chatId, args);
      break;
    case null:
      await findSong(chatId, text);
      break;
    default:
      await sendMessage(chatId, `I don't know ${escapeHtml(rawCommand)}.\n\n${HELP}`);
  }
  return ok();
});
