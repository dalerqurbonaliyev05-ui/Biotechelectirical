// Hujum aniqlash: faqat QUVVATLI figuralar hujum qila oladi.
import { KING_TO, KNIGHT_TO, PAWN_FROM, RAYS, signOf } from "./board";
import { BATTERY, BISHOP, KING, KNIGHT, PAWN, QUEEN, RELAY, ROOK, type Color } from "./types";

/**
 * `target` katakka `by` rangining QUVVATLI figuralari hujum qilyaptimi?
 * `pw` — quvvat massivi (null bo'lsa hamma figura quvvatli deb olinadi).
 */
export function isAttacked(board: number[], target: number, by: Color, pw: Uint8Array | null): boolean {
  const sg = signOf(by);
  for (const s of PAWN_FROM[by][target]) if (board[s] === sg * PAWN && (!pw || pw[s])) return true;
  for (const s of KNIGHT_TO[target]) if (board[s] === sg * KNIGHT && (!pw || pw[s])) return true;
  for (const s of KING_TO[target]) {
    const p = board[s] * sg;
    if ((p === KING || p === RELAY || p === BATTERY) && (!pw || pw[s])) return true;
  }
  for (let d = 0; d < 8; d++) {
    const ray = RAYS[target][d];
    for (let i = 0; i < ray.length; i++) {
      const p = board[ray[i]];
      if (p === 0) continue;
      const k = p * sg;
      if ((d < 4 ? k === ROOK : k === BISHOP) || k === QUEEN) {
        if (!pw || pw[ray[i]]) return true;
      }
      break;
    }
  }
  return false;
}

