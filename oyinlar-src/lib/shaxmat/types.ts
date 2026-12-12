// Dvigatel turlari. React/Next.js ga hech narsa bog'liq emas.

export type Color = "w" | "b";
export const other = (c: Color): Color => (c === "w" ? "b" : "w");

/** Tomonlar: oq = Janub tarmog'i (pastda, birinchi yuradi), qora = Shimol tarmog'i. */
export const SIDE_NAME: Record<Color, string> = { w: "Janub tarmog'i", b: "Shimol tarmog'i" };

// Figura turlari (taxtada: oq = +tur, qora = -tur, bo'sh = 0)
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export const RELAY = 7; // Rele himoyasi (kengaytirilgan rejim)
export const BATTERY = 8; // Akkumulyator / BESS (kengaytirilgan rejim)

export type PieceKind = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type PromoKind = 2 | 3 | 4 | 5; // Ot, Fil, Rux, Farzin

export const KIND_LETTER = ["", "P", "N", "B", "R", "Q", "K", "L", "A"] as const;

export interface Options {
  /** false bo'lsa — sof klassik shaxmat (ulanish, blackout, balans, iste'molchi kataklar yo'q) */
  powerRules: boolean;
  /** Rele himoyasi va Akkumulyator (b2,g2 / b7,g7 piyodalar o'rniga) */
  extended: boolean;
}

export const DEFAULT_OPTIONS: Options = { powerRules: true, extended: false };

export type EndReason =
  | "mate" // klassik mat = Blackout
  | "blackout-timer" // Dispetcher taymer ichida qayta ulanmadi
  | "blackout-generator" // tomonda generator (va bufer) qolmadi
  | "blackout-stuck" // Dispetcher quvvatsiz va yurish yo'q
  | "move-limit" // 40 yurish — hisob bo'yicha
  | "stalemate"
  | "repetition"
  | "fifty-move"
  | "insufficient"
  | "mutual-blackout"
  | "resign"
  | "timeout" // onlayn: vaqt tugadi
  | "agreement"; // onlayn: durang taklifi qabul qilindi

export interface GameResult {
  /** null = durang */
  winner: Color | null;
  reason: EndReason;
  /** 40 yurish yakunida hisob */
  score?: { supply: { w: number; b: number }; production: { w: number; b: number } };
}

export interface GameState {
  options: Options;
  /** 64 ta katak, a1 = 0, h1 = 7, a8 = 56. Oq: +tur, qora: -tur. */
  board: number[];
  turn: Color;
  /** "KQkq" ning qismi */
  castling: string;
  /** en passant nishon katagi yoki -1 */
  ep: number;
  halfmove: number;
  fullmove: number;
  /** Har tomon qilgan yurishlar (40 yurish qoidasi uchun) */
  moves: { w: number; b: number };
  /** Blackout taymeri: Dispetcher quvvatsiz bo'lsa — egasining qolgan o'z yurishlari, aks holda null */
  blackout: { w: number | null; b: number | null };
  /** Akkumulyator buferi (qolgan o'z yurishlari) */
  bess: { w: number; b: number };
  /** Takrorlanishni sanash uchun pozitsiya kalitlari */
  history: string[];
  result: GameResult | null;
}

export interface Move {
  from: number;
  to: number;
  promo?: PromoKind;
  kind?: "ep" | "castle-k" | "castle-q" | "double";
  /** Olingan figura (taxta kodi bilan) */
  capture?: number;
}

/** Saqlanadigan yozuv: o'yinni to'liq qayta tiklash uchun yetarli (JSON). */
export interface GameRecord {
  v: 1;
  options: Options;
  moves: { from: number; to: number; promo?: PromoKind }[];
  resigned?: Color;
  /** Yurishlardan tashqari yakun (onlayn: vaqt tugashi, kelishilgan durang) */
  final?: GameResult;
}
