// Onlayn reyting qoidalari — sof funksiyalar. Server (Edge Function) va UI shu modulni ishlatadi.
// Ma'lumotlar bazasidagi `chess_rating_delta` (shaxmat-server/supabase/migrations/0002_chess_rating.sql) shu jadval bilan
// bir xil bo'lishi shart: o'zgartirsangiz ikkalasini ham o'zgartiring.
import type { Color } from "../types";

export const RATING = {
  /** Yangi o'yinchi */
  start: 100,
  min: 100,
  max: 4000,
  /** Shu reytingdan boshlab (shu jumladan) yuqori jadval ishlaydi */
  highFrom: 1000,
  win: { low: 8, high: 12 },
  loss: { low: 7, high: 15 },
  /** Durang taklif qilgan (taklifi qabul qilingan) o'yinchidan */
  drawOfferPenalty: 1,
  /** Ilovadan chiqib ketib, vaqti tugagan o'yinchidan (mag'lubiyatga qo'shimcha) */
  leftPenalty: 1,
  /** Taslim, vaqt tugashi yoki kelishilgan durang shu yurishlardan (ikkala tomon jami) kam bo'lsa — reytingsiz */
  minPlies: 4,
  /** Bir juftlik 24 soatda ko'pi bilan shuncha reytingli o'yin o'ynaydi */
  pairDailyLimit: 5,
} as const;

/** Soat variantlari (daqiqa) */
export const TIME_CONTROLS = [5, 10, 15] as const;
export type TimeControl = (typeof TIME_CONTROLS)[number];
export const DEFAULT_TIME: TimeControl = 10;

export function sanitizeTime(v: unknown): TimeControl {
  return (TIME_CONTROLS as readonly unknown[]).includes(v) ? (v as TimeControl) : DEFAULT_TIME;
}

export type RatingResult = "win" | "loss" | "draw";

export function clampRating(r: number): number {
  return Math.min(RATING.max, Math.max(RATING.min, Math.round(r)));
}

/** Reyting o'zgarishi (chegaralashdan oldin). Jadval o'yin tugagan paytdagi reytingga qarab tanlanadi. */
export function ratingDelta(rating: number, result: RatingResult, penalty = 0): number {
  const high = rating >= RATING.highFrom;
  const base = result === "win" ? (high ? RATING.win.high : RATING.win.low) : result === "loss" ? -(high ? RATING.loss.high : RATING.loss.low) : 0;
  return base - penalty;
}

/** Yangi reyting (100–4000 oralig'ida) */
export function nextRating(rating: number, result: RatingResult, penalty = 0): number {
  return clampRating(rating + ratingDelta(rating, result, penalty));
}

export interface RatingEvent {
  color: Color;
  id: number;
  name: string;
  result: RatingResult;
  penalty: number;
}

export interface RatingChange {
  w?: { before: number; after: number };
  b?: { before: number; after: number };
}

/** O'yin natijasini reytingga aylantirish uchun kerakli xona ma'lumotlari (room.ts dagi Room ning bir qismi). */
export interface RatedRoomLike {
  status: "waiting" | "playing" | "finished";
  rated: boolean;
  moves: unknown[];
  white: { id: number; name: string } | null;
  black: { id: number; name: string } | null;
  result: { winner: Color | null; reason: string } | null;
  draw: { offer: Color | null };
  abandoned: Color | null;
}

export type RatingSkip = "not-finished" | "unrated" | "early";

/** Yurishlardan tashqari yakunlar — erta tugasa reytingsiz */
const EARLY_REASONS = new Set(["resign", "timeout", "agreement"]);

/** Tugagan o'yindan har o'yinchi uchun reyting hodisasi (id bo'yicha tartiblangan — bazada bloklash tartibi bir xil bo'lsin). */
export function ratingEvents(room: RatedRoomLike): RatingEvent[] | { skip: RatingSkip } {
  if (room.status !== "finished" || !room.result || !room.white || !room.black) return { skip: "not-finished" };
  if (!room.rated) return { skip: "unrated" };
  if (EARLY_REASONS.has(room.result.reason) && room.moves.length < RATING.minPlies) return { skip: "early" };
  const { winner, reason } = room.result;
  const events: RatingEvent[] = (["w", "b"] as const).map((c) => {
    const p = c === "w" ? room.white! : room.black!;
    const result: RatingResult = winner === null ? "draw" : winner === c ? "win" : "loss";
    let penalty = 0;
    if (reason === "agreement" && room.draw.offer === c) penalty += RATING.drawOfferPenalty;
    if (reason === "timeout" && room.abandoned === c && winner !== c) penalty += RATING.leftPenalty;
    return { color: c, id: p.id, name: p.name, result, penalty };
  });
  return events.sort((a, b) => a.id - b.id);
}

/** Bazasiz hisob (sinov va oldindan ko'rsatish uchun): joriy reytinglardan o'zgarish. */
export function previewChange(events: RatingEvent[], current: Record<number, number>): RatingChange {
  const out: RatingChange = {};
  for (const e of events) {
    const before = current[e.id] ?? RATING.start;
    out[e.color] = { before, after: nextRating(before, e.result, e.penalty) };
  }
  return out;
}

/** O'yin oxirida ko'rsatiladigan qisqa matn: "+12 (1012 → 1024)" */
export function changeText(c: { before: number; after: number }): string {
  const d = c.after - c.before;
  return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d)} (${c.before} → ${c.after})`;
}

export const SKIP_TEXT: Record<Exclude<RatingSkip, "not-finished">, string> = {
  unrated: `Reytingsiz o'yin: bu juftlik 24 soatda ${RATING.pairDailyLimit} ta reytingli o'yin o'ynab bo'ldi.`,
  early: `O'yin ${RATING.minPlies} yurishdan oldin tugadi — reyting o'zgarmadi.`,
};
