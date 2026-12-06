import { describe, expect, it } from "vitest";
import { analyzeRound, hh, money } from "../explain";
import { playMatch } from "../../sim/match";

describe("explain", () => {
  it("format yordamchilari", () => {
    expect(hh(7)).toBe("07:00");
    expect(money(-1234)).toContain("−");
  });
  it("har bir raund uchun tahlil tuziladi va izohlar tartiblangan", () => {
    const m = playMatch("explain-1", ["medium", "easy"], { rounds: 3 });
    for (let f = 0; f < 2; f++) {
      const a = analyzeRound(m.state, f);
      expect(a.advice.length).toBeGreaterThan(0);
      expect(a.unitTable.length).toBeGreaterThan(0);
      for (let i = 1; i < a.notes.length; i++) expect(a.notes[i].hour).toBeGreaterThanOrEqual(a.notes[i - 1].hour);
      for (const n of a.notes) expect(n.text).toMatch(/\d\d:00/);
    }
  });
  it("yetishmovchilik soatida izoh 'yetishmadi' deydi", () => {
    const m = playMatch("explain-2", ["easy", "easy"], { rounds: 2 });
    const a = analyzeRound(m.state, 0);
    expect(a.notes.some((n) => n.level === "bad" && /yetishmadi/.test(n.text))).toBe(true);
  });
});
