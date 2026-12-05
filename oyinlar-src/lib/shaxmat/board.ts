// Taxta: koordinatalar, jadvallar, FEN, boshlang'ich holat, pozitsiya kaliti.
import { RULES } from "./rules.config";
import {
  BATTERY,
  DEFAULT_OPTIONS,
  KIND_LETTER,
  KING,
  RELAY,
  type Color,
  type GameState,
  type Options,
} from "./types";

export const FILE = new Int8Array(64);
export const RANK = new Int8Array(64);
for (let s = 0; s < 64; s++) {
  FILE[s] = s & 7;
  RANK[s] = s >> 3;
}

export const sq = (file: number, rank: number): number => rank * 8 + file;
export const inside = (file: number, rank: number): boolean => file >= 0 && file < 8 && rank >= 0 && rank < 8;

export function sqName(s: number): string {
  return "abcdefgh"[FILE[s]] + String(RANK[s] + 1);
}

export function parseSq(name: string): number {
  const f = name.charCodeAt(0) - 97;
  const r = name.charCodeAt(1) - 49;
  if (!inside(f, r) || name.length !== 2) throw new Error(`Noto'g'ri katak: ${name}`);
  return sq(f, r);
}

export const colorOf = (p: number): Color => (p > 0 ? "w" : "b");
export const kindOf = (p: number): number => (p < 0 ? -p : p);
export const signOf = (c: Color): 1 | -1 => (c === "w" ? 1 : -1);
export const isColor = (p: number, c: Color): boolean => (c === "w" ? p > 0 : p < 0);

/** Chebyshev masofasi */
export function cheb(a: number, b: number): number {
  const df = FILE[a] - FILE[b];
  const dr = RANK[a] - RANK[b];
  return Math.max(df < 0 ? -df : df, dr < 0 ? -dr : dr);
}

// ---------- Oldindan hisoblangan jadvallar ----------
const KNIGHT_D = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const KING_D = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];
/** 0..3 — to'g'ri (rux) yo'nalishlari, 4..7 — diagonal (fil) yo'nalishlari */
export const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export const KNIGHT_TO: number[][] = [];
export const KING_TO: number[][] = [];
/** RAYS[s][d] — s katakdan d yo'nalishidagi kataklar ketma-ketligi */
export const RAYS: number[][][] = [];
/** PAWN_FROM[c][s] — c rangli piyoda s katakka hujum qila oladigan kataklar */
export const PAWN_FROM: Record<Color, number[][]> = { w: [], b: [] };
for (let s = 0; s < 64; s++) {
  const f = FILE[s];
  const r = RANK[s];
  KNIGHT_TO.push(KNIGHT_D.filter(([a, b]) => inside(f + a, r + b)).map(([a, b]) => sq(f + a, r + b)));
  KING_TO.push(KING_D.filter(([a, b]) => inside(f + a, r + b)).map(([a, b]) => sq(f + a, r + b)));
  RAYS.push(
    DIRS.map(([a, b]) => {
      const line: number[] = [];
      for (let k = 1; ; k++) {
        if (!inside(f + a * k, r + b * k)) break;
        line.push(sq(f + a * k, r + b * k));
      }
      return line;
    }),
  );
  // Oq piyoda s katakka hujum qilishi uchun s dan bir qator PASTDA (r-1), yonma-yon ustunda turishi kerak.
  PAWN_FROM.w.push([-1, 1].filter((a) => inside(f + a, r - 1)).map((a) => sq(f + a, r - 1)));
  PAWN_FROM.b.push([-1, 1].filter((a) => inside(f + a, r + 1)).map((a) => sq(f + a, r + 1)));
}

// ---------- FEN ----------
const LETTER_TO_KIND: Record<string, number> = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6, L: 7, A: 8 };

export function emptyState(options: Options = DEFAULT_OPTIONS): GameState {
  return {
    options: { ...options },
    board: new Array<number>(64).fill(0),
    turn: "w",
    castling: "",
    ep: -1,
    halfmove: 0,
    fullmove: 1,
    moves: { w: 0, b: 0 },
    blackout: { w: null, b: null },
    bess: { w: RULES.bessBuffer, b: RULES.bessBuffer },
    history: [],
    result: null,
  };
}

/** FEN (L = Rele, A = Akkumulyator qo'shimcha harflari bilan) dan holat yaratadi. */
export function fromFen(fen: string, options: Options = DEFAULT_OPTIONS): GameState {
  const parts = fen.trim().split(/\s+/);
  const st = emptyState(options);
  const rows = parts[0].split("/");
  if (rows.length !== 8) throw new Error("FEN: 8 ta qator kerak");
  for (let i = 0; i < 8; i++) {
    const rank = 7 - i;
    let file = 0;
    for (const ch of rows[i]) {
      if (/\d/.test(ch)) {
        file += Number(ch);
        continue;
      }
      const kind = LETTER_TO_KIND[ch.toUpperCase()];
      if (!kind || file > 7) throw new Error(`FEN: noto'g'ri belgi ${ch}`);
      st.board[sq(file, rank)] = ch === ch.toUpperCase() ? kind : -kind;
      file++;
    }
    if (file !== 8) throw new Error("FEN: qator uzunligi 8 emas");
  }
  st.turn = (parts[1] ?? "w") === "b" ? "b" : "w";
  st.castling = !parts[2] || parts[2] === "-" ? "" : parts[2];
  st.ep = !parts[3] || parts[3] === "-" ? -1 : parseSq(parts[3]);
  st.halfmove = Number(parts[4] ?? 0) || 0;
  st.fullmove = Number(parts[5] ?? 1) || 1;
  st.history = [positionKey(st)];
  return st;
}

export function toFen(st: GameState): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = "";
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const p = st.board[sq(file, rank)];
      if (!p) {
        empty++;
        continue;
      }
      if (empty) row += empty;
      empty = 0;
      const l = KIND_LETTER[kindOf(p)];
      row += p > 0 ? l : l.toLowerCase();
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join("/")} ${st.turn} ${st.castling || "-"} ${st.ep < 0 ? "-" : sqName(st.ep)} ${st.halfmove} ${st.fullmove}`;
}

const START_ROW = [4, 2, 3, 5, 6, 3, 2, 4];

export function startingState(options: Options = DEFAULT_OPTIONS): GameState {
  const st = emptyState(options);
  for (let f = 0; f < 8; f++) {
    st.board[sq(f, 0)] = START_ROW[f];
    st.board[sq(f, 1)] = 1;
    st.board[sq(f, 6)] = -1;
    st.board[sq(f, 7)] = -START_ROW[f];
  }
  if (options.extended) {
    // b2, g2 (va b7, g7) piyodalar o'rniga: Rele va Akkumulyator
    st.board[sq(1, 1)] = RELAY;
    st.board[sq(6, 1)] = BATTERY;
    st.board[sq(1, 6)] = -RELAY;
    st.board[sq(6, 6)] = -BATTERY;
  }
  st.castling = "KQkq";
  st.history = [positionKey(st)];
  return st;
}

export function findKing(board: number[], c: Color): number {
  const k = c === "w" ? KING : -KING;
  for (let s = 0; s < 64; s++) if (board[s] === k) return s;
  return -1;
}

/** Takrorlanish uchun kalit: taxta, navbat, huquqlar, (mumkin bo'lsa) en passant va energiya holati. */
export function positionKey(st: GameState): string {
  let ep = "-";
  if (st.ep >= 0) {
    // en passant faqat haqiqatan olish mumkin bo'lganda hisobga olinadi (FIDE)
    const pawn = st.turn === "w" ? 1 : -1;
    const r = RANK[st.ep] + (st.turn === "w" ? -1 : 1);
    const f = FILE[st.ep];
    const can = [f - 1, f + 1].some((ff) => inside(ff, r) && st.board[sq(ff, r)] === pawn);
    if (can) ep = String(st.ep);
  }
  let key = st.board.join(",") + "|" + st.turn + st.castling + ep;
  if (st.options.powerRules) {
    key += `|${st.blackout.w ?? "-"}${st.blackout.b ?? "-"}|${st.bess.w}${st.bess.b}`;
  }
  return key;
}
