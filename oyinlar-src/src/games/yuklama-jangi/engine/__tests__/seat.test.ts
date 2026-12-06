import { describe, expect, it } from "vitest";
import { playMatch } from "../../sim/match";

describe("o'rindiq (seat) simmetriyasi", () => {
  it("bir xil strategiyalar o'ynasa g'alaba ulushi ~50/50 (2 va 3 firma)", () => {
    for (const n of [2, 3]) {
      let first = 0;
      const N = 160;
      for (let i = 0; i < N; i++) {
        const m = playMatch(`seat-${n}-${i}`, Array.from({ length: n }, () => "baseload" as const));
        if (m.winner === 0) first++;
      }
      const share = first / N;
      const fair = 1 / n;
      expect(Math.abs(share - fair)).toBeLessThan(0.1);
    }
  });
});
