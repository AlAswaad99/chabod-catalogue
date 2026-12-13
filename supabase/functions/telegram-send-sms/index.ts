// Supabase Auth "Send SMS" hook target.
//
// GoTrue calls this instead of a real SMS provider whenever it needs to
// deliver a phone OTP. We look up the Telegram chat linked to that phone
// number (via the telegram-webhook function) and send the code there
// through the Telegram Bot API.
//
// Until TELEGRAM_BOT_TOKEN is configured (local development), the OTP is
// logged to this function's console instead. A number with no linked chat
// gets an error, never a logged code.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { Webhook } from "npm:standardwebhooks@1.0.0";
import { loginCodeMessage } from "../_shared/format.ts";

const SEND_SMS_HOOK_SECRET = Deno.env.get("send_sms_hook_secret") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("telegram_bot_token") ?? "";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

Deno.serve(async (req) => {
  const rawBody = await req.text();

  // Fail closed: only Supabase Auth, signing with the hook secret, may call this.
  try {
    if (!SEND_SMS_HOOK_SECRET) throw new Error("send_sms_hook_secret is not set");
    const wh = new Webhook(SEND_SMS_HOOK_SECRET.replace("v1,whsec_", ""));
    wh.verify(rawBody, Object.fromEntries(req.headers));
  } catch (err) {
    console.error("telegram-send-sms: signature verification failed", err);
    return new Response(JSON.stringify({ error: "invalid signature" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const payload = JSON.parse(rawBody) as {
    user: { phone: string };
    sms: { otp: string };
  };
  const phone = payload.user.phone;
  const otp = payload.sms.otp;

  const { data: link } = await supabase
    .from("telegram_links")
    .select("telegram_chat_id")
    .eq("phone_number", phone.startsWith("+") ? phone : `+${phone}`)
    .maybeSingle();

  if (!TELEGRAM_BOT_TOKEN) {
    console.log(`[telegram-send-sms:DEV FALLBACK] OTP for ${phone} is ${otp} (TELEGRAM_BOT_TOKEN not set)`);
    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!link) {
    // Never log the code itself outside local development.
    console.error(`telegram-send-sms: no linked Telegram chat for ${phone}`);
    return new Response(JSON.stringify({ error: "no linked Telegram chat for this number" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const send = (message: Record<string, unknown>) =>
    fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: link.telegram_chat_id, ...message }),
    });
  let telegramResponse = await send(loginCodeMessage(otp));
  // Signing in mustn't depend on the formatting being accepted.
  if (telegramResponse.status === 400) {
    console.error("telegram-send-sms: rich message refused", await telegramResponse.text());
    telegramResponse = await send({ text: `Your Chabod Choir Catalogue login code is: ${otp}` });
  }

  if (!telegramResponse.ok) {
    const body = await telegramResponse.text();
    console.error("telegram-send-sms: Telegram API error", telegramResponse.status, body);
    return new Response(JSON.stringify({ error: "failed to deliver OTP via Telegram" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({}), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
