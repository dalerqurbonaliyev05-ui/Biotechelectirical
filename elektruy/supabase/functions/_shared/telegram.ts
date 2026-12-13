// Telegram Bot API helpers for "sign in with a Telegram code" (tg-auth, tg-webhook).
// The bot token lives only in the TELEGRAM_BOT_TOKEN edge-function secret.
import { HttpError } from "./http.ts";

export function botToken(): string {
  const t = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
  if (!t) throw new HttpError(503, "tg_not_configured", "TELEGRAM_BOT_TOKEN secret is not set");
  return t;
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Secret Telegram echoes in X-Telegram-Bot-Api-Secret-Token; derived from the bot token. */
export async function webhookSecret(token: string): Promise<string> {
  return (await sha256Hex(`elektruy-webhook:${token}`)).slice(0, 48);
}

export async function tgApi<T = unknown>(token: string, method: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new HttpError(502, "tg_failed", `${method}: ${res.status} ${data.description ?? ""}`);
  return data.result as T;
}

let botUsername: string | null = null;
let webhookChecked = false;

/** Bot username (cached per instance) and a self-healing webhook registration. */
export async function ensureBot(token: string): Promise<string> {
  if (!botUsername) {
    const me = await tgApi<{ username: string }>(token, "getMe");
    botUsername = me.username;
  }
  if (!webhookChecked) {
    const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/tg-webhook`;
    const info = await tgApi<{ url: string }>(token, "getWebhookInfo");
    if (info.url !== url) {
      await tgApi(token, "setWebhook", {
        url,
        secret_token: await webhookSecret(token),
        allowed_updates: ["message"],
        drop_pending_updates: true,
      });
    }
    webhookChecked = true;
  }
  return botUsername!;
}

/** "3f2a...e1" (32 hex) <-> UUID with dashes; Telegram start payloads allow [A-Za-z0-9_-]{1,64}. */
export const compactId = (id: string) => id.replaceAll("-", "");
export function expandId(s: string): string | null {
  if (!/^[0-9a-f]{32}$/.test(s)) return null;
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

export const codeHash = (requestId: string, code: string) => sha256Hex(`${requestId}:${code}`);
