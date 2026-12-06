import { describe, expect, it } from "vitest";
import {
  RULES, UNITS, apply, createGame, makeOffers, makeScenario, replay, simulateRound, standings, checkWindow, orderByCapital,
  type Scenario, type SimUnit, type Window, type Action, defaultSettings, ROUNDS,
} from "../index";

const flat = (v: number): number[] => new Array(24).fill(v);
function sc(over: Partial<Scenario> = {}): Scenario {
  return {
    round: 1, name: "test", info: ROUNDS[0], demandF: flat(20), demandR: flat(20), sunF: flat(0), sunR: flat(0), windF: flat(0), windR: flat(0),
    sigmaDemand: flat(0), sigmaSun: flat(0), sigmaWind: flat(0), hydroMWhFactor: 1, n1: false, ...over,
  };
}
const run = (start = 0, dur = 24): Window => ({ start, dur, mode: "run" });
const U = (id: string, kind: SimUnit["kind"], owner: number, windows: Window[] = []): SimUnit => ({ id, kind, owner, windows });
const sim = (units: SimUnit[], s: Scenario, n = 2) => simulateRound(units, s, n, { real: true, seed: "t", outages: [] });

describe("merit order va narx", () => {
  it("20 MVt talab: minimumlar 16, qolgan 4 MVt arzon PGU ga; narx = PGU MC", () => {
    const r = sim([U("p", "pgu", 0, [run()]), U("g", "gtu", 1, [run()])], sc());
    expect(r.hours[5].price).toBe(UNITS.pgu.mc);
    expect(r.units.p.out[5]).toBeCloseTo(16, 6);
    expect(r.units.g.out[5]).toBeCloseTo(4, 6); // GTU minimumi 20% * 20 = 4
    expect(r.hours[5].ens).toBe(0);
    expect(r.hours[5].marginal).toBe("p");
  });
  it("50 MVt talab: 1-soat rampa tufayli 3 MVt yetishmaydi (narx = cap), keyingi soatlarda narx = GTU MC", () => {
    const r = sim([U("p", "pgu", 0, [run()]), U("g", "gtu", 1, [run()])], sc({ demandR: flat(50), demandF: flat(50) }));
    expect(r.hours[0].ens).toBeCloseTo(3, 6);
    expect(r.hours[0].price).toBe(RULES.priceCap);
    expect(r.units.p.limit[0]).toBe("ramp");
    expect(r.hours[1].ens).toBeCloseTo(0, 6);
    expect(r.hours[1].price).toBe(UNITS.gtu.mc);
    expect(r.units.p.out[1]).toBeCloseTo(30, 6);
  });
  it("bir xil chegaraviy xarajatda yuk xonalarga mutanosib bo'linadi (o'rin tartibi ustunlik bermaydi)", () => {
    const r = sim([U("a", "pgu", 0, [run()]), U("b", "pgu", 1, [run()])], sc({ demandR: flat(40), demandF: flat(40) }));
    expect(r.units.a.out[3]).toBeCloseTo(r.units.b.out[3], 6);
    const r2 = sim([U("b", "pgu", 1, [run()]), U("a", "pgu", 0, [run()])], sc({ demandR: flat(40), demandF: flat(40) }));
    expect(r2.units.a.out[3]).toBeCloseTo(r.units.a.out[3], 6);
  });
});

describe("texnik cheklovlar va xarajatlar", () => {
  it("minUp: PGU uchun 5 soatlik oyna rad etiladi, 6 soatlik qabul", () => {
    expect(checkWindow(UNITS.pgu, [], run(0, 5))).toMatch(/minimal ishlash/);
    expect(checkWindow(UNITS.pgu, [], run(0, 6))).toBeNull();
    expect(checkWindow(UNITS.ies, [], run(12, 12))).toBeNull();
    expect(checkWindow(UNITS.ies, [run(0, 12)], run(12, 12))).toMatch(/oynalar soni/);
    expect(checkWindow(UNITS.ies, [], run(14, 11))).not.toBeNull();
    expect(checkWindow(UNITS.gtu, [], run(20, 5))).toMatch(/24:00/);
  });
  it("start xarajati har oyna boshida bir marta to'lanadi", () => {
    const r = sim([U("g", "gtu", 0, [run(2, 2), run(10, 3)])], sc());
    expect(r.units.g.starts).toBe(2);
    expect(r.units.g.startCost).toBe(2 * UNITS.gtu.startCost);
  });
  it("rampa: IES birinchi soatda minimumdan faqat +ramp gacha chiqadi", () => {
    const r = sim([U("i", "ies", 0, [run(0, 24)])], sc({ demandR: flat(100), demandF: flat(100) }));
    expect(r.units.i.out[0]).toBeCloseTo(24 + UNITS.ies.ramp, 6);
    expect(r.units.i.out[1]).toBeCloseTo(40, 6);
    expect(r.hours[0].ens).toBeCloseTo(100 - 34, 6);
  });
  it("GES: energiya zahirasi tugagach ishlamaydi", () => {
    const r = sim([U("h", "ges", 0, [run(0, 24)])], sc());
    const budget = UNITS.ges.cap * (UNITS.ges.hydroHours ?? 8) * 1;
    expect(r.units.h.energy).toBeCloseTo(budget, 6);
    expect(r.units.h.limit[23]).toBe("energy");
    expect(r.hours[23].ens).toBeCloseTo(20, 6);
  });
  it("GES: fasl koeffitsienti zahirani o'zgartiradi", () => {
    const r = sim([U("h", "ges", 0, [run(0, 24)])], sc({ hydroMWhFactor: 0.5 }));
    expect(r.units.h.energy).toBeCloseTo(120, 6);
  });
});

describe("akkumulyator", () => {
  const bess = (): SimUnit => U("b", "bess", 0, [{ start: 0, dur: 5, mode: "charge" }, { start: 12, dur: 6, mode: "discharge" }]);
  it("energiya saqlanishi: razryad <= zaryad * 0.85, SoC manfiy bo'lmaydi", () => {
    const r = sim([bess(), U("p", "pgu", 1, [run(0, 24)])], sc({ demandR: flat(20), demandF: flat(20) }));
    const b = r.units.b;
    expect(b.chargeEnergy).toBeGreaterThan(0);
    expect(b.energy).toBeLessThanOrEqual(b.chargeEnergy * RULES.roundEff + 1e-6);
    expect(b.energy).toBeGreaterThan(0);
    // zaryad maksimal 80/sqrt(.85) kirishgacha
    expect(b.chargeEnergy).toBeLessThanOrEqual(80 / Math.sqrt(RULES.roundEff) + 1e-6);
  });
  it("zaryad xarajati bozor narxi bo'yicha, razryad daromadi ham", () => {
    const r = sim([bess(), U("p", "pgu", 1, [run(0, 24)])], sc({ demandR: flat(20), demandF: flat(20) }));
    expect(r.units.b.chargeCost).toBeGreaterThan(0);
    expect(r.units.b.revenue).toBeGreaterThan(0);
  });
  it("zaryad oynasisiz razryad: energiya yo'q", () => {
    const r = sim([U("b", "bess", 0, [{ start: 10, dur: 4, mode: "discharge" }])], sc());
    expect(r.units.b.energy).toBe(0);
  });
  it("zaryad hech qachon ENS keltirib chiqarmaydi", () => {
    const r = sim([U("b", "bess", 0, [{ start: 0, dur: 24, mode: "charge" }]), U("g", "gtu", 1, [run(0, 24)])], sc({ demandR: flat(18), demandF: flat(18) }));
    for (const h of r.hours) expect(h.ens).toBe(0);
    expect(r.hours[10].charge).toBeLessThanOrEqual(2 + 1e-9 + 20 - 18 + 20);
  });
});

describe("qayta tiklanuvchi, qirqish, ortiqcha", () => {
  it("quyosh ortiqcha bo'lsa qirqiladi, narx 0", () => {
    const r = sim([U("s", "sun", 0)], sc({ demandR: flat(10), demandF: flat(10), sunR: flat(1), sunF: flat(1) }));
    expect(r.units.s.out[4]).toBeCloseTo(10, 6);
    expect(r.hours[4].price).toBe(0);
    expect(r.hours[4].curtail).toBeCloseTo(20, 6);
  });
  it("majburiy minimum talabdan katta: avval quyosh to'liq qirqiladi, so'ng ortiqcha jarima egasiga", () => {
    const r = sim([U("s", "sun", 0), U("i", "ies", 1, [run(0, 24)])], sc({ demandR: flat(10), demandF: flat(10), sunR: flat(1), sunF: flat(1) }));
    expect(r.units.s.out[6]).toBeCloseTo(0, 6);
    expect(r.hours[6].surplus).toBeCloseTo(24 - 10, 6);
    expect(r.units.i.surplusPenalty).toBeCloseTo(24 * 14 * RULES.surplusPenalty, 4);
    expect(r.firms[1].surplusPenalty).toBeCloseTo(r.units.i.surplusPenalty, 6);
    expect(r.firms[0].surplusPenalty).toBe(0);
  });
  it("ixtiyoriy qirqish oynasi quyoshni o'chiradi", () => {
    const r = sim([U("s", "sun", 0, [{ start: 10, dur: 4, mode: "curtail" }]), U("g", "gtu", 1, [run(0, 24)])], sc({ demandR: flat(15), demandF: flat(15), sunR: flat(0.3), sunF: flat(0.3) }));
    expect(r.units.s.out[11]).toBe(0);
    expect(r.units.s.out[8]).toBeGreaterThan(0);
  });
});

describe("zaxira, avariya, N-1, ENS", () => {
  it("to'liq quvvatda ishlamagan birlik avariyani qoplaydi (zaxira)", () => {
    const units = [U("a", "pgu", 0, [run()]), U("b", "pgu", 1, [run()])];
    const s = sc({ demandR: flat(40), demandF: flat(40) });
    const base = simulateRound(units, s, 2, { real: true, seed: "t", outages: [] });
    expect(base.ensTotal).toBe(0);
    const hit = simulateRound(units, s, 2, { real: true, seed: "t", outages: [{ unit: "a", start: 8, dur: 4 }] });
    // b ning headroomi 30-20=10 ... demand 40 > 30 -> yetishmaydi
    expect(hit.hours[9].ens).toBeCloseTo(10, 6);
    const small = simulateRound(units, sc({ demandR: flat(26), demandF: flat(26) }), 2, { real: true, seed: "t", outages: [{ unit: "a", start: 8, dur: 4 }] });
    expect(small.hours[9].ens).toBe(0);
    expect(small.units.b.out[9]).toBeCloseTo(26, 6);
  });
  it("avariyadan keyin birlik oyna ichida qayta ishga tushadi va start xarajati qayta to'lanadi", () => {
    const r = simulateRound([U("a", "pgu", 0, [run()])], sc({ demandR: flat(15), demandF: flat(15) }), 2, { real: true, seed: "t", outages: [{ unit: "a", start: 8, dur: 3 }] });
    expect(r.units.a.starts).toBe(2);
    expect(r.units.a.out[8]).toBe(0);
    expect(r.units.a.limit[8]).toBe("outage");
  });
  it("N-1: 18:00 da eng katta ishlayotgan birlik uziladi", () => {
    const s = sc({ n1: true, demandR: flat(40), demandF: flat(40) });
    const r = simulateRound([U("a", "pgu", 0, [run()]), U("i", "ies", 1, [run()])], s, 2, { real: true, seed: "t", outages: [] });
    expect(r.units.i.tripped).toEqual({ start: 18, dur: 4 });
    expect(r.units.i.out[19]).toBe(0);
    expect(r.hours[19].ens).toBeCloseTo(10, 6);
    expect(r.hours[22].ens).toBeCloseTo(0, 6);
  });
  it("N-1: quvvati teng birliklar orasida tanlov seed bo'yicha tasodifiy (birinchi firma doim jabr ko'rmaydi)", () => {
    const s = sc({ n1: true, demandR: flat(40), demandF: flat(40) });
    const hit = [0, 0];
    for (let i = 0; i < 60; i++) {
      const r = simulateRound([U("a", "ies", 0, [run()]), U("b", "ies", 1, [run()])], s, 2, { real: true, seed: `s${i}`, outages: [] });
      hit[r.units.a.tripped ? 0 : 1]++;
      expect(Number(!!r.units.a.tripped) + Number(!!r.units.b.tripped)).toBe(1);
    }
    expect(hit[0]).toBeGreaterThan(15);
    expect(hit[1]).toBeGreaterThan(15);
    // bir xil seed — bir xil natija (deterministik)
    const x = simulateRound([U("a", "ies", 0, [run()]), U("b", "ies", 1, [run()])], s, 2, { real: true, seed: "s7", outages: [] });
    const y = simulateRound([U("a", "ies", 0, [run()]), U("b", "ies", 1, [run()])], s, 2, { real: true, seed: "s7", outages: [] });
    expect(!!x.units.a.tripped).toBe(!!y.units.a.tripped);
  });
  it("ENS jarimasi barcha ishtirokchilarga teng bo'linadi; avariya tasodifiy tashlanishi seedga bog'liq", () => {
    const r = sim([U("g", "gtu", 0, [run()])], sc({ demandR: flat(30), demandF: flat(30) }), 3);
    expect(r.firms[0].ensShare).toBeCloseTo(r.firms[1].ensShare, 9);
    expect(r.firms[2].ensShare).toBeCloseTo((RULES.voll * r.ensTotal) / 3, 6);
  });
  it("tizim qulashi: ENS > 10% bo'lsa musbat foyda yarmiga tushadi", () => {
    const r = sim([U("g", "gtu", 0, [run()]), U("p", "pgu", 1, [run()])], sc({ demandR: flat(60), demandF: flat(60) }));
    expect(r.collapse).toBe(true);
    for (const f of r.firms) expect(f.profit).toBe(f.profitRaw > 0 ? f.profitRaw * 0.5 : f.profitRaw);
  });
});

describe("balans identiteti", () => {
  it("har soat: Σgeneratsiya = talab − ENS + zaryad + ortiqcha (qirqish hisobga olingan)", () => {
    for (const seed of ["a", "b", "c"]) {
      const g = createGame(seed, defaultSettings(3));
      const s = makeScenario(seed, 4, 6, 3);
      const units: SimUnit[] = [
        ...g.units.map((u) => ({ id: u.id, kind: u.kind, owner: u.owner, windows: u.kind === "ies" ? [run(10, 14)] : u.kind === "gtu" ? [run(16, 6)] : [] })),
        U("b1", "bess", 0, [{ start: 0, dur: 5, mode: "charge" }, { start: 17, dur: 4, mode: "discharge" }]),
        U("h1", "ges", 1, [run(17, 5)]),
        U("w1", "wind", 2),
      ];
      const r = simulateRound(units, s, 3, { real: true, seed });
      for (let h = 0; h < 24; h++) {
        const hr = r.hours[h];
        expect(hr.gen).toBeCloseTo(hr.demand - hr.ens + hr.charge + hr.surplus, 6);
      }
    }
  });
});

describe("o'yin oqimi, determinizm, serializatsiya", () => {
  const settings = defaultSettings(2);
  function play(seed: string): { st: ReturnType<typeof createGame>; actions: Action[] } {
    let st = createGame(seed, settings);
    const actions: Action[] = [];
    const doit = (a: Action) => {
      const r = apply(st, a);
      if (!r.ok) throw new Error(r.error);
      st = r.state; actions.push(a);
    };
    for (let round = 1; round <= settings.rounds; round++) {
      while (st.phase === "draft" && st.turn !== null) doit({ t: "pass", firm: st.turn });
      doit({ t: "advancePhase" });
      expect(st.phase).toBe("plan");
      // har bir firma IES va GTU uchun oyna qo'yadi
      for (let guard = 0; st.phase === "plan" && st.turn !== null && guard < 20; guard++) {
        const f = st.turn;
        const ies = st.units.find((u) => u.owner === f && u.kind === "ies")!;
        const gtu = st.units.find((u) => u.owner === f && u.kind === "gtu")!;
        if (ies.windows.length === 0) doit({ t: "commitWindow", firm: f, unit: ies.id, window: run(10, 14) });
        else if (gtu.windows.length === 0) doit({ t: "commitWindow", firm: f, unit: gtu.id, window: run(17, 4) });
        else doit({ t: "pass", firm: f });
      }
      doit({ t: "advancePhase" });
      expect(st.phase).toBe("operate");
      doit({ t: "advancePhase" });
      doit({ t: "advancePhase" });
    }
    return { st, actions };
  }
  it("bir xil seed + harakatlar = bir xil natija; replay mos", () => {
    const a = play("seed-1");
    const b = play("seed-1");
    expect(JSON.stringify(a.st)).toBe(JSON.stringify(b.st));
    const rp = replay("seed-1", settings, a.actions);
    expect(JSON.stringify(rp)).toBe(JSON.stringify(a.st));
    expect(a.st.phase).toBe("final");
    expect(a.st.history).toHaveLength(6);
  });
  it("holat JSON ga serializatsiya qilinadi va qayta tiklanadi", () => {
    const { st } = play("seed-2");
    const copy = JSON.parse(JSON.stringify(st));
    expect(copy).toEqual(st);
    const mid = createGame("seed-2");
    expect(JSON.parse(JSON.stringify(mid))).toEqual(mid);
  });
  it("turli seed — turli sharoit", () => {
    expect(makeScenario("x", 1, 6, 2).demandR).not.toEqual(makeScenario("y", 1, 6, 2).demandR);
    expect(makeScenario("x", 1, 6, 2).demandF).toEqual(makeScenario("y", 1, 6, 2).demandF);
  });
  it("bozor: takliflar deterministik, kapitali kam birinchi tanlaydi, sotib olish kapitalni kamaytiradi", () => {
    expect(makeOffers("s", 2, 2)).toEqual(makeOffers("s", 2, 2));
    expect(makeOffers("s", 2, 2)).toHaveLength(5);
    expect(makeOffers("s", 2, 4)).toHaveLength(7);
    let st = createGame("s", settings);
    st.firms[0].capital = 9000; st.firms[1].capital = 5000;
    expect(orderByCapital("s", 1, st.firms)).toEqual([1, 0]);
    st = createGame("s", settings);
    const first = st.turn!;
    const offer = st.offers.find((o) => o.price <= st.firms[first].capital)!;
    const before = st.firms[first].capital;
    const wrong = apply(st, { t: "buy", firm: 1 - first, offer: offer.id });
    expect(wrong.ok).toBe(false);
    const r = apply(st, { t: "buy", firm: first, offer: offer.id });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.firms[first].capital).toBe(before - offer.price);
      expect(r.state.units.some((u) => u.owner === first && u.paid === offer.price)).toBe(true);
    }
  });
  it("yopiq rejim: hamma bir vaqtda, navbatsiz; revealPlans oynalarni o'rnatadi", () => {
    let st = createGame("c", { ...settings, planMode: "closed" });
    st = (apply(JSON.parse(JSON.stringify({ ...st, firms: st.firms.map((f) => ({ ...f, draftPassed: true })) })), { t: "advancePhase" }) as { ok: true; state: typeof st }).state;
    expect(st.phase).toBe("plan");
    expect(st.turn).toBeNull();
    const ies0 = st.units.find((u) => u.owner === 0 && u.kind === "ies")!;
    const ies1 = st.units.find((u) => u.owner === 1 && u.kind === "ies")!;
    let r = apply(st, { t: "commitWindow", firm: 1, unit: ies1.id, window: run(8, 12) });
    expect(r.ok).toBe(true);
    if (r.ok) st = r.state;
    r = apply(st, { t: "commitWindow", firm: 0, unit: ies0.id, window: run(12, 12) });
    expect(r.ok).toBe(true);
    if (r.ok) st = r.state;
    expect(apply(st, { t: "advancePhase" }).ok).toBe(false);
    r = apply(st, { t: "submitPlan", firm: 0 }); if (r.ok) st = r.state;
    r = apply(st, { t: "submitPlan", firm: 1 }); if (r.ok) st = r.state;
    const adv = apply(st, { t: "advancePhase" });
    expect(adv.ok).toBe(true);
    if (adv.ok) expect(standings(adv.state)).toHaveLength(2);
  });
});
