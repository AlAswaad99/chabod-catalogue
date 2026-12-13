// Announces a newly shared set list to every linked member who hasn't sent
// /stop. Called by the app's server action (src/lib/actions/set-lists.ts)
// with the signed-in admin's access token; the token is checked here.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { sendMessage, setListMessage } from "../_shared/telegram.ts";

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const normalizePhone = (p: string) => (p.startsWith("+") ? p : `+${p}`);

const edgeRuntime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const { data: auth } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
  const phone = auth.user?.phone ? normalizePhone(auth.user.phone) : null;
  if (!phone) return json({ error: "unauthorized" }, 401);
  const { data: admin } = await supabase
    .from("allowed_users")
    .select("role")
    .eq("phone_number", phone)
    .maybeSingle();
  if (admin?.role !== "admin") return json({ error: "forbidden" }, 403);

  const { setListId } = (await req.json().catch(() => ({}))) as { setListId?: string };
  if (!setListId) return json({ error: "setListId is required" }, 400);

  const { data: list } = await supabase
    .from("set_lists")
    .select("id, kind, title, service_date, song_ids, shared")
    .eq("id", setListId)
    .maybeSingle();
  if (!list || !list.shared) return json({ error: "set list not found or not shared" }, 404);
  if (list.kind === "worship") return json({ queued: 0 });

  const { data: songRows } = list.song_ids.length
    ? await supabase.from("songs").select("id, number, title").in("id", list.song_ids)
    : { data: [] };
  const byId = new Map((songRows ?? []).map((s) => [s.id, s]));
  const songs = (list.song_ids as string[]).map((id) => byId.get(id)).filter((s) => !!s);
  const text = setListMessage(list, songs, "🎵 New set list");

  const { data: links } = await supabase.from("telegram_links").select("telegram_chat_id").eq("announcements", true);
  const chats = (links ?? []).map((l) => Number(l.telegram_chat_id));

  // Paced under Telegram's ~30 messages/second; a blocked bot (403) is skipped.
  const send = async () => {
    let sent = 0;
    for (const chatId of chats) {
      const result = await sendMessage(chatId, text);
      if (result.ok) sent++;
      else console.warn(`telegram-notify: chat ${chatId} failed (${result.status})`);
      await new Promise((r) => setTimeout(r, 40));
    }
    console.log(`telegram-notify: set list ${list.id} sent to ${sent}/${chats.length}`);
  };

  if (edgeRuntime) {
    edgeRuntime.waitUntil(send());
    return json({ queued: chats.length }, 202);
  }
  await send();
  return json({ queued: chats.length });
});
