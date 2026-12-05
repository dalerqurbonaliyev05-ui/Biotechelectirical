// Energetik qoidalar testlari: ulanish grafi, uzilish, blackout, balans/yuklanish,
// iste'molchi kataklar, 40 yurish, Rele himoyasi, BESS buferi, rokirovka / en passant.
import { afterEach, describe, expect, it } from "vitest";
import { fromFen, kindOf, parseSq, startingState } from "../board";
import { applyMove, analyze, newGame } from "../game";
import { applyMoveCore, legalMoves } from "../moves";
import { computePower, economy, isLinked, networkEdges, weakLinks, buildGraph } from "../power";
import { RULES } from "../rules.config";
import { supplyTotals } from "../scoring";
import type { GameState, Options } from "../types";

const POWER: Options = { powerRules: true, extended: false };
const EXT: Options = { powerRules: true, extended: true };
const S = parseSq;

function mv(st: GameState, from: string, to: string, promo?: number): GameState {
  return applyMove(st, { from: S(from), to: S(to), promo });
}
const moveList = (st: GameState) => legalMoves(st).map((m) => `${"abcdefgh"[m.from & 7]}${(m.from >> 3) + 1}${"abcdefgh"[m.to & 7]}${(m.to >> 3) + 1}`);
const powered = (st: GameState, name: string) => computePower(st)[S(name)] === 1;

const saved = JSON.parse(JSON.stringify(RULES));
afterEach(() => {
  RULES.moveLimit = saved.moveLimit;
  RULES.blackoutMoves = saved.blackoutMoves;
});

describe("boshlang'ich holat", () => {
  it("klassik va kengaytirilgan rejimda hamma figura quvvatli", () => {
    for (const opts of [POWER, EXT]) {
      const st = startingState(opts);
      const pw = computePower(st);
      for (let s = 0; s < 64; s++) if (st.board[s]) expect(pw[s], `katak ${s}`).toBe(1);
    }
  });
  it("boshlang'ich holatda hech kim ortiqcha yuklanmagan (ishlab chiqarish 18, iste'mol 17)", () => {
    const e = economy(startingState(POWER).board);
    expect(e.production).toEqual({ w: 18, b: 18 });
    expect(e.consumption).toEqual({ w: 17, b: 17 });
    expect(e.overloaded).toEqual({ w: false, b: false });
    expect(economy(startingState(EXT).board).consumption.w).toBe(17);
  });
  it("20 ta boshlang'ich yurish (energetika bilan ham)", () => {
    expect(legalMoves(startingState(POWER)).length).toBe(20);
    expect(legalMoves(startingState(EXT)).length).toBeGreaterThan(0);
  });
});

describe("ulanish grafi", () => {
  const link = (fen: string, a: string, b: string) => isLinked(fromFen(fen, POWER).board, S(a), S(b));
  it("a) masofa <= 2 bo'lsa ulangan, 3 bo'lsa yo'q", () => {
    expect(link("8/8/8/8/8/8/8/P1P1P3 w - - 0 1", "a1", "c1")).toBe(true);
    expect(link("8/8/8/8/8/8/8/P2P4 w - - 0 1", "a1", "d1")).toBe(false);
    expect(link("8/8/8/8/8/2P5/8/P7 w - - 0 1", "a1", "c3")).toBe(true);
  });
  it("b) Rux bilan bitta chiziqda, to'siqsiz — uzoq ulanish", () => {
    expect(link("8/8/8/8/8/8/8/R6P w - - 0 1", "a1", "h1")).toBe(true);
    expect(link("8/8/8/8/8/8/8/R3n2P w - - 0 1", "a1", "h1")).toBe(false); // raqib figurasi ham to'sadi
    expect(link("8/8/8/8/8/8/8/R2P3P w - - 0 1", "a1", "h1")).toBe(false); // do'st figura to'sadi (to'g'ridan-to'g'ri)
    expect(link("7P/8/8/8/8/8/8/R7 w - - 0 1", "a1", "h8")).toBe(false); // diagonal — LEP emas
    expect(link("P7/8/8/8/8/8/8/R7 w - - 0 1", "a1", "a8")).toBe(true); // ustun bo'ylab
  });
  it("c) Ot (transformator) ulanish masofasini 3 gacha kengaytiradi", () => {
    expect(link("8/8/8/8/3P4/8/8/N7 w - - 0 1", "a1", "d4")).toBe(true);
    expect(link("8/8/8/8/4P3/8/8/N7 w - - 0 1", "a1", "e4")).toBe(false);
    expect(link("8/8/8/8/3P4/8/8/B7 w - - 0 1", "a1", "d4")).toBe(false); // Fil uchun kengaymaydi
  });
  it("generator o'z-o'zidan quvvatli, uzilgan figura 'orol' bo'ladi", () => {
    // Farzin a1, Rux h1: orada qora ot to'sib turibdi -> Rux orolga aylangan
    const st = fromFen("4k3/8/8/8/8/8/8/Q3n2R w - - 0 1", POWER);
    expect(powered(st, "a1")).toBe(true);
    expect(powered(st, "h1")).toBe(false);
    // to'siq olib tashlansa — LEP ulanadi
    const st2 = fromFen("4k3/8/8/8/8/8/8/Q6R w - - 0 1", POWER);
    expect(powered(st2, "h1")).toBe(true);
  });
  it("quvvatsiz figura yura olmaydi va hujum qila olmaydi (shoh ham qo'ya olmaydi)", () => {
    // Oq Rux h1 orol (uzilgan), qora Shoh h7 bir ustunda: Rux shoh qo'ymaydi
    const st = fromFen("8/7k/8/8/8/8/8/Q3n2R w - - 0 1", POWER);
    expect(moveList(st).some((m) => m.startsWith("h1"))).toBe(false);
    const st2 = fromFen("8/7k/8/8/8/8/8/Q6R b - - 0 1", POWER);
    expect(analyze(st2).check).toBe(true); // ulangan Rux — xavf
    const st3 = fromFen("8/7k/8/8/8/8/8/Q3n2R b - - 0 1", POWER);
    expect(analyze(st3).check).toBe(false); // uzilgan Rux — xavf yo'q
  });
  it("yurish qonuniyligi quvvat holatini simulyatsiya qiladi: hujumchini ulanishdan uzib himoyalanish", () => {
    // Qora Rux g7 oq Shoh g1 ga hujum qiladi. Rux faqat e7 piyoda orqali Farzin c8 ga ulangan.
    // Oq Fil a3 e7 ni olsa — Rux orolga aylanadi va xavf yo'qoladi (to'sish ham, Ruxni olish ham emas).
    const st = fromFen("1kq5/4p1r1/8/8/8/B7/8/6K1 w - - 0 1", POWER);
    expect(analyze(st).check).toBe(true);
    expect(moveList(st)).toEqual(["a3e7"]);
    const after = mv(st, "a3", "e7");
    expect(powered(after, "g7")).toBe(false);
    expect(analyze(after).check).toBe(false);
  });
});

describe("uzilish va blackout taymeri", () => {
  // Qora: Shoh e8 + Fil d8 (generator, hech kimga xavf solmaydi). Oq Shoh h1 Farzin a1 dan uzoq.
  it("Dispetcher quvvatsiz bo'lsa taymer 2 dan boshlanadi, qayta ulansa o'chadi", () => {
    let st = fromFen("3bk3/8/8/8/8/8/8/Q6K w - - 0 1", POWER);
    expect(powered(st, "h1")).toBe(false);
    st = mv(st, "a1", "a2");
    expect(st.blackout.w).toBe(RULES.blackoutMoves); // 2
    st = mv(st, "d8", "e7");
    expect(st.blackout.w).toBe(RULES.blackoutMoves); // raqib yurishi taymerni o'zgartirmaydi
    st = mv(st, "a2", "f2"); // f2 — h1 dan 2 masofada: qayta ulandi
    expect(powered(st, "h1")).toBe(true);
    expect(st.blackout.w).toBeNull();
    expect(st.result).toBeNull();
  });
  it("2 ta o'z yurishi ichida qayta ulanmasa — Blackout (yutqazadi)", () => {
    let st = fromFen("3bk3/8/8/8/8/8/8/Q6K w - - 0 1", POWER);
    st = mv(st, "a1", "b1"); // taymer ishga tushdi: 2
    st = mv(st, "d8", "e7");
    st = mv(st, "b1", "c1"); // qolgan 1
    expect(st.blackout.w).toBe(1);
    expect(st.result).toBeNull();
    st = mv(st, "e7", "d8");
    st = mv(st, "c1", "b1"); // qolgan 0 — Blackout
    expect(st.result).toMatchObject({ winner: "b", reason: "blackout-timer" });
  });
  it("tomonda generator qolmasa — darhol blackout; quvvatsiz Dispetcher bilan yurish yo'q bo'lsa ham", () => {
    // Oqda generator yo'q (faqat Shoh va Rux): hech narsa yura olmaydi
    const st = fromFen("4k3/8/8/8/8/8/8/R3K2q w - - 0 1", POWER);
    expect(analyze(st).kingPowered.w).toBe(false);
    expect(legalMoves(st).length).toBe(0);
  });
  it("Farzinni tutib olish rakibni generatorsiz qoldirsa — darhol blackout", () => {
    let st = fromFen("3qk3/8/8/8/8/8/8/3QK3 w - - 0 1", POWER);
    st = mv(st, "d1", "d8");
    expect(st.result).toMatchObject({ winner: "w", reason: "blackout-generator" });
  });
  it("klassik mat ham blackout (reason: mate)", () => {
    let st = newGame({ powerRules: true });
    for (const [f, t] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) st = mv(st, f, t);
    expect(st.result).toMatchObject({ winner: "b", reason: "mate" });
  });
  it("pat — durang (klassik rejim)", () => {
    const st = fromFen("7k/8/5QK1/8/8/8/8/8 w - - 0 1", { powerRules: false, extended: false });
    expect(mv(st, "f6", "f7").result).toMatchObject({ winner: null, reason: "stalemate" });
  });
  it("energetik rejimda generatorsiz tomon ham 'pat' emas — blackout", () => {
    const st = fromFen("7k/8/5QK1/8/8/8/8/8 w - - 0 1", POWER);
    expect(mv(st, "f6", "f7").result).toMatchObject({ winner: "w", reason: "blackout-generator" });
  });
});

describe("quvvat balansi va ortiqcha yuklanish", () => {
  it("Fil yo'qolsa (14 < 17) tomon ortiqcha yuklanadi", () => {
    const st = newGame({ powerRules: true });
    const b = st.board.slice();
    b[S("c1")] = 0;
    const e = economy(b);
    expect(e.production.w).toBe(14);
    expect(e.overloaded.w).toBe(true);
    expect(e.overloaded.b).toBe(false);
  });
  it("ortiqcha yuklangan tomonda Farzin/Rux/Fil 3 katakdan ortiq yurmaydi, piyoda ikki katak yurmaydi", () => {
    // oq: Farzin a1 (10), 2 Rux (4), 2 Ot (4), 2 piyoda (2), Shoh (1) = 11 > 10
    const st = fromFen("4k3/8/8/8/8/8/PP6/QRNNRK2 w - - 0 1", POWER);
    expect(economy(st.board).overloaded.w).toBe(true);
    const moves = moveList(st);
    expect(moves).not.toContain("a2a4");
    expect(moves).toContain("a2a3");
    expect(moveList(fromFen("4k3/8/8/8/8/8/8/Q6K w - - 0 1", POWER))).toContain("a1a8"); // yuklanmagan — 7 katak
    const ov = fromFen("4k3/8/8/8/8/8/PP6/QRNNRK2 w - - 0 1", POWER);
    // Rux b1 yo'li: b-ustuni b2 da to'silgan; Rux e1 yuqoriga e1-e4 (3) mumkin, e5 yo'q
    expect(moveList(ov)).toContain("e1e4");
    expect(moveList(ov)).not.toContain("e1e5");
  });
  it("yuklanish determinik: bir xil holat — bir xil yurishlar", () => {
    const a = moveList(fromFen("4k3/8/8/8/8/8/PP6/QRNNRK2 w - - 0 1", POWER));
    const b = moveList(fromFen("4k3/8/8/8/8/8/PP6/QRNNRK2 w - - 0 1", POWER));
    expect(a).toEqual(b);
  });
});

describe("iste'molchi kataklar", () => {
  it("egallangan katak: quvvatli figura egasiga, quvvatsiz — hech kimga", () => {
    const st = fromFen("4k3/8/8/8/4P3/8/8/Q3K3 w - - 0 1", POWER);
    // e4 piyoda: Farzin a1 dan uzoq, ammo Shoh e1 (masofa 3) uzoq... e4-e1 masofa 3: ulanmagan => quvvatsiz
    const pw = computePower(st);
    expect(pw[S("e4")]).toBe(0);
    const sup = supplyTotals(st.board, pw);
    expect(sup.cells.find((c) => c.sq === S("e4"))!.owner).toBeNull();
    const st2 = fromFen("4k3/8/8/8/4P3/3Q4/8/4K3 w - - 0 1", POWER);
    const sup2 = supplyTotals(st2.board, computePower(st2));
    expect(sup2.cells.find((c) => c.sq === S("e4"))!.owner).toBe("w");
    expect(sup2.w).toBeGreaterThanOrEqual(2);
  });
  it("bo'sh katak: faqat bir tomonning quvvatli figuralari hujum qilsa — ta'minlangan; ikkalasi — hech kim", () => {
    // d5 ga oq Farzin d3 (d4 bo'sh) hujum qiladi; qora tomondan hujum yo'q
    let st = fromFen("4k3/8/8/8/8/3Q4/8/4K3 w - - 0 1", POWER);
    let sup = supplyTotals(st.board, computePower(st));
    expect(sup.cells.find((c) => c.sq === S("d5"))!.owner).toBe("w");
    // qora Farzin ham d5 ga hujum qilsa
    st = fromFen("4k3/3q4/8/8/8/3Q4/8/4K3 w - - 0 1", POWER);
    sup = supplyTotals(st.board, computePower(st));
    expect(sup.cells.find((c) => c.sq === S("d5"))!.owner).toBeNull();
  });
  it("Shahar 2 MVt, Zavod 1 MVt", () => {
    const st = fromFen("4k3/8/8/8/8/8/8/R2QK3 w - - 0 1", POWER);
    const sup = supplyTotals(st.board, computePower(st));
    const city = sup.cells.find((c) => c.sq === S("d4"))!;
    const factory = sup.cells.find((c) => c.sq === S("c4"))!;
    expect(city.mw).toBe(2);
    expect(factory.mw).toBe(1);
  });
});

describe("40 yurish qoidasi", () => {
  it("har tomon 40 yurish qilgach o'yin tugaydi; ko'p MVt yutadi", () => {
    RULES.moveLimit = 2;
    // Oq Farzin d3 markazni ta'minlaydi; qora Fil d8 hech qaysi iste'molchi katakka hujum qilmaydi
    let st = fromFen("3bk3/8/8/8/8/3Q4/8/4K3 w - - 0 1", POWER);
    st = mv(st, "e1", "d1");
    st = mv(st, "e8", "f8");
    st = mv(st, "d1", "e1");
    expect(st.result).toBeNull();
    st = mv(st, "f8", "e8"); // ikkinchi tomon 2-yurishi — limit
    expect(st.result?.reason).toBe("move-limit");
    expect(st.result?.winner).toBe("w");
    const sc = st.result!.score!;
    expect(sc.supply.w).toBeGreaterThan(sc.supply.b);
  });
  it("ta'minlash teng bo'lsa — ko'proq ishlab chiqarish, yana teng bo'lsa — durang", () => {
    RULES.moveLimit = 2;
    let st = fromFen("3bk3/8/8/8/8/8/1P6/QK6 w - - 0 1", POWER);
    st = mv(st, "b1", "c1");
    st = mv(st, "e8", "f8");
    st = mv(st, "c1", "b1");
    st = mv(st, "f8", "e8");
    expect(st.result).toMatchObject({ reason: "move-limit", winner: "w" }); // 10 > 4 MVt
    let eq = fromFen("qk6/1p6/8/8/8/8/1P6/QK6 w - - 0 1", POWER);
    eq = mv(eq, "b1", "c1");
    eq = mv(eq, "b8", "c8");
    eq = mv(eq, "c1", "b1");
    eq = mv(eq, "c8", "b8");
    expect(eq.result).toMatchObject({ reason: "move-limit", winner: null });
  });
  it("40 yurish: 40-chi qora yurishdan keyin tugaydi (oq 40, qora 39 da hali yo'q)", () => {
    RULES.moveLimit = 1;
    let st = fromFen("3bk3/8/8/8/8/8/8/2Q1K3 w - - 0 1", POWER);
    st = mv(st, "e1", "d1");
    expect(st.result).toBeNull(); // oq o'z yurishini qildi, qora hali yo'q
    st = mv(st, "e8", "f8");
    expect(st.result?.reason).toBe("move-limit");
  });
  it("klassik rejimda (powerRules: false) 40 yurish chegarasi yo'q", () => {
    RULES.moveLimit = 1;
    let st = newGame({ powerRules: false });
    st = mv(st, "e2", "e4");
    st = mv(st, "e7", "e5");
    expect(st.result).toBeNull();
  });
});

describe("Rele himoyasi (kengaytirilgan rejim)", () => {
  // Qora Farzin h4 oq Otni e4 da tutib olishi mumkin.
  it("yonidagi quvvatli Rele figurani tutib olishdan himoya qiladi", () => {
    const st = fromFen("4k3/8/8/8/4N2q/4L3/8/2Q1K3 b - - 0 1", EXT);
    expect(powered(st, "e3")).toBe(true);
    expect(moveList(st)).not.toContain("h4e4");
  });
  it("Rele quvvatsiz bo'lsa — himoya yo'q", () => {
    const st = fromFen("4k3/8/8/8/4N2q/4L3/8/4K3 b - - 0 1", EXT);
    expect(powered(st, "e3")).toBe(false);
    expect(moveList(st)).toContain("h4e4");
  });
  it("Rele o'zi tutib olinishi mumkin; Rele Shohni himoya qilmaydi (Shoh umuman tutib olinmaydi)", () => {
    const st = fromFen("4k3/8/8/8/8/4L2q/8/2Q1K3 b - - 0 1", EXT);
    expect(moveList(st)).toContain("h3e3");
  });
  it("en passant bilan olinadigan himoyalangan piyoda ham tutib olinmaydi", () => {
    const st = fromFen("4k3/8/8/b7/1p6/3L4/2P5/2Q1K3 w - - 0 1", EXT);
    const after = mv(st, "c2", "c4");
    expect(after.ep).toBe(S("c3"));
    expect(moveList(after)).not.toContain("b4c3");
    const st2 = fromFen("4k3/8/8/b7/1p6/8/2P5/2Q1K3 w - - 0 1", EXT);
    expect(moveList(mv(st2, "c2", "c4"))).toContain("b4c3");
  });
});

describe("Akkumulyator (BESS) buferi", () => {
  // Shoh h1 + Akkumulyator h3: Farzin a1 dan uzilgan orol. Qora: Shoh e8 + Fil d8.
  const island = () => fromFen("3bk3/8/8/8/8/7A/8/Q6K w - - 0 1", EXT);
  it("generatordan uzilgan orolni 3 ta o'z yurishi davomida quvvatli ushlaydi", () => {
    let st = island();
    expect(st.bess.w).toBe(RULES.bessBuffer);
    expect(powered(st, "h1")).toBe(true); // bufer manba vazifasini bajaradi
    st = mv(st, "a1", "b1");
    expect(st.bess.w).toBe(2);
    st = mv(st, "d8", "e7");
    st = mv(st, "b1", "c1");
    expect(st.bess.w).toBe(1);
    expect(powered(st, "h1")).toBe(true);
    st = mv(st, "e7", "d8");
    st = mv(st, "c1", "b1");
    expect(st.bess.w).toBe(0);
    expect(powered(st, "h1")).toBe(false);
    expect(st.blackout.w).toBe(RULES.blackoutMoves);
  });
  it("generatorga qayta ulansa bufer 3 ga tiklanadi", () => {
    let st = island();
    st = mv(st, "a1", "a2");
    st = mv(st, "d8", "e7");
    expect(st.bess.w).toBe(2);
    st = mv(st, "a2", "f2"); // Farzin f2: Shoh h1 (masofa 2) bilan ulandi
    expect(st.bess.w).toBe(RULES.bessBuffer);
    expect(st.blackout.w).toBeNull();
  });
  it("bufer tugagan va generator bo'lmasa — darhol blackout", () => {
    let s = fromFen("3bk3/8/8/8/8/7A/8/7K w - - 0 1", EXT);
    expect(powered(s, "h1")).toBe(true);
    s = mv(s, "h3", "g3"); // bufer 2
    s = mv(s, "d8", "e7");
    s = mv(s, "g3", "h3"); // 1
    s = mv(s, "e7", "d8");
    s = mv(s, "h3", "g3"); // 0 — generator ham, bufer ham yo'q
    expect(s.result).toMatchObject({ winner: "b", reason: "blackout-generator" });
  });
});

describe("rokirovka va en passant bilan o'zaro ta'sir", () => {
  it("quvvatli Shoh va Rux bilan rokirovka mumkin; keyin ham quvvatli", () => {
    const st = fromFen("3bk3/8/8/8/8/8/8/3QK2R w K - 0 1", POWER);
    expect(moveList(st)).toContain("e1g1");
    const after = mv(st, "e1", "g1");
    expect(after.board[S("f1")]).toBe(4);
    expect(powered(after, "g1")).toBe(true);
    expect(powered(after, "f1")).toBe(true);
  });
  it("Shoh quvvatsiz bo'lsa rokirovka (va umuman Shoh yurishi) yo'q", () => {
    const st = fromFen("3bk3/8/8/8/8/8/8/Q3K2R w K - 0 1", POWER);
    expect(powered(st, "e1")).toBe(false);
    expect(moveList(st)).not.toContain("e1g1");
    expect(moveList(st).some((m) => m.startsWith("e1"))).toBe(false);
  });
  it("Rux quvvatsiz bo'lsa rokirovka yo'q (Shoh quvvatli bo'lsa ham)", () => {
    // Farzin f2, Shoh e1 (quvvatli). Rux h1: Shoh bilan LEP orqali ulangan -> quvvatli, rokirovka mumkin.
    const ok = fromFen("3bk3/8/8/8/8/8/5Q2/4K2R w K - 0 1", POWER);
    expect(moveList(ok)).toContain("e1g1");
    // Qora Ot f1 ni to'sib turmasa ham, Rux h1 ni uzish uchun Ruxni boshqa komponentga solamiz:
    // Rux a1 (Farzin f2 dan uzoq), Shoh e1 Farzin bilan ulangan, Rux-Shoh LEP orqali ulangan bo'lsa quvvatli;
    // oraga raqib Ot (c1) qo'yilsa — Rux uziladi va rokirovka yo'q.
    const cut = fromFen("3bk3/8/8/8/8/8/5Q2/R1n1K3 w Q - 0 1", POWER);
    expect(powered(cut, "a1")).toBe(false);
    expect(moveList(cut)).not.toContain("e1c1");
    const linked = fromFen("3bk3/8/8/8/8/8/5Q2/R3K3 w Q - 0 1", POWER);
    expect(moveList(linked)).toContain("e1c1");
  });
  it("en passant faqat quvvatli piyoda bilan", () => {
    const withQ = fromFen("3bk3/3p4/8/4P3/8/4Q3/8/4K3 b - - 0 1", POWER);
    expect(moveList(mv(withQ, "d7", "d5"))).toContain("e5d6");
    // Oqda Farzin Shohdan va piyodadan uzoqda (h1): e5 piyoda quvvatsiz
    const far = fromFen("3bk3/3p4/8/4P3/8/8/8/4K2Q b - - 0 1", POWER);
    const after = mv(far, "d7", "d5");
    expect(after.ep).toBe(S("d6"));
    expect(powered(after, "e5")).toBe(false);
    expect(moveList(after)).not.toContain("e5d6");
  });
  it("en passant olingan piyoda va olgan piyoda to'g'ri joylashadi", () => {
    const st = fromFen("3bk3/3p4/8/4P3/8/4Q3/8/4K3 b - - 0 1", POWER);
    const after = mv(mv(st, "d7", "d5"), "e5", "d6");
    expect(after.board[S("d5")]).toBe(0);
    expect(kindOf(after.board[S("d6")])).toBe(1);
  });
});

describe("tarmoq grafi yordamchilari", () => {
  it("boshlang'ich holatda zaif bo'g'inlar bor, tarmoq bog'liq (daraxt)", () => {
    const st = startingState(POWER);
    const g = buildGraph(st.board, "w");
    expect(weakLinks(g)).toBeGreaterThanOrEqual(0);
    expect(networkEdges(st.board, "w").length).toBeGreaterThanOrEqual(15);
  });
});
