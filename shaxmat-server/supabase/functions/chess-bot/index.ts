// Telegram bot webhook. Telegram setWebhook'da `secret_token` yuboradi — sarlavhada tekshiriladi.
import { handleUpdate, type TgUpdate } from "../_shared/shaxmat-core.js";
import { getPlayer, insertRoom, rankOf, topPlayers } from "../_shared/db.ts";

const TOKEN = Deno.env.get("TG_BOT_TOKEN") ?? "";
const SECRET = Deno.env.get("TG_WEBHOOK_SECRET") ?? "";
const BOT_USERNAME = (Deno.env.get("TG_BOT_USERNAME") ?? "").replace(/^@/, "");
const APP_URL = Deno.env.get("APP_URL") ?? "https://www.energyvibe.uz/oyinlar/energetika-shaxmati/";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  if (!TOKEN || !SECRET || !BOT_USERNAME) return new Response("not configured", { status: 500 });
  if (req.headers.get("x-telegram-bot-api-secret-token") !== SECRET) return new Response("forbidden", { status: 403 });

  let update: TgUpdate;
  try {
    update = await req.json();
  } catch {
    return new Response("bad request", { status: 400 });
  }

  try {
    const calls = await handleUpdate(update, { botUsername: BOT_USERNAME, appUrl: APP_URL }, { saveRoom: insertRoom, player: getPlayer, top: topPlayers, rank: rankOf });
    for (const c of calls) {
      const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${c.method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(c.body),
      });
      if (!res.ok) console.error("telegram", c.method, res.status, await res.text());
    }
  } catch (e) {
    console.error("chess-bot", e);
  }
  // Telegram qayta yubormasligi uchun har doim 200
  return new Response("ok");
});
