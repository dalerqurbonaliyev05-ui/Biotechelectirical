// O'yin darajasidagi funksiyalar: yurishni tekshirib qo'llash, mat/pat/takrorlanish,
// SAN yozuvi, tahlil (UI uchun), saqlash va qayta tiklash. Hammasi sof va JSON-serializatsiya qilinadigan.
import { RULES } from "./rules.config";
import { FILE, RANK, kindOf, positionKey, signOf, sqName, startingState } from "./board";
import { applyMoveCore, isInCheck, legalMoves, moveLimitResult, prepareCtx } from "./moves";
import { computePower, economy, type Economy } from "./power";
import { supplyTotals, type SupplyTotals } from "./scoring";
import {
  BATTERY,
  DEFAULT_OPTIONS,
  KIND_LETTER,
  KING,
  PAWN,
  RELAY,
  other,
  type Color,
  type GameRecord,
  type GameResult,
  type GameState,
  type Move,
  type Options,
} from "./types";

export { startingState };

export function newGame(options: Partial<Options> = {}): GameState {
  return startingState({ ...DEFAULT_OPTIONS, ...options });
}

function sameMove(a: { from: number; to: number; promo?: number }, b: Move): boolean {
  return a.from === b.from && a.to === b.to && (a.promo ?? 0) === (b.promo ?? 0);
}

/** Yurishni qonuniy ro'yxatdan topadi (promo ko'rsatilmasa — Farzin deb olinadi). */
export function findLegal(st: GameState, mv: { from: number; to: number; promo?: number }): Move | null {
  const list = legalMoves(st);
  const exact = list.find((m) => sameMove(mv, m));
  if (exact) return exact;
  if (mv.promo === undefined) return list.find((m) => m.from === mv.from && m.to === mv.to && m.promo === 5) ?? null;
  return null;
}

/** Hozirgi tomonning qonuniy yurishi yo'qligi uchun natija. */
export function noMovesResult(st: GameState): GameResult {
  const me = st.turn;
  if (isInCheck(st)) return { winner: other(me), reason: "mate" };
  if (st.options.powerRules && st.blackout[me] !== null) return { winner: other(me), reason: "blackout-stuck" };
  return { winner: null, reason: "stalemate" };
}

function insufficientMaterial(st: GameState): boolean {
  let minors = 0;
  for (const p of st.board) {
    const k = kindOf(p);
    if (k === 0 || k === KING) continue;
    if (k === 2 || k === 3) minors++;
    else return false;
  }
  return minors <= 1;
}

/** Yurishni TEKSHIRIB qo'llaydi. Noqonuniy yurishda xato tashlaydi. */
export function applyMove(st: GameState, mv: { from: number; to: number; promo?: number }): GameState {
  if (st.result) throw new Error("O'yin tugagan");
  const legal = findLegal(st, mv);
  if (!legal) throw new Error(`Noqonuniy yurish: ${sqName(mv.from)}-${sqName(mv.to)}`);
  const next = applyMoveCore(st, legal);
  next.history = [...st.history, positionKey(next)];
  if (next.result) return next;

  const key = next.history[next.history.length - 1];
  let reps = 0;
  for (const h of next.history) if (h === key) reps++;
  if (reps >= RULES.repetitionCount) {
    next.result = { winner: null, reason: "repetition" };
    return next;
  }
  if (legalMoves(next).length === 0) {
    next.result = noMovesResult(next);
    return next;
  }
  if (!next.options.powerRules) {
    if (next.halfmove >= RULES.fiftyMoveHalfmoves) next.result = { winner: null, reason: "fifty-move" };
    else if (insufficientMaterial(next)) next.result = { winner: null, reason: "insufficient" };
  }
  return next;
}

export function resign(st: GameState, loser: Color): GameState {
  return { ...st, result: { winner: other(loser), reason: "resign" } };
}

// ---------- Tahlil (UI va izohlar uchun) ----------
export interface Analysis {
  legal: Move[];
  check: boolean;
  /** 1 = quvvatli */
  powered: Uint8Array;
  economy: Economy;
  supply: SupplyTotals;
  /** Dispetcher kataki (-1 — topilmadi) */
  kingSq: { w: number; b: number };
  kingPowered: { w: boolean; b: boolean };
}

export function analyze(st: GameState): Analysis {
  const ctx = prepareCtx(st);
  const legal = legalMoves(st, ctx);
  const powered = ctx.pw;
  let kw = -1;
  let kb = -1;
  for (let s = 0; s < 64; s++) {
    if (st.board[s] === KING) kw = s;
    else if (st.board[s] === -KING) kb = s;
  }
  return {
    legal,
    check: isInCheck(st, powered),
    powered,
    economy: economy(st.board),
    supply: supplyTotals(st.board, powered),
    kingSq: { w: kw, b: kb },
    kingPowered: { w: kw >= 0 && !!powered[kw], b: kb >= 0 && !!powered[kb] },
  };
}

/** Quvvat massivi tez olish uchun (powerRules o'chiq bo'lsa hammasi quvvatli). */
export const poweredOf = computePower;

// ---------- SAN ----------
export function moveToSan(before: GameState, mv: Move, after?: GameState): string {
  const piece = before.board[mv.from];
  const kind = kindOf(piece);
  let san: string;
  if (mv.kind === "castle-k") san = "O-O";
  else if (mv.kind === "castle-q") san = "O-O-O";
  else {
    const capture = mv.capture !== undefined && mv.capture !== 0;
    if (kind === PAWN) {
      san = capture ? "abcdefgh"[FILE[mv.from]] + "x" : "";
      san += sqName(mv.to);
      if (mv.promo) san += "=" + KIND_LETTER[mv.promo];
    } else {
      san = KIND_LETTER[kind];
      if (kind !== KING && kind !== RELAY && kind !== BATTERY) {
        // bir xil figura bir xil katakka bora olsa — ajratish
        const others = legalMoves(before).filter(
          (m) => m.to === mv.to && m.from !== mv.from && before.board[m.from] === piece,
        );
        if (others.length) {
          const sameFile = others.some((m) => FILE[m.from] === FILE[mv.from]);
          const sameRank = others.some((m) => RANK[m.from] === RANK[mv.from]);
          if (!sameFile) san += "abcdefgh"[FILE[mv.from]];
          else if (!sameRank) san += String(RANK[mv.from] + 1);
          else san += sqName(mv.from);
        }
      }
      san += (capture ? "x" : "") + sqName(mv.to);
    }
  }
  if (after) {
    if (after.result?.reason === "mate") san += "#";
    else if (isInCheck(after)) san += "+";
  }
  return san;
}

// ---------- Saqlash / qayta tiklash ----------
export function emptyRecord(options: Partial<Options> = {}): GameRecord {
  return { v: 1, options: { ...DEFAULT_OPTIONS, ...options }, moves: [] };
}

export interface Replayed {
  /** states[0] — boshlang'ich, states[i] — i-yurishdan keyin */
  states: GameState[];
  /** moves[i] — states[i] dan states[i+1] ga yurish (to'liq ma'lumot bilan) */
  moves: Move[];
  sans: string[];
}

/** Yozuvdan o'yinni qayta tiklaydi. Buzilgan yurish uchrasa, shu joygacha qaytaradi. */
export function replay(rec: GameRecord): Replayed {
  let st = startingState(rec.options);
  const out: Replayed = { states: [st], moves: [], sans: [] };
  for (const m of rec.moves) {
    const legal = st.result ? null : findLegal(st, m);
    if (!legal) break;
    const next = applyMove(st, legal);
    out.sans.push(moveToSan(st, legal, next));
    out.moves.push(legal);
    out.states.push(next);
    st = next;
  }
  if (rec.resigned && !st.result) {
    st = resign(st, rec.resigned);
    out.states[out.states.length - 1] = st;
  } else if (rec.final && !st.result) {
    st = { ...st, result: rec.final };
    out.states[out.states.length - 1] = st;
  }
  return out;
}

/** UI uchun: yozuv shakli to'g'rimi? (localStorage dan kelgan ma'lumotni tekshirish) */
export function isGameRecord(v: unknown): v is GameRecord {
  if (!v || typeof v !== "object") return false;
  const r = v as GameRecord;
  return (
    r.v === 1 &&
    !!r.options &&
    typeof r.options.powerRules === "boolean" &&
    typeof r.options.extended === "boolean" &&
    Array.isArray(r.moves) &&
    r.moves.every((m) => Number.isInteger(m.from) && Number.isInteger(m.to) && m.from >= 0 && m.from < 64 && m.to >= 0 && m.to < 64)
  );
}

export { moveLimitResult, signOf };
