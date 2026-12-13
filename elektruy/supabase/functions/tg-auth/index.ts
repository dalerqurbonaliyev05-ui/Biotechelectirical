// tg-auth: sign in to ElektrUy with a one-time code sent by the Telegram bot.
//
// POST { action: "start" }                          -> { request_id, bot_username, bot_url, expires_in }
// POST { action: "verify", request_id, code }       -> { token_hash, type: "magiclink" }
// The app then calls supabase.auth.verifyOTP(tokenHash, type: magiclink) to get its own session.
// Users are created with user_metadata.app = "elektruy" (the shared project's mushuk-it trigger skips them).
import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { HttpError, json, serve } from "../_shared/http.ts";
import { botToken, codeHash, compactId, ensureBot } from "../_shared/telegram.ts";

const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

serve(async (_req, body, lang) => {
  const token = botToken();
  const db = admin();

  if (body.action === "start") {
    const username = await ensureBot(token);
    const { data: id, error } = await db.rpc("ew_tg_start");
    if (error || typeof id !== "string") throw new HttpError(429, "rate_limited", error?.message);
    return json({
      request_id: id,
      bot_username: username,
      // The app's language rides in the start link, so the bot answers in it (not in the Telegram UI language).
      bot_url: `https://t.me/${username}?start=${compactId(id)}_${lang}`,
      expires_in: 900,
    });
  }

  if (body.action === "verify") {
    const id = String(body.request_id ?? "");
    const code = String(body.code ?? "").replace(/\s/g, "");
    if (!UUID.test(id) || !/^\d{6}$/.test(code)) throw new HttpError(400, "tg_code_invalid");

    const { data: rows, error } = await db.rpc("ew_tg_verify", { p_id: id, p_code_hash: await codeHash(id, code) });
    if (error) throw new HttpError(500, "server_error", error.message);
    const row = (rows as { telegram_id: number; first_name: string | null; last_name: string | null; username: string | null; user_id: string | null }[])?.[0];
    if (!row) throw new HttpError(400, "tg_code_invalid");

    const fullName = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
    const email = `tg-${row.telegram_id}@users.energyvibe.uz`;
    const meta = {
      app: "elektruy",
      provider: "telegram",
      telegram_id: row.telegram_id,
      telegram_username: row.username,
      full_name: fullName,
      name: fullName,
    };

    if (!row.user_id) {
      const { error: createErr } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta });
      // An existing user with this e-mail (e.g. the link row was lost) is fine: the magic link below finds it.
      if (createErr && !/already|exists|registered/i.test(createErr.message)) {
        throw new HttpError(500, "server_error", createErr.message);
      }
    }

    const { data: link, error: linkErr } = await db.auth.admin.generateLink({ type: "magiclink", email });
    if (linkErr || !link?.properties?.hashed_token || !link.user) {
      throw new HttpError(500, "server_error", linkErr?.message ?? "no token");
    }
    await db.rpc("ew_tg_link", { p_tg_id: row.telegram_id, p_user: link.user.id });
    if (row.user_id) {
      // Keep the display name in step with Telegram.
      await db.auth.admin.updateUserById(link.user.id, { user_metadata: meta });
    }
    return json({ token_hash: link.properties.hashed_token, type: "magiclink" });
  }

  throw new HttpError(400, "bad_request");
});
