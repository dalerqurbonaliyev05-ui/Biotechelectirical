// tg-webhook: Telegram calls this for every message to the ElektrUy login bot.
// "/start <request>" (from the app's deep link) -> bind the request and reply with a 6-digit code.
// Telegram proves itself with X-Telegram-Bot-Api-Secret-Token (set by tg-auth when it registers the webhook).
import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { codeHash, expandId, tgApi, webhookSecret } from "../_shared/telegram.ts";

const TEXT = {
  uz: {
    code: (c: string) =>
      `ElektrUy ilovasiga kirish kodi: <b>${c}</b>\n\nKodni ilovaga kiriting. U 10 daqiqa amal qiladi.\nKodni hech kimga bermang.`,
    expired: "Havola eskirgan. ElektrUy ilovasida «Telegram orqali kirish» tugmasini qaytadan bosing.",
    hello: "Salom! Bu ElektrUy ilovasiga kirish boti. Ilovada «Telegram orqali kirish» tugmasini bosing — kod shu yerga keladi.",
  },
  ru: {
    code: (c: string) =>
      `Код для входа в ElektrUy: <b>${c}</b>\n\nВведите код в приложении. Он действует 10 минут.\nНикому не сообщайте код.`,
    expired: "Ссылка устарела. Нажмите «Войти через Telegram» в приложении ElektrUy ещё раз.",
    hello: "Здравствуйте! Это бот для входа в ElektrUy. Нажмите «Войти через Telegram» в приложении — код придёт сюда.",
  },
  en: {
    code: (c: string) =>
      `Your ElektrUy sign-in code: <b>${c}</b>\n\nEnter it in the app. It is valid for 10 minutes.\nDo not share this code.`,
    expired: "This link has expired. Tap “Sign in with Telegram” in the ElektrUy app again.",
    hello: "Hi! This bot signs you in to ElektrUy. Tap “Sign in with Telegram” in the app and the code will arrive here.",
  },
};

function sixDigits(): string {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(n[0] % 1_000_000).padStart(6, "0");
}

Deno.serve(async (req) => {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
  if (!token || req.method !== "POST") return new Response("ok");
  if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== (await webhookSecret(token))) {
    return new Response("forbidden", { status: 403 });
  }

  try {
    const update = await req.json();
    const msg = update?.message;
    const from = msg?.from;
    const text: string = typeof msg?.text === "string" ? msg.text.trim() : "";
    if (!msg || !from || from.is_bot || msg.chat?.type !== "private") return new Response("ok");

    const lc = String(from.language_code ?? "");
    const t = lc.startsWith("ru") ? TEXT.ru : lc.startsWith("en") ? TEXT.en : TEXT.uz;
    const reply = (body: string) =>
      tgApi(token, "sendMessage", { chat_id: msg.chat.id, text: body, parse_mode: "HTML" });

    const m = text.match(/^\/start(?:@\w+)?\s+(\S+)$/);
    const id = m ? expandId(m[1]) : null;
    if (!id) {
      await reply(t.hello);
      return new Response("ok");
    }

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const code = sixDigits();
    const { data: ok } = await db.rpc("ew_tg_attach", {
      p_id: id,
      p_tg_id: from.id,
      p_first: from.first_name ?? null,
      p_last: from.last_name ?? null,
      p_username: from.username ?? null,
      p_code_hash: await codeHash(id, code),
    });
    await reply(ok === true ? t.code(code) : t.expired);
  } catch (err) {
    console.error(err);
  }
  // Always 200 so Telegram does not retry the same update.
  return new Response("ok");
});
