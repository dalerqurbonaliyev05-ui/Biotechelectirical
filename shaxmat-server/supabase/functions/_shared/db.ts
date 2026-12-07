// Supabase PostgREST va Realtime bilan ishlash (service_role, faqat Edge Function ichida).
import { newDraw, type PlayerStats, type RatingChange, type RatingEvent, type Room } from "./shaxmat-core.js";

const BASE = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

/** Har tomon oxirgi marta ko'ringan payt (ms) */
export interface Seen {
  w: number | null;
  b: number | null;
}

function toRow(r: Room): Row {
  // rating_change bu yerda YO'Q: uni faqat chess_apply_rating yozadi
  return {
    code: r.code,
    options: r.options,
    moves: r.moves,
    resigned: r.resigned,
    white: r.white,
    black: r.black,
    white_id: r.white?.id ?? null,
    black_id: r.black?.id ?? null,
    status: r.status,
    result: r.result,
    version: r.version,
    clock: r.clock,
    draw: r.draw,
    abandoned: r.abandoned,
    rated: r.rated,
  };
}

function fromRow(x: Row): Room {
  return {
    code: x.code,
    options: x.options,
    moves: x.moves ?? [],
    resigned: x.resigned ?? null,
    white: x.white ?? null,
    black: x.black ?? null,
    status: x.status,
    result: x.result ?? null,
    version: x.version,
    clock: x.clock ?? null,
    draw: x.draw ?? newDraw(),
    abandoned: x.abandoned ?? null,
    rated: x.rated === true,
    ratingChange: x.rating_change ?? null,
  };
}

const ms = (t: string | null | undefined): number | null => (t ? Date.parse(t) : null);

export async function getRoom(code: string): Promise<{ room: Room; seen: Seen } | null> {
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?code=eq.${code}&select=*`, { headers: H });
  if (!res.ok) throw new Error(`getRoom ${res.status}`);
  const rows = (await res.json()) as Row[];
  if (!rows.length) return null;
  return { room: fromRow(rows[0]), seen: { w: ms(rows[0].seen_w), b: ms(rows[0].seen_b) } };
}

/** Yangi xona. Kod band bo'lsa — false. */
export async function insertRoom(room: Room): Promise<boolean> {
  const res = await fetch(`${BASE}/rest/v1/chess_rooms`, {
    method: "POST",
    headers: { ...H, Prefer: "return=minimal" },
    body: JSON.stringify(toRow(room)),
  });
  if (res.status === 409) return false;
  if (!res.ok) throw new Error(`insertRoom ${res.status} ${await res.text()}`);
  return true;
}

/** Faqat bazadagi versiya `expected` bo'lsa yangilaydi (optimistik blokirovka). Muvaffaqiyatli bo'lsa true. */
export async function updateRoom(room: Room, expected: number): Promise<boolean> {
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?code=eq.${room.code}&version=eq.${expected}`, {
    method: "PATCH",
    headers: { ...H, Prefer: "return=representation" },
    body: JSON.stringify({ ...toRow(room), updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`updateRoom ${res.status} ${await res.text()}`);
  return ((await res.json()) as Row[]).length === 1;
}

/** O'yinchi ilovada ekanini belgilaydi (versiyaga tegmaydi). */
export async function touchSeen(code: string, color: "w" | "b"): Promise<void> {
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?code=eq.${code}`, {
    method: "PATCH",
    headers: { ...H, Prefer: "return=minimal" },
    body: JSON.stringify({ [`seen_${color}`]: new Date().toISOString() }),
  });
  if (!res.ok) console.error("touchSeen", res.status, await res.text());
}

export async function listMine(userId: number, onlyPlaying = false): Promise<{ room: Room; seen: Seen }[]> {
  const q =
    `or=(white_id.eq.${userId},black_id.eq.${userId})` +
    (onlyPlaying ? "&status=eq.playing" : "") +
    "&order=updated_at.desc&limit=10&select=*";
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?${q}`, { headers: H });
  if (!res.ok) throw new Error(`listMine ${res.status}`);
  return ((await res.json()) as Row[]).map((x) => ({ room: fromRow(x), seen: { w: ms(x.seen_w), b: ms(x.seen_b) } }));
}

/** Ikki o'yinchi oxirgi 24 soatda nechta reytingli o'yin boshlagan (joriy xonadan tashqari). */
export async function pairRatedCount(a: number, b: number, exceptCode: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const q =
    `or=(and(white_id.eq.${a},black_id.eq.${b}),and(white_id.eq.${b},black_id.eq.${a}))` +
    `&rated=is.true&created_at=gte.${since}&code=neq.${exceptCode}&select=code,status,rating_change&limit=100`;
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?${q}`, { headers: H });
  if (!res.ok) throw new Error(`pairRatedCount ${res.status}`);
  // Tugagan, lekin reyting yozilmagan (4 yurishdan oldin tugagan) o'yinlar limitga kirmaydi
  return ((await res.json()) as Row[]).filter((r) => r.status !== "finished" || r.rating_change !== null).length;
}

const PLAYER_COLS = "id,name,rating,games,wins,losses,draws";

export async function getPlayers(ids: number[]): Promise<PlayerStats[]> {
  if (!ids.length) return [];
  const res = await fetch(`${BASE}/rest/v1/chess_players?id=in.(${ids.join(",")})&select=${PLAYER_COLS}`, { headers: H });
  if (!res.ok) throw new Error(`getPlayers ${res.status}`);
  return (await res.json()) as PlayerStats[];
}

export async function getPlayer(id: number): Promise<PlayerStats | null> {
  return (await getPlayers([id]))[0] ?? null;
}

export async function topPlayers(limit: number): Promise<PlayerStats[]> {
  const q = `games=gt.0&order=rating.desc,updated_at.asc&limit=${limit}&select=${PLAYER_COLS}`;
  const res = await fetch(`${BASE}/rest/v1/chess_players?${q}`, { headers: H });
  if (!res.ok) throw new Error(`topPlayers ${res.status}`);
  return (await res.json()) as PlayerStats[];
}

/** Reytingi `rating` bo'lgan o'yinchining o'rni (undan yuqorilar soni + 1). */
export async function rankOf(rating: number): Promise<number> {
  const res = await fetch(`${BASE}/rest/v1/chess_players?games=gt.0&rating=gt.${rating}&select=id`, {
    method: "HEAD",
    headers: { ...H, Prefer: "count=exact", Range: "0-0" },
  });
  const total = Number((res.headers.get("content-range") ?? "").split("/")[1]);
  return Number.isFinite(total) ? total + 1 : 1;
}

/** Reytingni qo'llash (bazada bir marta; qayta chaqirilsa avvalgi natija qaytadi). */
export async function applyRating(code: string, events: RatingEvent[]): Promise<RatingChange | null> {
  const res = await fetch(`${BASE}/rest/v1/rpc/chess_apply_rating`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ p_code: code, p_events: events }),
  });
  if (!res.ok) throw new Error(`applyRating ${res.status} ${await res.text()}`);
  return (await res.json()) as RatingChange | null;
}

/** Realtime: xonadagi barcha tinglovchilarga yangi holatni yuboradi (xato bo'lsa e'tiborsiz — mijoz so'rov bilan ham yangilaydi). */
export async function broadcast(room: Room): Promise<void> {
  try {
    await fetch(`${BASE}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ messages: [{ topic: `chess-${room.code}`, event: "room", payload: room, private: false }] }),
    });
  } catch {
    /* e'tiborsiz */
  }
}
