// ULANISH ZANJIRI va QUVVAT BALANSI.
// Do'st figuralar orasida "ulanish" (edge) bor, agar:
//   a) Chebyshev masofasi <= connection.maxDistance; yoki
//   b) ulardan biri Rux va ular bitta qator/ustunda, orasida to'siq yo'q (magistral LEP); yoki
//   c) ulardan biri Ot va masofa <= connection.knightDistance.
// Figura "QUVVATLI" — agar uning ulanish komponentida kamida bitta manba bo'lsa:
//   tirik generator (Farzin, Fil) yoki buferi tugamagan Akkumulyator.
import { RULES } from "./rules.config";
import { FILE, RANK, cheb, isColor, kindOf } from "./board";
import { BATTERY, BISHOP, KNIGHT, QUEEN, ROOK, type Color, type GameState } from "./types";

/** a va b bitta qator/ustunda va orasida hech qanday figura yo'qmi? */
export function lineClear(board: number[], a: number, b: number): boolean {
  let step: number;
  if (FILE[a] === FILE[b]) step = RANK[a] < RANK[b] ? 8 : -8;
  else if (RANK[a] === RANK[b]) step = FILE[a] < FILE[b] ? 1 : -1;
  else return false;
  for (let s = a + step; s !== b; s += step) if (board[s] !== 0) return false;
  return true;
}

/** Ikki do'st figura a, b orasida ulanish bormi? (rangni tekshirmaydi) */
export function isLinked(board: number[], a: number, b: number): boolean {
  const d = cheb(a, b);
  if (d <= RULES.connection.maxDistance) return true;
  const ka = kindOf(board[a]);
  const kb = kindOf(board[b]);
  if ((ka === KNIGHT || kb === KNIGHT) && d <= RULES.connection.knightDistance) return true;
  if ((ka === ROOK || kb === ROOK) && lineClear(board, a, b)) return true;
  return false;
}

const SQS = new Int8Array(32);
const PAR = new Int8Array(32);
const HAS_GEN = new Uint8Array(32);
const HAS_BUF = new Uint8Array(32);

function find(i: number): number {
  while (PAR[i] !== i) {
    PAR[i] = PAR[PAR[i]];
    i = PAR[i];
  }
  return i;
}

/**
 * Bitta tomon uchun quvvat holatini hisoblaydi va `out[kvadrat]` ga yozadi (faqat shu tomon kataklariga).
 * `genOut` berilsa — "generatorga ulangan" belgisi (bufersiz) ham yoziladi.
 */
export function powerFor(
  board: number[],
  color: Color,
  bessBuf: number,
  out: Uint8Array,
  genOut?: Uint8Array,
): void {
  let n = 0;
  for (let s = 0; s < 64; s++) if (isColor(board[s], color)) SQS[n++] = s;
  for (let i = 0; i < n; i++) {
    PAR[i] = i;
    HAS_GEN[i] = 0;
    HAS_BUF[i] = 0;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const ri = find(i);
      const rj = find(j);
      if (ri !== rj && isLinked(board, SQS[i], SQS[j])) PAR[ri] = rj;
    }
  }
  for (let i = 0; i < n; i++) {
    const k = kindOf(board[SQS[i]]);
    const r = find(i);
    if (k === QUEEN || k === BISHOP) HAS_GEN[r] = 1;
    else if (k === BATTERY && bessBuf > 0) HAS_BUF[r] = 1;
  }
  for (let i = 0; i < n; i++) {
    const r = find(i);
    out[SQS[i]] = HAS_GEN[r] || HAS_BUF[r] ? 1 : 0;
    if (genOut) genOut[SQS[i]] = HAS_GEN[r];
  }
}

/** Ikkala tomon uchun quvvat massivi (1 = quvvatli). powerRules o'chiq bo'lsa hammasi quvvatli. */
export function computePower(st: Pick<GameState, "board" | "bess" | "options">): Uint8Array {
  const out = new Uint8Array(64);
  if (!st.options.powerRules) {
    for (let s = 0; s < 64; s++) out[s] = st.board[s] !== 0 ? 1 : 0;
    return out;
  }
  powerFor(st.board, "w", st.bess.w, out);
  powerFor(st.board, "b", st.bess.b, out);
  return out;
}

/** Tomon yurishini tugatgach Akkumulyator buferini yangilaydi: ulangan bo'lsa tiklanadi, aks holda 1 ga kamayadi. */
export function nextBessBuffer(board: number[], color: Color, buf: number): number {
  const bat = color === "w" ? BATTERY : -BATTERY;
  let at = -1;
  for (let s = 0; s < 64; s++)
    if (board[s] === bat) {
      at = s;
      break;
    }
  if (at < 0) return buf;
  const out = new Uint8Array(64);
  const gen = new Uint8Array(64);
  powerFor(board, color, buf, out, gen);
  return gen[at] ? RULES.bessBuffer : Math.max(0, buf - 1);
}

// ---------- Quvvat balansi ----------
export interface Economy {
  production: { w: number; b: number };
  consumption: { w: number; b: number };
  overloaded: { w: boolean; b: boolean };
}

const CONS_BY_KIND = (): number[] => {
  const c = RULES.consumption;
  return [0, c.P, c.N, c.B, c.R, c.Q, c.K, c.L, c.A];
};

export function economy(board: number[]): Economy {
  const cons = CONS_BY_KIND();
  const e: Economy = {
    production: { w: 0, b: 0 },
    consumption: { w: 0, b: 0 },
    overloaded: { w: false, b: false },
  };
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p) continue;
    const c: Color = p > 0 ? "w" : "b";
    const k = kindOf(p);
    if (k === QUEEN) e.production[c] += RULES.production.Q;
    else if (k === BISHOP) e.production[c] += RULES.production.B;
    e.consumption[c] += cons[k];
  }
  e.overloaded.w = e.consumption.w > e.production.w;
  e.overloaded.b = e.consumption.b > e.production.b;
  return e;
}

// ---------- Zaxira (N-1) va tarmoq ko'rinishi ----------
export interface PowerGraph {
  /** tomon figuralari kataklari */
  sqs: number[];
  /** qo'shni ro'yxati (sqs indekslari bo'yicha) */
  adj: number[][];
}

export function buildGraph(board: number[], color: Color): PowerGraph {
  const sqs: number[] = [];
  for (let s = 0; s < 64; s++) if (isColor(board[s], color)) sqs.push(s);
  const adj: number[][] = sqs.map(() => []);
  for (let i = 0; i < sqs.length; i++)
    for (let j = i + 1; j < sqs.length; j++)
      if (isLinked(board, sqs[i], sqs[j])) {
        adj[i].push(j);
        adj[j].push(i);
      }
  return { sqs, adj };
}

/** "Zaif bo'g'inlar" soni: olib tashlansa o'z komponentini bo'ladigan figuralar (kesuvchi uchlar). */
export function weakLinks(g: PowerGraph): number {
  const n = g.sqs.length;
  const disc = new Int16Array(n).fill(-1);
  const low = new Int16Array(n);
  const cut = new Uint8Array(n);
  let t = 0;
  const dfs = (u: number, parent: number): void => {
    disc[u] = low[u] = t++;
    let children = 0;
    for (const v of g.adj[u]) {
      if (v === parent) continue;
      if (disc[v] >= 0) {
        if (disc[v] < low[u]) low[u] = disc[v];
      } else {
        children++;
        dfs(v, u);
        if (low[v] < low[u]) low[u] = low[v];
        if (parent >= 0 && low[v] >= disc[u]) cut[u] = 1;
      }
    }
    if (parent < 0 && children > 1) cut[u] = 1;
  };
  for (let i = 0; i < n; i++) if (disc[i] < 0) dfs(i, -1);
  let c = 0;
  for (let i = 0; i < n; i++) c += cut[i];
  return c;
}

export interface NetEdge {
  a: number;
  b: number;
  /** magistral LEP chizig'i (Rux, masofa > maxDistance) */
  lep: boolean;
}

/** UI uchun: har komponentning minimal yoyilgan daraxti (chiziqlar tiqilib ketmasligi uchun). */
export function networkEdges(board: number[], color: Color): NetEdge[] {
  const g = buildGraph(board, color);
  const all: { i: number; j: number; w: number; lep: boolean }[] = [];
  for (let i = 0; i < g.sqs.length; i++)
    for (const j of g.adj[i]) {
      if (j < i) continue;
      const a = g.sqs[i];
      const b = g.sqs[j];
      const d = cheb(a, b);
      // LEP: faqat Rux orqali, "uzoq" (masofa > maxDistance) ulanish
      const viaRook = kindOf(board[a]) === ROOK || kindOf(board[b]) === ROOK;
      all.push({ i, j, w: d, lep: d > RULES.connection.maxDistance && viaRook });
    }
  all.sort((x, y) => x.w - y.w);
  const par = g.sqs.map((_, i) => i);
  const root = (i: number): number => {
    while (par[i] !== i) {
      par[i] = par[par[i]];
      i = par[i];
    }
    return i;
  };
  const out: NetEdge[] = [];
  const included = new Set<(typeof all)[number]>();
  for (const e of all) {
    const ri = root(e.i);
    const rj = root(e.j);
    if (ri === rj) continue;
    par[ri] = rj;
    out.push({ a: g.sqs[e.i], b: g.sqs[e.j], lep: e.lep });
    included.add(e);
  }
  // Magistral LEP chiziqlari (uzoq Rux ulanishlari) har doim ko'rsatiladi
  for (const e of all) if (e.lep && !included.has(e)) out.push({ a: g.sqs[e.i], b: g.sqs[e.j], lep: true });
  return out;
}

// ---------- Tez "zaif bo'g'inlar" hisobi (AI baholashi uchun, ajratmasiz) ----------
const W_SQ = new Int8Array(32);
const W_ADJ = new Int32Array(32);
const W_DISC = new Int16Array(32);
const W_LOW = new Int16Array(32);
let W_T = 0;
let W_CUT = 0;

function wdfs(u: number, parent: number, n: number): void {
  W_DISC[u] = W_LOW[u] = W_T++;
  let children = 0;
  let isCut = false;
  for (let v = 0; v < n; v++) {
    if (!(W_ADJ[u] & (1 << v)) || v === parent) continue;
    if (W_DISC[v] >= 0) {
      if (W_DISC[v] < W_LOW[u]) W_LOW[u] = W_DISC[v];
    } else {
      children++;
      wdfs(v, u, n);
      if (W_LOW[v] < W_LOW[u]) W_LOW[u] = W_LOW[v];
      if (parent >= 0 && W_LOW[v] >= W_DISC[u]) isCut = true;
    }
  }
  if (parent < 0 && children > 1) isCut = true;
  if (isCut) W_CUT++;
}

/** `weakLinks(buildGraph(...))` bilan bir xil natija, lekin ajratmasiz va tezroq. */
export function weakLinkCount(board: number[], color: Color): number {
  let n = 0;
  for (let s = 0; s < 64; s++) if (isColor(board[s], color)) W_SQ[n++] = s;
  if (n > 31) return 0;
  for (let i = 0; i < n; i++) {
    W_ADJ[i] = 0;
    W_DISC[i] = -1;
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (isLinked(board, W_SQ[i], W_SQ[j])) {
        W_ADJ[i] |= 1 << j;
        W_ADJ[j] |= 1 << i;
      }
  W_T = 0;
  W_CUT = 0;
  for (let i = 0; i < n; i++) if (W_DISC[i] < 0) wdfs(i, -1, n);
  return W_CUT;
}
