// Yurishlar generatsiyasi (klassik harakatlar + energetik cheklovlar) va yurishni qo'llash.
import { RULES } from "./rules.config";
import {
  FILE,
  KING_TO,
  KNIGHT_TO,
  RANK,
  RAYS,
  findKing,
  inside,
  isColor,
  kindOf,
  signOf,
  sq,
} from "./board";
import { computePower, economy, nextBessBuffer, powerFor } from "./power";
import { isAttacked } from "./attacks";
import { supplyTotals } from "./scoring";

export { isAttacked };
import {
  BATTERY,
  BISHOP,
  KING,
  KNIGHT,
  PAWN,
  QUEEN,
  RELAY,
  ROOK,
  other,
  type Color,
  type GameResult,
  type GameState,
  type Move,
  type PromoKind,
} from "./types";

const PROMOS: PromoKind[] = [QUEEN, ROOK, BISHOP, KNIGHT];

/** Yurishdan keyin hisoblangan quvvat massivi shu holat obyekti bilan bog'lanadi (qayta hisoblamaslik uchun). */
const POWER_CACHE = new WeakMap<GameState, Uint8Array>();
export function cachedPower(st: GameState): Uint8Array {
  return POWER_CACHE.get(st) ?? computePower(st);
}

export function isInCheck(st: GameState, pw?: Uint8Array): boolean {
  const k = findKing(st.board, st.turn);
  if (k < 0) return false;
  return isAttacked(st.board, k, other(st.turn), st.options.powerRules ? (pw ?? cachedPower(st)) : null);
}

export interface MoveCtx {
  /** Yurishdan oldingi quvvat holati (ikkala tomon) */
  pw: Uint8Array;
  /** Yuruvchi tomon ORTIQCHA YUKLANGANmi */
  overloaded: boolean;
  /** Rele himoyasi tufayli tutib bo'lmaydigan kataklar (raqib figuralari) */
  prot: Uint8Array | null;
}

export function prepareCtx(st: GameState): MoveCtx {
  const pw = cachedPower(st);
  const overloaded = st.options.powerRules ? economy(st.board).overloaded[st.turn] : false;
  let prot: Uint8Array | null = null;
  if (st.options.extended) {
    const enemy = other(st.turn);
    const relay = signOf(enemy) * RELAY;
    for (let s = 0; s < 64; s++) {
      if (st.board[s] !== relay || !pw[s]) continue;
      for (const a of KING_TO[s]) {
        const p = st.board[a];
        if (!p || !isColor(p, enemy)) continue;
        const k = kindOf(p);
        if (k === KING || k === RELAY) continue;
        (prot ??= new Uint8Array(64))[a] = 1;
      }
    }
  }
  return { pw, overloaded, prot };
}

/** Psevdo-qonuniy yurishlar (Dispetcher xavfsizligi hali tekshirilmagan). */
function genPseudo(st: GameState, ctx: MoveCtx, quiet = true): Move[] {
  const { board } = st;
  const me = st.turn;
  const you = other(me);
  const sg = signOf(me);
  const power = st.options.powerRules;
  const out: Move[] = [];
  const maxLen = ctx.overloaded ? RULES.overload.maxSteps : 8;

  const capturable = (t: number): boolean => {
    const p = board[t];
    return p !== 0 && !isColor(p, me) && kindOf(p) !== KING && !(ctx.prot && ctx.prot[t]);
  };

  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p || !isColor(p, me)) continue;
    if (power && !ctx.pw[s]) continue; // QUVVATSIZ figura yura olmaydi
    const k = kindOf(p);
    const f = FILE[s];
    const r = RANK[s];

    if (k === PAWN) {
      const dir = sg;
      const startRank = me === "w" ? 1 : 6;
      const promoRank = me === "w" ? 7 : 0;
      const one = s + 8 * dir;
      if (board[one] === 0) {
        if (RANK[one] === promoRank) for (const pr of PROMOS) out.push({ from: s, to: one, promo: pr });
        else if (quiet) {
          out.push({ from: s, to: one });
          const two = s + 16 * dir;
          if (r === startRank && board[two] === 0 && !(ctx.overloaded && RULES.overload.blockDoublePush))
            out.push({ from: s, to: two, kind: "double" });
        }
      }
      for (const df of [-1, 1]) {
        if (!inside(f + df, r + dir)) continue;
        const t = sq(f + df, r + dir);
        if (capturable(t)) {
          const cap = board[t];
          if (RANK[t] === promoRank) for (const pr of PROMOS) out.push({ from: s, to: t, promo: pr, capture: cap });
          else out.push({ from: s, to: t, capture: cap });
        } else if (t === st.ep && board[t] === 0) {
          const cs = sq(f + df, r);
          if (board[cs] === -sg * PAWN && !(ctx.prot && ctx.prot[cs]))
            out.push({ from: s, to: t, kind: "ep", capture: board[cs] });
        }
      }
    } else if (k === KNIGHT) {
      for (const t of KNIGHT_TO[s]) {
        if (board[t] === 0) {
          if (quiet) out.push({ from: s, to: t });
        }
        else if (capturable(t)) out.push({ from: s, to: t, capture: board[t] });
      }
    } else if (k === KING || k === RELAY || k === BATTERY) {
      for (const t of KING_TO[s]) {
        if (board[t] === 0) {
          if (quiet) out.push({ from: s, to: t });
        } else if (capturable(t)) out.push({ from: s, to: t, capture: board[t] });
      }
      if (k === KING && quiet) genCastling(st, ctx, s, out);
    } else {
      const from = k === BISHOP ? 4 : 0;
      const to = k === ROOK ? 4 : 8;
      for (let d = from; d < to; d++) {
        const ray = RAYS[s][d];
        const len = Math.min(ray.length, maxLen);
        for (let i = 0; i < len; i++) {
          const t = ray[i];
          if (board[t] === 0) {
            if (quiet) out.push({ from: s, to: t });
            continue;
          }
          if (capturable(t)) out.push({ from: s, to: t, capture: board[t] });
          break;
        }
      }
    }
  }
  void you;
  return out;
}

function genCastling(st: GameState, ctx: MoveCtx, ks: number, out: Move[]): void {
  const me = st.turn;
  const you = other(me);
  const base = me === "w" ? 0 : 56;
  if (ks !== base + 4) return;
  const sg = signOf(me);
  const pw = st.options.powerRules ? ctx.pw : null;
  const { board } = st;
  const rights = st.castling;
  const kSide = rights.includes(me === "w" ? "K" : "k");
  const qSide = rights.includes(me === "w" ? "Q" : "q");
  if (!kSide && !qSide) return;
  if (isAttacked(board, ks, you, pw)) return;
  if (kSide && board[base + 7] === sg * ROOK && board[base + 5] === 0 && board[base + 6] === 0) {
    if (
      (!pw || ctx.pw[base + 7]) &&
      !isAttacked(board, base + 5, you, pw) &&
      !isAttacked(board, base + 6, you, pw)
    )
      out.push({ from: ks, to: base + 6, kind: "castle-k" });
  }
  if (
    qSide &&
    board[base] === sg * ROOK &&
    board[base + 1] === 0 &&
    board[base + 2] === 0 &&
    board[base + 3] === 0
  ) {
    if (
      (!pw || ctx.pw[base]) &&
      !isAttacked(board, base + 3, you, pw) &&
      !isAttacked(board, base + 2, you, pw)
    )
      out.push({ from: ks, to: base + 2, kind: "castle-q" });
  }
}

/** Barcha QONUNIY yurishlar (Dispetcher xavfsizligi quvvat holatini simulyatsiya qilib tekshiriladi). */
export function legalMoves(st: GameState, ctx: MoveCtx = prepareCtx(st), quiet = true): Move[] {
  if (st.result) return [];
  const pseudo = genPseudo(st, ctx, quiet);
  const me = st.turn;
  const you = other(me);
  const sg = signOf(me);
  const power = st.options.powerRules;
  const b = st.board.slice();
  const ksq = findKing(b, me);
  const epw = new Uint8Array(64);
  const out: Move[] = [];
  const buf = st.bess[you];

  for (const m of pseudo) {
    const piece = b[m.from];
    const dst = b[m.to];
    let capSq = -1;
    let capVal = 0;
    let rookFrom = -1;
    let rookTo = -1;
    b[m.to] = m.promo ? sg * m.promo : piece;
    b[m.from] = 0;
    if (m.kind === "ep") {
      capSq = sq(FILE[m.to], RANK[m.from]);
      capVal = b[capSq];
      b[capSq] = 0;
    } else if (m.kind === "castle-k") {
      rookFrom = m.to + 1;
      rookTo = m.to - 1;
    } else if (m.kind === "castle-q") {
      rookFrom = m.to - 2;
      rookTo = m.to + 1;
    }
    if (rookFrom >= 0) {
      b[rookTo] = b[rookFrom];
      b[rookFrom] = 0;
    }
    const k = kindOf(piece) === KING ? m.to : ksq;
    let attacked = false;
    if (k >= 0) {
      // Avval hamma raqib figura quvvatli deb tekshiramiz: hujum yo'q bo'lsa — quvvat hisobi shart emas.
      attacked = isAttacked(b, k, you, null);
      if (attacked && power) {
        powerFor(b, you, buf, epw);
        attacked = isAttacked(b, k, you, epw);
      }
    }
    // qaytarish
    if (rookFrom >= 0) {
      b[rookFrom] = b[rookTo];
      b[rookTo] = 0;
    }
    if (capSq >= 0) b[capSq] = capVal;
    b[m.from] = piece;
    b[m.to] = dst;
    if (!attacked) out.push(m);
  }
  return out;
}

export function legalMovesFrom(st: GameState, from: number): Move[] {
  return legalMoves(st).filter((m) => m.from === from);
}

const CORNER_RIGHT: Record<number, string> = { 0: "Q", 7: "K", 56: "q", 63: "k" };

/**
 * Qonuniy yurishni qo'llaydi va yangi holatni qaytaradi. Quvvat va blackout taymerlarini yangilaydi,
 * 40 yurish yakunini tekshiradi. Mat/pat/takrorlanish `game.ts: applyMove` da aniqlanadi.
 */
export function applyMoveCore(st: GameState, mv: Move): GameState {
  const me = st.turn;
  const you = other(me);
  const sg = signOf(me);
  const board = st.board.slice();
  const piece = board[mv.from];
  const kind = kindOf(piece);
  let captured = board[mv.to];

  board[mv.to] = mv.promo ? sg * mv.promo : piece;
  board[mv.from] = 0;
  if (mv.kind === "ep") {
    const cs = sq(FILE[mv.to], RANK[mv.from]);
    captured = board[cs];
    board[cs] = 0;
  } else if (mv.kind === "castle-k") {
    board[mv.to - 1] = board[mv.to + 1];
    board[mv.to + 1] = 0;
  } else if (mv.kind === "castle-q") {
    board[mv.to + 1] = board[mv.to - 2];
    board[mv.to - 2] = 0;
  }

  let castling = st.castling;
  if (kind === KING) castling = castling.replace(me === "w" ? /[KQ]/g : /[kq]/g, "");
  for (const s of [mv.from, mv.to]) {
    const right = CORNER_RIGHT[s];
    if (right) castling = castling.replace(right, "");
  }

  const next: GameState = {
    options: st.options,
    board,
    turn: you,
    castling,
    ep: mv.kind === "double" ? (mv.from + mv.to) >> 1 : -1,
    halfmove: kind === PAWN || captured !== 0 ? 0 : st.halfmove + 1,
    fullmove: me === "b" ? st.fullmove + 1 : st.fullmove,
    moves: { ...st.moves, [me]: st.moves[me] + 1 },
    blackout: { ...st.blackout },
    bess: { ...st.bess },
    history: st.history,
    result: null,
  };

  if (st.options.powerRules) updateEnergy(next, me);
  return next;
}

/** Yurishdan keyin: akkumulyator buferi, Dispetcher quvvati/taymeri, generatorsiz blackout, 40 yurish. */
function updateEnergy(st: GameState, mover: Color): void {
  const { board } = st;
  st.bess[mover] = nextBessBuffer(board, mover, st.bess[mover]);
  const pw = new Uint8Array(64);
  powerFor(board, "w", st.bess.w, pw);
  powerFor(board, "b", st.bess.b, pw);
  POWER_CACHE.set(st, pw);

  const lost: Record<Color, boolean> = { w: false, b: false };
  let reason: "blackout-timer" | "blackout-generator" = "blackout-timer";
  for (const c of ["w", "b"] as Color[]) {
    const ks = findKing(board, c);
    if (ks < 0 || pw[ks]) {
      st.blackout[c] = null;
      continue;
    }
    if (!hasSource(board, c, st.bess[c])) {
      lost[c] = true;
      reason = "blackout-generator";
    } else if (st.blackout[c] === null) {
      st.blackout[c] = RULES.blackoutMoves;
    } else if (c === mover) {
      st.blackout[c] = (st.blackout[c] as number) - 1;
      if (st.blackout[c] <= 0) lost[c] = true;
    }
  }

  if (lost.w && lost.b) st.result = { winner: null, reason: "mutual-blackout" };
  else if (lost.w || lost.b) st.result = { winner: lost.w ? "b" : "w", reason };
  else if (st.moves.w >= RULES.moveLimit && st.moves.b >= RULES.moveLimit) st.result = moveLimitResult(st, pw);
}

function hasSource(board: number[], c: Color, bessBuf: number): boolean {
  const sg = signOf(c);
  for (let s = 0; s < 64; s++) {
    const p = board[s] * sg;
    if (p === QUEEN || p === BISHOP || (p === BATTERY && bessBuf > 0)) return true;
  }
  return false;
}

/** 5) 40 yurish qoidasi: ko'proq ta'minlangan MVt, so'ng ko'proq ishlab chiqarish, so'ng durang. */
export function moveLimitResult(st: GameState, pw: Uint8Array = computePower(st)): GameResult {
  const sup = supplyTotals(st.board, pw);
  const eco = economy(st.board);
  const score = {
    supply: { w: sup.w, b: sup.b },
    production: { w: eco.production.w, b: eco.production.b },
  };
  let winner: Color | null = null;
  if (sup.w !== sup.b) winner = sup.w > sup.b ? "w" : "b";
  else if (eco.production.w !== eco.production.b) winner = eco.production.w > eco.production.b ? "w" : "b";
  return { winner, reason: "move-limit", score };
}
