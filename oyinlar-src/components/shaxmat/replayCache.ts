// O'yin yozuvini qayta tiklash (replay) — oldingi natijadan boshlab, faqat yangi yurishlarni hisoblab.
// Har yurishda butun o'yinni boshidan o'ynamaslik uchun modul darajasida eng oxirgi natija eslab qolinadi.
import { FILE, RANK, sq } from "@/lib/shaxmat/board";
import { applyMove, findLegal, moveToSan, resign, startingState } from "@/lib/shaxmat/game";
import type { GameRecord, GameState, Move } from "@/lib/shaxmat/types";

export interface Played {
  /** states[0] — boshlang'ich, states[i] — i-yurishdan keyin */
  states: GameState[];
  /** moves[i]: states[i] → states[i+1] */
  moves: Move[];
  sans: string[];
  /** ids[i][katak] — figuraning barqaror raqami (animatsiya uchun), -1 — bo'sh */
  ids: Int16Array[];
}

function startIds(st: GameState): Int16Array {
  const ids = new Int16Array(64).fill(-1);
  for (let s = 0; s < 64; s++) if (st.board[s] !== 0) ids[s] = s;
  return ids;
}

function nextIds(prev: Int16Array, mv: Move): Int16Array {
  const ids = prev.slice();
  const moving = ids[mv.from];
  ids[mv.from] = -1;
  if (mv.kind === "ep") ids[sq(FILE[mv.to], RANK[mv.from])] = -1;
  ids[mv.to] = moving;
  if (mv.kind === "castle-k") {
    ids[mv.to - 1] = ids[mv.to + 1];
    ids[mv.to + 1] = -1;
  } else if (mv.kind === "castle-q") {
    ids[mv.to + 1] = ids[mv.to - 2];
    ids[mv.to - 2] = -1;
  }
  return ids;
}

let last: { rec: GameRecord; played: Played } | null = null;

function sameStart(a: GameRecord, b: GameRecord): boolean {
  return a.options.powerRules === b.options.powerRules && a.options.extended === b.options.extended;
}

function samePrefix(a: GameRecord["moves"], b: GameRecord["moves"], n: number): boolean {
  for (let i = 0; i < n; i++) {
    if (a[i].from !== b[i].from || a[i].to !== b[i].to || (a[i].promo ?? 0) !== (b[i].promo ?? 0)) return false;
  }
  return true;
}

/** Yozuvdan o'yinni tiklaydi. `resigned`/`final` bo'lsa, oxirgi holatga shu natija qo'yiladi. */
export function playRecord(rec: GameRecord): Played {
  let base: Played;
  let from = 0;
  if (last && sameStart(last.rec, rec)) {
    const have = last.played.moves.length;
    const common = Math.min(have, rec.moves.length);
    if (samePrefix(last.rec.moves, rec.moves, common)) {
      // oldingi natijaning umumiy qismini qayta ishlatamiz
      base = {
        states: last.played.states.slice(0, common + 1),
        moves: last.played.moves.slice(0, common),
        sans: last.played.sans.slice(0, common),
        ids: last.played.ids.slice(0, common + 1),
      };
      from = common;
    } else base = fresh(rec);
  } else base = fresh(rec);

  let st = base.states[base.states.length - 1];
  for (let i = from; i < rec.moves.length; i++) {
    const legal = st.result ? null : findLegal(st, rec.moves[i]);
    if (!legal) break;
    const next = applyMove(st, legal);
    base.sans.push(moveToSan(st, legal, next));
    base.moves.push(legal);
    base.states.push(next);
    base.ids.push(nextIds(base.ids[base.ids.length - 1], legal));
    st = next;
  }
  // Keshga taslimsiz holat yoziladi
  last = { rec: { ...rec, resigned: undefined, final: undefined }, played: base };

  if (rec.resigned && !st.result) {
    const states = base.states.slice();
    states[states.length - 1] = resign(st, rec.resigned);
    return { ...base, states };
  }
  if (rec.final && !st.result) {
    const states = base.states.slice();
    states[states.length - 1] = { ...st, result: rec.final };
    return { ...base, states };
  }
  return base;
}

function fresh(rec: GameRecord): Played {
  const st = startingState(rec.options);
  return { states: [st], moves: [], sans: [], ids: [startIds(st)] };
}
