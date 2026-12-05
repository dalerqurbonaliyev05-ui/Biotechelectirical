// O'yin darajasidagi testlar: yozuvni qayta tiklash, SAN, izohlar, takrorlanish, serializatsiya.
import { describe, expect, it } from "vitest";
import { fromFen, parseSq } from "../board";
import { explainMove } from "../explain";
import { applyMove, emptyRecord, findLegal, isGameRecord, moveToSan, newGame, replay, resign } from "../game";
import type { GameRecord } from "../types";

const S = parseSq;
const m = (from: string, to: string, promo?: number) => ({ from: S(from), to: S(to), promo: promo as 2 | 3 | 4 | 5 | undefined });

describe("serializatsiya", () => {
  it("holat JSON orqali yo'qotishsiz aylanadi", () => {
    let st = newGame({ extended: true });
    st = applyMove(st, m("e2", "e4"));
    st = applyMove(st, m("e7", "e5"));
    const copy = JSON.parse(JSON.stringify(st));
    expect(copy).toEqual(st);
    // JSON'dan tiklangan holatda o'yin davom etadi
    const next = applyMove(copy, m("g1", "f3"));
    expect(next.board[S("f3")]).toBe(2);
  });
  it("yozuvdan qayta tiklash va noto'g'ri yozuvni rad etish", () => {
    const rec: GameRecord = { ...emptyRecord(), moves: [m("e2", "e4"), m("e7", "e5"), m("f1", "c4")] };
    const r = replay(rec);
    expect(r.states.length).toBe(4);
    expect(r.sans).toEqual(["e4", "e5", "Bc4"]);
    expect(isGameRecord(JSON.parse(JSON.stringify(rec)))).toBe(true);
    expect(isGameRecord({ v: 2 })).toBe(false);
    // buzilgan yurish: shu joygacha tiklanadi
    const bad: GameRecord = { ...emptyRecord(), moves: [m("e2", "e4"), m("e2", "e4")] };
    expect(replay(bad).states.length).toBe(2);
  });
  it("taslim bo'lish natijani yozadi", () => {
    const st = resign(newGame(), "w");
    expect(st.result).toEqual({ winner: "b", reason: "resign" });
  });
});

describe("klassik qoidalar", () => {
  it("3 marta takrorlanish — durang", () => {
    let st = newGame({ powerRules: false });
    const cycle = [m("g1", "f3"), m("g8", "f6"), m("f3", "g1"), m("f6", "g8")];
    for (let i = 0; i < 2; i++) for (const mv of cycle) st = applyMove(st, mv);
    expect(st.result).toMatchObject({ winner: null, reason: "repetition" });
  });
  it("piyoda ko'tarilish (Muhandis): tanlangan figura qo'yiladi", () => {
    const st = fromFen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", { powerRules: false, extended: false });
    const to = applyMove(st, m("a7", "a8", 2));
    expect(to.board[S("a8")]).toBe(2);
    // promo ko'rsatilmasa Farzin
    expect(applyMove(st, { from: S("a7"), to: S("a8") }).board[S("a8")]).toBe(5);
    expect(findLegal(st, m("a7", "a8", 6 as 5))).toBeNull();
  });
  it("rokirovka va en passant SAN yozuvi", () => {
    const st = fromFen("r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1", { powerRules: false, extended: false });
    const castle = findLegal(st, m("e1", "g1"))!;
    expect(moveToSan(st, castle)).toBe("O-O");
    const ep = findLegal(st, m("e5", "d6"))!;
    expect(moveToSan(st, ep)).toBe("exd6");
  });
});

describe("izohlar", () => {
  it("har yurish uchun 1-2 jumla, o'zbekcha", () => {
    let st = newGame({ extended: true });
    for (const [f, t] of [["e2", "e4"], ["e7", "e5"], ["g1", "f3"], ["b8", "c6"], ["f1", "c4"]]) {
      const legal = findLegal(st, m(f, t))!;
      const next = applyMove(st, legal);
      const notes = explainMove(st, legal, next);
      expect(notes.length).toBeGreaterThanOrEqual(1);
      expect(notes.length).toBeLessThanOrEqual(2);
      expect(notes.every((n) => n.length > 10)).toBe(true);
      st = next;
    }
  });
  it("transformator izohi kuchlanish pog'onasini aytadi", () => {
    const st = newGame();
    const legal = findLegal(st, m("g1", "f3"))!;
    const notes = explainMove(st, legal, applyMove(st, legal));
    expect(notes[0]).toContain("110 kV");
  });
  it("uzilish izohi: LEP uzildi va orolga aylanish", () => {
    const st = fromFen("3bk3/8/8/8/8/8/8/Q3R2K w - - 0 1", { powerRules: true, extended: false });
    // Farzin a1 -> Rux e1 oralig'ida, Rux Shoh h1 bilan masofa 3: Rux Farzinni ... to'siq qo'yamiz
    const legal = findLegal(st, m("a1", "a2"))!;
    const after = applyMove(st, legal);
    const notes = explainMove(st, legal, after);
    expect(notes.join(" ")).toMatch(/uzildi|orol|Dispetcher/);
  });
  it("blackout izohi natijada birinchi o'rinda", () => {
    let st = newGame();
    for (const [f, t] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"]]) st = applyMove(st, m(f, t));
    const legal = findLegal(st, m("d8", "h4"))!;
    const after = applyMove(st, legal);
    expect(after.result?.reason).toBe("mate");
    expect(explainMove(st, legal, after)[0]).toContain("BLACKOUT");
    expect(moveToSan(st, legal, after)).toBe("Qh4#");
  });
});
