// Onlayn xona mantig'i — sof funksiyalar (ma'lumotlar bazasi va tarmoq yo'q).
// Server (Edge Function) va sinovlar shu modulni ishlatadi; har yurish o'sha dvigatel bilan tekshiriladi.
import { applyMove, emptyRecord, findLegal, replay } from "../game";
import type { Color, GameRecord, GameResult, Options } from "../types";
import type { RatingChange } from "./rating";

export interface Player {
  id: number;
  name: string;
  /** O'yin boshlangandagi reyting (ko'rsatish uchun) */
  rating?: number;
}

/** Shaxmat soati (ms). `since` — navbatdagi tomon soati yurgan payt (server vaqti), to'xtagan bo'lsa null. */
export interface Clock {
  limitMs: number;
  w: number;
  b: number;
  since: number | null;
}

export interface DrawState {
  /** Hozirgi (yoki qabul qilingan) taklif egasi */
  offer: Color | null;
  /** Har tomon oxirgi marta qaysi yurish sonida taklif qilgan (spam bo'lmasin: bir yurishda bir marta) */
  lastPly: { w: number; b: number };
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
  /** Soatsiz eski xonalarda null */
  clock: Clock | null;
  draw: DrawState;
  /** Vaqti tugaganda ilovada bo'lmagan (chiqib ketgan) tomon */
  abandoned: Color | null;
  /** Reytingga ta'sir qiladimi (qo'shilish paytida aniqlanadi) */
  rated: boolean;
  /** Reyting o'zgarishi — faqat server (baza funksiyasi) yozadi */
  ratingChange: RatingChange | null;
}

export type RoomError =
  | "no-room"
  | "full"
  | "not-a-player"
  | "waiting"
  | "finished"
  | "not-your-turn"
  | "illegal-move"
  | "draw-not-allowed"
  | "no-draw-offer"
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

/** Ilovada so'nggi shu vaqtdan beri ko'rinmagan o'yinchi "chiqib ketgan" hisoblanadi */
export const AWAY_MS = 45_000;

const other = (c: Color): Color => (c === "w" ? "b" : "w");
export const turnOf = (room: Pick<Room, "moves">): Color => (room.moves.length % 2 === 0 ? "w" : "b");

export function newDraw(): DrawState {
  return { offer: null, lastPly: { w: -1, b: -1 } };
}

/**
 * @param timeMin soat (daqiqa). Berilmasa — soatsiz xona.
 */
export function createRoom(code: string, options: Options, creator: Player, color: Color, timeMin?: number): Room {
  const limitMs = timeMin ? timeMin * 60_000 : 0;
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
    clock: limitMs ? { limitMs, w: limitMs, b: limitMs, since: null } : null,
    draw: newDraw(),
    abandoned: null,
    rated: false,
    ratingChange: null,
  };
}

/** Navbatdagi tomonning qolgan vaqti (ms) — `now` paytida. */
export function timeLeft(room: Pick<Room, "clock" | "moves">, color: Color, now: number): number | null {
  const c = room.clock;
  if (!c) return null;
  const run = c.since !== null && turnOf(room) === color ? now - c.since : 0;
  return Math.max(0, c[color] - run);
}

/** Soatni to'xtatadi: navbatdagi tomondan o'tgan vaqt ayriladi. */
function stopClock(room: Room, now: number): Clock | null {
  const c = room.clock;
  if (!c || c.since === null) return c;
  const t = turnOf(room);
  return { ...c, [t]: Math.max(0, c[t] - (now - c.since)), since: null };
}

/**
 * Vaqt tugaganini tekshiradi (har so'rovdan oldin). Tugagan bo'lsa — o'yin yakunlanadi.
 * @param seen har tomon oxirgi marta serverga murojaat qilgan payt (ms) — "chiqib ketdi"ni aniqlash uchun
 */
export function settleClock(room: Room, now: number, seen: { w: number | null; b: number | null }): Room {
  const c = room.clock;
  if (room.status !== "playing" || !c || c.since === null) return room;
  const t = turnOf(room);
  const flagAt = c.since + c[t];
  if (now < flagAt) return room;
  const last = seen[t];
  const away = last === null || flagAt - last > AWAY_MS;
  return {
    ...room,
    status: "finished",
    result: { winner: other(t), reason: "timeout" },
    clock: { ...c, [t]: 0, since: null },
    draw: { ...room.draw, offer: null },
    abandoned: away ? t : null,
    version: room.version + 1,
  };
}

export function colorOfUser(room: Room, userId: number): Color | null {
  if (room.white?.id === userId) return "w";
  if (room.black?.id === userId) return "b";
  return null;
}

/**
 * Bo'sh o'rinni egallash. Allaqachon o'yinchi bo'lsa — o'zgarishsiz.
 * O'yin boshlanadi: Janub (oq) soati yura boshlaydi.
 */
export function joinRoom(room: Room, user: Player, opts: { now?: number; rated?: boolean } = {}): Outcome {
  if (colorOfUser(room, user.id)) return { ok: true, room };
  if (room.white && room.black) return { ok: false, error: "full" };
  if (room.status === "finished") return { ok: false, error: "finished" };
  const next: Room = { ...room, version: room.version + 1, rated: opts.rated ?? false };
  if (!room.white) next.white = user;
  else next.black = user;
  next.status = "playing";
  if (next.clock) next.clock = { ...next.clock, since: opts.now ?? Date.now() };
  return { ok: true, room: next };
}

/** Ikkala o'yinchining reyting nusxasini yangilash (faqat ko'rsatish uchun, versiya o'zgarmaydi). */
export function withRatings(room: Room, ratings: Record<number, number>): Room {
  const put = (p: Player | null): Player | null => (p && ratings[p.id] !== undefined ? { ...p, rating: ratings[p.id] } : p);
  return { ...room, white: put(room.white), black: put(room.black) };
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
  now: number = Date.now(),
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
  // Soat: yurgan tomondan o'tgan vaqt ayriladi, raqib soati yura boshlaydi (o'yin tugasa — to'xtaydi)
  let clock = room.clock;
  if (clock && clock.since !== null) {
    const spent = now - clock.since;
    clock = { ...clock, [color]: Math.max(0, clock[color] - spent), since: after.result ? null : now };
  }
  // Raqib taklifiga javob o'rniga yurish — taklif rad etilgan hisoblanadi
  const draw = room.draw.offer && room.draw.offer !== color ? { ...room.draw, offer: null } : room.draw;
  return {
    ok: true,
    room: {
      ...room,
      moves: [...room.moves, entry],
      status: after.result ? "finished" : "playing",
      result: after.result,
      clock,
      draw: after.result ? { ...draw, offer: null } : draw,
      version: room.version + 1,
    },
  };
}

export function resignRoom(room: Room, userId: number, now: number = Date.now()): Outcome {
  const color = colorOfUser(room, userId);
  if (!color) return { ok: false, error: "not-a-player" };
  if (room.status !== "playing") return { ok: false, error: room.status === "finished" ? "finished" : "waiting" };
  return {
    ok: true,
    room: {
      ...room,
      resigned: color,
      status: "finished",
      result: { winner: other(color), reason: "resign" },
      clock: stopClock(room, now),
      draw: { ...room.draw, offer: null },
      version: room.version + 1,
    },
  };
}

function playingColor(room: Room, userId: number): { ok: true; color: Color } | { ok: false; error: RoomError } {
  const color = colorOfUser(room, userId);
  if (!color) return { ok: false, error: "not-a-player" };
  if (room.status !== "playing") return { ok: false, error: room.status === "finished" ? "finished" : "waiting" };
  return { ok: true, color };
}

/** Durang taklif qilish. Raqib allaqachon taklif qilgan bo'lsa — bu qabul qilish bilan teng. */
export function offerDraw(room: Room, userId: number, now: number = Date.now()): Outcome {
  const p = playingColor(room, userId);
  if (!p.ok) return p;
  if (room.draw.offer === other(p.color)) return acceptDraw(room, userId, now);
  if (room.draw.offer === p.color || room.draw.lastPly[p.color] >= room.moves.length) return { ok: false, error: "draw-not-allowed" };
  return {
    ok: true,
    room: {
      ...room,
      draw: { offer: p.color, lastPly: { ...room.draw.lastPly, [p.color]: room.moves.length } },
      version: room.version + 1,
    },
  };
}

/** Raqib taklifini qabul qilish — durang (taklif egasi `draw.offer` da qoladi: reytingdan 1 ayriladi). */
export function acceptDraw(room: Room, userId: number, now: number = Date.now()): Outcome {
  const p = playingColor(room, userId);
  if (!p.ok) return p;
  if (room.draw.offer !== other(p.color)) return { ok: false, error: "no-draw-offer" };
  return {
    ok: true,
    room: {
      ...room,
      status: "finished",
      result: { winner: null, reason: "agreement" },
      clock: stopClock(room, now),
      version: room.version + 1,
    },
  };
}

export function declineDraw(room: Room, userId: number): Outcome {
  const p = playingColor(room, userId);
  if (!p.ok) return p;
  if (room.draw.offer !== other(p.color)) return { ok: false, error: "no-draw-offer" };
  return { ok: true, room: { ...room, draw: { ...room.draw, offer: null }, version: room.version + 1 } };
}

/** Mijozga qaytariladigan ko'rinish (hozircha — butun xona). */
export function roomView(room: Room): Room {
  return room;
}
