// Energetika shaxmati onlayn API. Kirish: Telegram Mini App `initData` (HMAC imzosi bilan tekshiriladi).
// POST { action, initData, ... }
//   create {options, color?, time?} · join · get · move {move} · resign · offer-draw · accept-draw · decline-draw  ({code})
//   mine · profile · leaderboard
import {
  acceptDraw,
  colorOfUser,
  createRoom,
  declineDraw,
  displayName,
  joinRoom,
  makeMove,
  newRoomCode,
  normalizeCode,
  offerDraw,
  ratingEvents,
  RATING,
  resignRoom,
  roomView,
  sanitizeOptions,
  sanitizeTime,
  settleClock,
  validateInitData,
  withRatings,
  type Outcome,
  type Player,
  type PlayerStats,
  type Room,
} from "../_shared/shaxmat-core.js";
import {
  applyRating,
  broadcast,
  getPlayer,
  getPlayers,
  getRoom,
  insertRoom,
  listMine,
  pairRatedCount,
  rankOf,
  topPlayers,
  touchSeen,
  updateRoom,
  type Seen,
} from "../_shared/db.ts";

const BOT_TOKEN = Deno.env.get("TG_BOT_TOKEN") ?? "";
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://www.energyvibe.uz,https://energyvibe.uz")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/** `seen_*` ustunini shundan tez-tez yangilamaymiz */
const SEEN_EVERY_MS = 10_000;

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
  "draw-not-allowed": 409,
  "no-draw-offer": 409,
  "bad-request": 400,
  conflict: 409,
};
const fail = (req: Request, error: string) => json(req, STATUS[error] ?? 400, { ok: false, error });

/** Tugagan xona uchun reytingni qo'llaydi (bazada bir marta). Xato bo'lsa keyingi so'rovda qayta urinadi. */
async function settleRating(room: Room): Promise<Room> {
  if (room.status !== "finished" || room.ratingChange) return room;
  const ev = ratingEvents(room);
  if (!Array.isArray(ev)) return room;
  try {
    const change = await applyRating(room.code, ev);
    return change ? { ...room, ratingChange: change } : room;
  } catch (e) {
    console.error("applyRating", room.code, e);
    return room;
  }
}

/**
 * Xonani o'qiydi, avval soatni tekshiradi (vaqt tugagan bo'lsa — yakunlaydi), so'ng `change` ni qo'llaydi.
 * Versiya to'qnashsa 3 martagacha qayta urinadi. Amal rad etilsa ham, vaqt tugagani saqlanadi.
 */
async function mutate(code: string, change: (room: Room) => Outcome): Promise<Outcome> {
  for (let i = 0; i < 3; i++) {
    const got = await getRoom(code);
    if (!got) return { ok: false, error: "no-room" };
    const base = got.room;
    const settled = settleClock(base, Date.now(), got.seen);
    const out = change(settled);
    const target = out.ok ? out.room : settled;
    if (target.version === base.version) return out.ok ? { ok: true, room: await settleRating(base) } : out;
    if (await updateRoom(target, base.version)) {
      await broadcast(target);
      const rated = await settleRating(target);
      return out.ok ? { ok: true, room: rated } : out;
    }
  }
  return { ok: false, error: "conflict" as never };
}

/** O'qish: ko'ringanlikni belgilaydi, vaqt tugaganini saqlaydi, kerak bo'lsa reytingni qo'llaydi. */
// touch=false: faqat soatni hisoblaydi, «ilovada» belgisini qo'ymaydi (ilova yashirin yoki profil so'rovi)
async function readRoom(code: string, userId: number, touch = true): Promise<{ room: Room; seen: Seen } | null> {
  for (let i = 0; i < 3; i++) {
    const got = await getRoom(code);
    if (!got) return null;
    const now = Date.now();
    // Avval soat — ko'ringanlik belgilanishidan OLDINGI holat bilan (uzoq vaqtdan keyin qaytgan o'yinchi "ilovada edi" hisoblanmasin)
    const settled = settleClock(got.room, now, got.seen);
    if (settled !== got.room) {
      if (!(await updateRoom(settled, got.room.version))) continue; // boshqa so'rov o'zgartirdi — qayta o'qiymiz
      await broadcast(settled);
    }
    const color = colorOfUser(settled, userId);
    if (touch && color && settled.status !== "finished" && (got.seen[color] === null || now - got.seen[color]! > SEEN_EVERY_MS)) {
      await touchSeen(code, color);
      got.seen = { ...got.seen, [color]: now };
    }
    return { room: await settleRating(settled), seen: got.seen };
  }
  return null;
}

function seenAgo(seen: Seen, now: number) {
  return { w: seen.w === null ? null : now - seen.w, b: seen.b === null ? null : now - seen.b };
}

function emptyStats(me: Player): PlayerStats {
  return { id: me.id, name: me.name, rating: RATING.start, games: 0, wins: 0, losses: 0, draws: 0 };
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
      return json(req, 200, { ok: true, rooms: rooms.map(({ room }) => ({ ...roomView(room), me: colorOfUser(room, me.id) })) });
    }

    if (action === "profile") {
      // Tashlab ketilgan o'yinlarni yakunlaymiz (vaqt tugagan bo'lsa) va qolib ketgan reytingni qo'llaymiz
      for (const { room } of await listMine(me.id)) {
        if (room.status === "playing" && room.clock) await readRoom(room.code, me.id, false);
        else if (room.status === "finished" && room.rated && !room.ratingChange) await settleRating(room);
      }
      const player = (await getPlayer(me.id)) ?? emptyStats(me);
      const rank = player.games > 0 ? await rankOf(player.rating) : null;
      return json(req, 200, { ok: true, player, rank });
    }

    if (action === "leaderboard") {
      const [top, mine] = await Promise.all([topPlayers(50), getPlayer(me.id)]);
      const rank = mine && mine.games > 0 ? await rankOf(mine.rating) : null;
      return json(req, 200, { ok: true, top, me: mine, rank });
    }

    if (action === "create") {
      const options = sanitizeOptions(body.options);
      const time = sanitizeTime(body.time);
      const pick = body.color === "w" || body.color === "b" ? body.color : Math.random() < 0.5 ? "w" : "b";
      const stats = await getPlayer(me.id);
      const creator: Player = { ...me, rating: stats?.rating ?? RATING.start };
      for (let i = 0; i < 5; i++) {
        const room = createRoom(newRoomCode(), options, creator, pick, time);
        if (await insertRoom(room)) {
          await touchSeen(room.code, pick);
          return json(req, 200, { ok: true, room: roomView(room), me: pick, now: Date.now() });
        }
      }
      return json(req, 500, { ok: false, error: "no-code" });
    }

    const code = normalizeCode(body.code);
    if (!code) return fail(req, "bad-request");

    if (action === "get") {
      const got = await readRoom(code, me.id, body.visible !== false);
      if (!got) return fail(req, "no-room");
      const now = Date.now();
      return json(req, 200, {
        ok: true,
        room: roomView(got.room),
        me: colorOfUser(got.room, me.id),
        now,
        seenAgo: seenAgo(got.seen, now),
      });
    }

    let out: Outcome;
    if (action === "join") {
      const got = await getRoom(code);
      if (!got) return fail(req, "no-room");
      const creator = got.room.white ?? got.room.black;
      let rated = false;
      let ratings: Record<number, number> = {};
      if (creator && creator.id !== me.id && !colorOfUser(got.room, me.id)) {
        const [count, players] = await Promise.all([pairRatedCount(creator.id, me.id, code), getPlayers([creator.id, me.id])]);
        rated = count < RATING.pairDailyLimit;
        ratings = { [creator.id]: RATING.start, [me.id]: RATING.start };
        for (const p of players) ratings[p.id] = p.rating;
      }
      out = await mutate(code, (r) => {
        const j = joinRoom(r, me, { now: Date.now(), rated });
        return j.ok && j.room.version !== r.version ? { ok: true, room: withRatings(j.room, ratings) } : j;
      });
      if (out.ok) {
        const c = colorOfUser(out.room, me.id);
        if (c) await touchSeen(code, c);
      }
    } else if (action === "resign") out = await mutate(code, (r) => resignRoom(r, me.id, Date.now()));
    else if (action === "offer-draw") out = await mutate(code, (r) => offerDraw(r, me.id, Date.now()));
    else if (action === "accept-draw") out = await mutate(code, (r) => acceptDraw(r, me.id, Date.now()));
    else if (action === "decline-draw") out = await mutate(code, (r) => declineDraw(r, me.id));
    else if (action === "move") {
      const m = (body.move ?? {}) as { from?: unknown; to?: unknown; promo?: unknown };
      const promo = typeof m.promo === "number" ? m.promo : undefined;
      out = await mutate(code, (r) => makeMove(r, me.id, { from: Number(m.from), to: Number(m.to), promo }, Date.now()));
    } else return fail(req, "bad-request");

    if (!out.ok) return fail(req, out.error);
    return json(req, 200, { ok: true, room: roomView(out.room), me: colorOfUser(out.room, me.id), now: Date.now() });
  } catch (e) {
    console.error("chess-api", e);
    return json(req, 500, { ok: false, error: "server-error" });
  }
});
