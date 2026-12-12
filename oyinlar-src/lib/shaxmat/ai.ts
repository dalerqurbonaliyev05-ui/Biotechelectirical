// Kompyuter raqib: negamax + alpha-beta, iterativ chuqurlashtirish, vaqt cheklovi.
// Baholash: material, quvvatli figuralar, quvvat balansi, ta'minlangan MVt, Dispetcher xavfsizligi
// va zaxira (N-1: "zaif bo'g'inlar" — olib tashlansa tarmoqni bo'ladigan figuralar jarimasi).
import { RULES, type AiLevel } from "./rules.config";
import { FILE, RANK, KING_TO, findKing, kindOf, positionKey } from "./board";
import { noMovesResult } from "./game";
import { applyMoveCore, cachedPower, legalMoves, prepareCtx } from "./moves";
import { economy, weakLinkCount } from "./power";
import { supplyTotals } from "./scoring";
import { KING, PAWN, other, type Color, type GameResult, type GameState, type Move } from "./types";

const MATE = 30000;
const LIMIT_WIN = 20000;
const INF = 1_000_000;

class Timeout extends Error {}

export interface SearchInfo {
  move: Move | null;
  score: number;
  depth: number;
  nodes: number;
  ms: number;
}

export interface SearchOptions {
  timeMs?: number;
  maxDepth?: number;
  rng?: () => number;
}

// ---------- Baholash ----------
const MATERIAL = (k: number): number => {
  const m = RULES.eval.material;
  return [0, m.P, m.N, m.B, m.R, m.Q, 0, m.L, m.A][k];
};

/** Baholash: HOZIRGI NAVBATDAGI tomon nuqtai nazaridan (santipiyoda). */
export function evaluate(st: GameState): number {
  const E = RULES.eval;
  const power = st.options.powerRules;
  const pw = cachedPower(st);
  let score = 0; // oq nuqtai nazaridan

  for (let s = 0; s < 64; s++) {
    const p = st.board[s];
    if (!p) continue;
    const k = kindOf(p);
    const sign = p > 0 ? 1 : -1;
    let v = MATERIAL(k);
    if (power && !pw[s] && k !== KING) v *= 1 - E.unpoweredLoss;
    // markazga yaqinlik va piyoda ilgarilashi
    const dc = Math.abs(FILE[s] - 3.5) + Math.abs(RANK[s] - 3.5);
    if (k !== KING) v += (7 - dc) * E.centre * (k === PAWN ? 0.6 : k === 4 ? 0.2 : 1);
    if (k === PAWN) v += (p > 0 ? RANK[s] - 1 : 6 - RANK[s]) * 5;
    score += sign * v;
  }

  if (power) {
    const eco = economy(st.board);
    const sup = supplyTotals(st.board, pw);
    const progress = Math.min(1, (st.moves.w + st.moves.b) / (2 * RULES.moveLimit));
    score += (sup.w - sup.b) * (E.supplyBase + E.supplyEndgame * progress * progress);
    for (const c of ["w", "b"] as Color[]) {
      const sg = c === "w" ? 1 : -1;
      const ks = findKing(st.board, c);
      if (ks >= 0 && !pw[ks]) {
        score -= sg * E.kingUnpowered;
        const t = st.blackout[c];
        if (t !== null) score -= sg * (E.kingTimer / Math.max(1, t) - E.kingTimer / RULES.blackoutMoves);
      }
      if (eco.overloaded[c]) {
        score -= sg * (E.overloadFlat + E.overloadPerMw * (eco.consumption[c] - eco.production[c]));
      }
      // zaxira (N-1): kesuvchi uchlar
      score -= sg * E.weakLink * weakLinkCount(st.board, c);
    }
  }
  // Dispetcher atrofidagi himoya
  for (const c of ["w", "b"] as Color[]) {
    const ks = findKing(st.board, c);
    if (ks < 0) continue;
    let guards = 0;
    for (const a of KING_TO[ks]) if (st.board[a] !== 0 && (st.board[a] > 0) === (c === "w")) guards++;
    score += (c === "w" ? 1 : -1) * Math.min(guards, 3) * E.kingShield;
  }
  return st.turn === "w" ? score : -score;
}

function terminalScore(r: GameResult, side: Color, ply: number): number {
  if (!r.winner) return 0;
  const base = r.reason === "move-limit" ? LIMIT_WIN : MATE;
  return (r.winner === side ? 1 : -1) * (base - ply);
}

// ---------- Qidiruv ----------
const ORDER_VALUE = [0, 100, 320, 330, 500, 900, 20000, 150, 150];

function orderMoves(st: GameState, moves: Move[], pvMove: Move | null, killers: (Move | null)[] | undefined): Move[] {
  const scored = moves.map((m) => {
    let sc = 0;
    if (pvMove && pvMove.from === m.from && pvMove.to === m.to && pvMove.promo === m.promo) sc += 1_000_000;
    if (m.capture) sc += 10 * ORDER_VALUE[kindOf(m.capture)] - ORDER_VALUE[kindOf(st.board[m.from])] / 10 + 10_000;
    if (m.promo) sc += 8000 + ORDER_VALUE[m.promo];
    if (killers && (killers[0] === m || killers[1] === m)) sc += 5000;
    return { m, sc };
  });
  scored.sort((a, b) => b.sc - a.sc);
  return scored.map((x) => x.m);
}

interface Ctx {
  start: number;
  limit: number;
  nodes: number;
  killers: (Move | null)[][];
}

function checkTime(c: Ctx): void {
  if ((c.nodes & 255) === 0 && performance.now() - c.start > c.limit) throw new Timeout();
}

function quiesce(st: GameState, alpha: number, beta: number, ply: number, qd: number, c: Ctx): number {
  c.nodes++;
  checkTime(c);
  if (st.result) return terminalScore(st.result, st.turn, ply);
  const stand = evaluate(st);
  if (qd <= 0) return stand;
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const caps = orderMoves(st, legalMoves(st, prepareCtx(st), false), null, undefined);
  for (const m of caps) {
    const child = applyMoveCore(st, m);
    const v = -quiesce(child, -beta, -alpha, ply + 1, qd - 1, c);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

function negamax(st: GameState, depth: number, alpha: number, beta: number, ply: number, c: Ctx): number {
  c.nodes++;
  checkTime(c);
  if (st.result) return terminalScore(st.result, st.turn, ply);
  if (depth <= 0) return quiesce(st, alpha, beta, ply, 3, c);
  const moves = legalMoves(st);
  if (moves.length === 0) return terminalScore(noMovesResult(st), st.turn, ply);
  const ordered = orderMoves(st, moves, null, c.killers[ply]);
  let best = -INF;
  for (const m of ordered) {
    const child = applyMoveCore(st, m);
    const v = -negamax(child, depth - 1, -beta, -alpha, ply + 1, c);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) {
      if (!m.capture) {
        const k = (c.killers[ply] ??= [null, null]);
        if (k[0] !== m) {
          k[1] = k[0];
          k[0] = m;
        }
      }
      break;
    }
  }
  return best;
}

function sameMove(a: Move | null, b: Move): boolean {
  return !!a && a.from === b.from && a.to === b.to && a.promo === b.promo;
}

/** Eng yaxshi yurishni qidiradi (sinxron; Web Worker ichida chaqiriladi). */
export function searchBest(st: GameState, level: AiLevel, opts: SearchOptions = {}): SearchInfo {
  const cfg = RULES.ai[level];
  const limit = opts.timeMs ?? cfg.timeMs;
  const maxDepth = opts.maxDepth ?? cfg.maxDepth;
  const rng = opts.rng ?? Math.random;
  const c: Ctx = { start: performance.now(), limit, nodes: 0, killers: [] };

  const rootMoves = legalMoves(st);
  if (rootMoves.length === 0) return { move: null, score: 0, depth: 0, nodes: 0, ms: 0 };
  if (rootMoves.length === 1) return { move: rootMoves[0], score: 0, depth: 0, nodes: 1, ms: 0 };

  // Uchinchi takrorlanishga olib keladigan yurishlardan qochish (agar boshqa yaxshi variant bo'lsa)
  const seen = new Map<string, number>();
  for (const k of st.history) seen.set(k, (seen.get(k) ?? 0) + 1);
  const repeats = (m: Move): boolean => {
    const key = positionKey(applyMoveCore(st, m));
    return (seen.get(key) ?? 0) >= RULES.repetitionCount - 1;
  };

  let best: Move = rootMoves[0];
  let bestScore = -INF;
  let doneDepth = 0;
  let ordered = orderMoves(st, rootMoves, null, undefined);
  const rootScores = new Map<Move, number>();

  try {
    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -INF;
      let iterBest: Move = ordered[0];
      let iterScore = -INF;
      const scores = new Map<Move, number>();
      for (const m of ordered) {
        const child = applyMoveCore(st, m);
        let v = -negamax(child, depth - 1, -INF, -alpha, 1, c);
        if (repeats(m) && v > -200) v = Math.min(v, -150); // takrorlanishdan qoch
        scores.set(m, v);
        if (v > iterScore) {
          iterScore = v;
          iterBest = m;
        }
        if (v > alpha) alpha = v;
      }
      best = iterBest;
      bestScore = iterScore;
      doneDepth = depth;
      rootScores.clear();
      scores.forEach((v, k) => rootScores.set(k, v));
      // keyingi iteratsiyada eng yaxshi yurish birinchi
      ordered = [iterBest, ...ordered.filter((m) => !sameMove(iterBest, m))];
      if (Math.abs(iterScore) > MATE - 100) break;
      if (performance.now() - c.start > limit * 0.6) break; // keyingi chuqurlik sig'maydi
    }
  } catch (e) {
    if (!(e instanceof Timeout)) throw e;
  }

  // Oson/o'rta daraja: ba'zan eng yaxshisiga yaqin boshqa yurishni tanlash
  if (cfg.blunder > 0 && rng() < cfg.blunder && rootScores.size > 1) {
    const pool = [...rootScores.entries()].filter(([, v]) => v >= bestScore - cfg.blunderMargin);
    if (pool.length > 1) best = pool[Math.floor(rng() * pool.length)][0];
  }
  return { move: best, score: bestScore, depth: doneDepth, nodes: c.nodes, ms: performance.now() - c.start };
}

export { other };
