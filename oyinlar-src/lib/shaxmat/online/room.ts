// Onlayn xona mantig'i — sof funksiyalar (ma'lumotlar bazasi va tarmoq yo'q).
// Server (Edge Function) va sinovlar shu modulni ishlatadi; har yurish o'sha dvigatel bilan tekshiriladi.
import { applyMove, emptyRecord, findLegal, replay } from "../game";
import type { Color, GameRecord, GameResult, Options } from "../types";

export interface Player {
  id: number;
  name: string;
}

export type RoomStatus = "waiting" | "playing" | "finished";

export interface Room {
  code: string;
  options: Options;
  moves: GameRecord["moves"];
  resigned: Color | null;
  white: Player | null;
  black: Player | null;
  status: RoomStatus;
  result: GameResult | null;
  /** Har o'zgarishda +1 (eskirgan yangilanishni rad etish uchun) */
  version: number;
}

export type RoomError =
  | "no-room"
  | "full"
  | "not-a-player"
  | "waiting"
  | "finished"
  | "not-your-turn"
  | "illegal-move"
  | "bad-request";

export type Outcome = { ok: true; room: Room } | { ok: false; error: RoomError };

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // O/0, I/1 chalkashmasin

export function newRoomCode(rand: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length)];
  return s;
}

export function isRoomCode(v: unknown): v is string {
  return typeof v === "string" && /^[2-9A-HJ-NP-Z]{6}$/.test(v);
}

export function normalizeCode(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const c = v.trim().toUpperCase();
  return isRoomCode(c) ? c : null;
}

export function sanitizeOptions(o: unknown): Options {
  const x = (o ?? {}) as Partial<Options>;
  const powerRules = x.powerRules !== false;
  return { powerRules, extended: powerRules && x.extended === true };
}

export function createRoom(code: string, options: Options, creator: Player, color: Color): Room {
  return {
    code,
    options,
    moves: [],
    resigned: null,
    white: color === "w" ? creator : null,
    black: color === "b" ? creator : null,
    status: "waiting",
    result: null,
    version: 0,
  };
}

export function colorOfUser(room: Room, userId: number): Color | null {
  if (room.white?.id === userId) return "w";
  if (room.black?.id === userId) return "b";
  return null;
}

/** Bo'sh o'rinni egallash. Allaqachon o'yinchi bo'lsa — o'zgarishsiz. */
export function joinRoom(room: Room, user: Player): Outcome {
  if (colorOfUser(room, user.id)) return { ok: true, room };
  if (room.white && room.black) return { ok: false, error: "full" };
  if (room.status === "finished") return { ok: false, error: "finished" };
  const next: Room = { ...room, version: room.version + 1 };
  if (!room.white) next.white = user;
  else next.black = user;
  next.status = "playing";
  return { ok: true, room: next };
}

function toRecord(room: Room): GameRecord {
  const rec = emptyRecord(room.options);
  rec.moves = room.moves;
  if (room.resigned) rec.resigned = room.resigned;
  return rec;
}

/** Yozuvdagi oxirgi holat (natija bilan). */
export function lastState(room: Room) {
  const r = replay(toRecord(room));
  return r.states[r.states.length - 1];
}

export function makeMove(
  room: Room,
  userId: number,
  mv: { from: number; to: number; promo?: number },
): Outcome {
  const color = colorOfUser(room, userId);
  if (!color) return { ok: false, error: "not-a-player" };
  if (room.status === "waiting") return { ok: false, error: "waiting" };
  if (room.status === "finished") return { ok: false, error: "finished" };
  if (!Number.isInteger(mv.from) || !Number.isInteger(mv.to) || mv.from < 0 || mv.from > 63 || mv.to < 0 || mv.to > 63) {
    return { ok: false, error: "bad-request" };
  }
  const st = lastState(room);
  if (st.turn !== color) return { ok: false, error: "not-your-turn" };
  const legal = findLegal(st, mv);
  if (!legal) return { ok: false, error: "illegal-move" };
  const after = applyMove(st, legal);
  const entry: GameRecord["moves"][number] = legal.promo
    ? { from: legal.from, to: legal.to, promo: legal.promo }
    : { from: legal.from, to: legal.to };
  return {
    ok: true,
    room: {
      ...room,
      moves: [...room.moves, entry],
      status: after.result ? "finished" : "playing",
      result: after.result,
      version: room.version + 1,
    },
  };
}

export function resignRoom(room: Room, userId: number): Outcome {
  const color = colorOfUser(room, userId);
  if (!color) return { ok: false, error: "not-a-player" };
  if (room.status !== "playing") return { ok: false, error: room.status === "finished" ? "finished" : "waiting" };
  return {
    ok: true,
    room: {
      ...room,
      resigned: color,
      status: "finished",
      result: { winner: color === "w" ? "b" : "w", reason: "resign" },
      version: room.version + 1,
    },
  };
}

/** Mijozga qaytariladigan ko'rinish (hozircha — butun xona). */
export function roomView(room: Room): Room {
  return room;
}
