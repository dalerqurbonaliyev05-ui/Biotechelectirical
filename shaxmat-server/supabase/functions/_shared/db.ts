// Supabase PostgREST va Realtime bilan ishlash (service_role, faqat Edge Function ichida).
import type { Room } from "./shaxmat-core.js";

const BASE = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

function toRow(r: Room): Row {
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
  };
}

export async function getRoom(code: string): Promise<Room | null> {
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?code=eq.${code}&select=*`, { headers: H });
  if (!res.ok) throw new Error(`getRoom ${res.status}`);
  const rows = (await res.json()) as Row[];
  return rows.length ? fromRow(rows[0]) : null;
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

/** Faqat `version - 1` bo'lsa yangilaydi (optimistik blokirovka). Muvaffaqiyatli bo'lsa true. */
export async function updateRoom(room: Room): Promise<boolean> {
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?code=eq.${room.code}&version=eq.${room.version - 1}`, {
    method: "PATCH",
    headers: { ...H, Prefer: "return=representation" },
    body: JSON.stringify({ ...toRow(room), updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`updateRoom ${res.status} ${await res.text()}`);
  return ((await res.json()) as Row[]).length === 1;
}

export async function listMine(userId: number): Promise<Room[]> {
  const q = `or=(white_id.eq.${userId},black_id.eq.${userId})&order=updated_at.desc&limit=10&select=*`;
  const res = await fetch(`${BASE}/rest/v1/chess_rooms?${q}`, { headers: H });
  if (!res.ok) throw new Error(`listMine ${res.status}`);
  return ((await res.json()) as Row[]).map(fromRow);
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
