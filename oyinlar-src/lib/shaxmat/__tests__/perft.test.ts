// Klassik shaxmat to'g'riligi: perft (powerRules: false).
import { describe, expect, it } from "vitest";
import { fromFen, startingState } from "../board";
import { applyMoveCore, legalMoves } from "../moves";
import type { GameState } from "../types";

const CLASSIC = { powerRules: false, extended: false };

function perft(st: GameState, depth: number): number {
  const moves = legalMoves(st);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(applyMoveCore(st, m), depth - 1);
  return n;
}

describe("perft (powerRules: false — sof klassik shaxmat)", () => {
  const start = startingState(CLASSIC);
  it.each([
    [1, 20],
    [2, 400],
    [3, 8902],
    [4, 197281],
  ])("boshlang'ich holat, chuqurlik %i = %i", (d, n) => {
    expect(perft(start, d)).toBe(n);
  });

  it("Kiwipete (rokirovka, en passant, shoh/mat) chuqurlik 1..3", () => {
    const st = fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", CLASSIC);
    expect(perft(st, 1)).toBe(48);
    expect(perft(st, 2)).toBe(2039);
    expect(perft(st, 3)).toBe(97862);
  });

  it("3-pozitsiya (en passant va oxirgi qatorlar) chuqurlik 1..4", () => {
    const st = fromFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", CLASSIC);
    expect([1, 2, 3, 4].map((d) => perft(st, d))).toEqual([14, 191, 2812, 43238]);
  });

  it("4-pozitsiya (piyoda ko'tarilishi) chuqurlik 1..3", () => {
    const st = fromFen("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", CLASSIC);
    expect([1, 2, 3].map((d) => perft(st, d))).toEqual([6, 264, 9467]);
  });
});
