// Energetika shaxmati onlayn API. Kirish: Telegram Mini App `initData` (HMAC imzosi bilan tekshiriladi).
// POST { action: "create" | "join" | "get" | "move" | "resign" | "mine", initData, ... }
import {
  colorOfUser,
  createRoom,
  displayName,
  joinRoom,
  makeMove,
  newRoomCode,
  normalizeCode,
  resignRoom,
  roomView,
  sanitizeOptions,
  validateInitData,
  type Outcome,
  type Player,
  type Room,
} from "../_shared/shaxmat-core.js";
import { broadcast, getRoom, insertRoom, listMine, updateRoom } from "../_shared/db.ts";

const BOT_TOKEN = Deno.env.get("TG_BOT_TOKEN") ?? "";
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://www.energyvibe.uz,https://energyvibe.uz")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  const allowed = ORIGINS.includes(o) || /^http:\/\/localhost:\d+$/.test(o);
  return {
    "Access-Control-Allow-Origin": allowed ? o : ORIGINS[0] ?? "",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}

const STATUS: Record<string, number> = {
  "no-room": 404,
  full: 409,
  "not-a-player": 403,
  waiting: 409,
  finished: 409,
  "not-your-turn": 409,
  "illegal-move": 422,
  "bad-request": 400,
  conflict: 409,
};
const fail = (req: Request, error: string) => json(req, STATUS[error] ?? 400, { ok: false, error });

/** Xonani o'qiydi, `change` ni qo'llaydi va versiya to'qnashsa 3 martagacha qayta urinadi. */
async function mutate(code: string, change: (room: Room) => Outcome): Promise<Outcome> {
  for (let i = 0; i < 3; i++) {
    const room = await getRoom(code);
    if (!room) return { ok: false, error: "no-room" };
    const out = change(room);
    if (!out.ok) return out;
    if (out.room.version === room.version) return out; // o'zgarish yo'q (masalan, qayta kirish)
    if (await updateRoom(out.room)) {
      await broadcast(out.room);
      return out;
    }
  }
  return { ok: false, error: "conflict" as never };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { ok: false, error: "bad-request" });
  if (!BOT_TOKEN) return json(req, 500, { ok: false, error: "server-not-configured" });

  let body: Record<string, unknown>;
  try {
    const text = await req.text();
    if (text.length > 4096) return fail(req, "bad-request");
    body = JSON.parse(text);
  } catch {
    return fail(req, "bad-request");
  }

  const info = await validateInitData(String(body.initData ?? ""), BOT_TOKEN);
  if (!info) return json(req, 401, { ok: false, error: "unauthorized" });
  const me: Player = { id: info.user.id, name: displayName(info.user) };

  try {
    const action = String(body.action ?? "");

    if (action === "mine") {
      const rooms = await listMine(me.id);
      return json(req, 200, { ok: true, rooms: rooms.map((r) => ({ ...roomView(r), me: colorOfUser(r, me.id) })) });
    }

    if (action === "create") {
      const options = sanitizeOptions(body.options);
      const pick = body.color === "w" || body.color === "b" ? body.color : Math.random() < 0.5 ? "w" : "b";
      for (let i = 0; i < 5; i++) {
        const room = createRoom(newRoomCode(), options, me, pick);
        if (await insertRoom(room)) return json(req, 200, { ok: true, room: roomView(room), me: pick });
      }
      return json(req, 500, { ok: false, error: "no-code" });
    }

    const code = normalizeCode(body.code);
    if (!code) return fail(req, "bad-request");

    if (action === "get") {
      const room = await getRoom(code);
      if (!room) return fail(req, "no-room");
      return json(req, 200, { ok: true, room: roomView(room), me: colorOfUser(room, me.id) });
    }

    let out: Outcome;
    if (action === "join") out = await mutate(code, (r) => joinRoom(r, me));
    else if (action === "resign") out = await mutate(code, (r) => resignRoom(r, me.id));
    else if (action === "move") {
      const m = (body.move ?? {}) as { from?: unknown; to?: unknown; promo?: unknown };
      const promo = typeof m.promo === "number" ? m.promo : undefined;
      out = await mutate(code, (r) => makeMove(r, me.id, { from: Number(m.from), to: Number(m.to), promo }));
    } else return fail(req, "bad-request");

    if (!out.ok) return fail(req, out.error);
    return json(req, 200, { ok: true, room: roomView(out.room), me: colorOfUser(out.room, me.id) });
  } catch (e) {
    console.error("chess-api", e);
    return json(req, 500, { ok: false, error: "server-error" });
  }
});
