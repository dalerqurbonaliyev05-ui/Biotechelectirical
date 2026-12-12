// Kompyuter raqib. Sof TS, UI dan mustaqil (Web Worker ichida ham, Node sinovlarida ham ishlaydi).
// Reja: boshlang'ich evristika -> o'z kutilgan foydasini simulyatsiya orqali baholab tepalikka chiqish (hill climbing).
// "Kuchli" daraja: noaniqlik (talab/ob-havo/avariya) bo'yicha bir nechta senariy va raqibning ehtimoliy javobi (2–3 almashinuv).
import { UNITS } from "./config";
import { simulateRound, type SimUnit } from "./dispatch";
import { apply, scenarioOf, simUnits } from "./game";
import { mulberry32, streamFor, type Rng } from "./rng";
import { sampleScenario } from "./scenario";
import { checkWindow } from "./validate";
import { makeScenario } from "./scenario";
import type { Action, GameState, Scenario, UnitKind, Window } from "./types";

export type AiLevel = "easy" | "medium" | "strong";
export const AI_LEVELS: AiLevel[] = ["easy", "medium", "strong"];
export const AI_LEVEL_NAME: Record<AiLevel, string> = { easy: "Oson", medium: "O'rta", strong: "Kuchli" };

export interface AiBudget {
  climbEvals: number;
  samples: number;
  opponentRounds: number;
}
export const AI_BUDGET: Record<AiLevel, AiBudget> = {
  easy: { climbEvals: 0, samples: 0, opponentRounds: 0 },
  medium: { climbEvals: 900, samples: 0, opponentRounds: 0 },
  strong: { climbEvals: 900, samples: 3, opponentRounds: 2 },
};

/** "Kuchli" daraja raqib foydasini shu koeffitsient bilan ayiradi (nisbiy ustunlikni optimallashtiradi). */
export const AI_RIVAL_WEIGHT = 0.4;

type Plan = Record<string, Window[]>;

const run = (start: number, dur: number): Window => ({ start, dur, mode: "run" });

// ---------- Qo'llab-quvvatlovchi hisoblar ----------

function residualLoad(sc: Scenario, units: SimUnit[]): number[] {
  const r = sc.demandF.slice();
  for (const u of units) {
    const s = UNITS[u.kind];
    if (s.kind === "sun") for (let h = 0; h < 24; h++) r[h] -= s.cap * sc.sunF[h];
    if (s.kind === "wind") for (let h = 0; h < 24; h++) r[h] -= s.cap * sc.windF[h];
  }
  return r;
}

function bestWindowStart(res: number[], dur: number, taken: Window[], pick: "max" | "min"): number | null {
  let best = -1;
  let bestV = pick === "max" ? -Infinity : Infinity;
  for (let s = 0; s + dur <= 24; s++) {
    const bad = taken.some((o) => s < o.start + o.dur + 1 && o.start < s + dur + 1);
    if (bad) continue;
    let v = 0;
    for (let h = s; h < s + dur; h++) v += res[h];
    if (pick === "max" ? v > bestV : v < bestV) { bestV = v; best = s; }
  }
  return best < 0 ? null : best;
}

/** Evristik boshlang'ich reja: baza / yarim-pik / pik / zaryad-razryad. */
export function heuristicPlan(units: SimUnit[], sc: Scenario, all: SimUnit[]): Plan {
  const res = residualLoad(sc, all);
  const plan: Plan = {};
  const hydroUsed: number[] = [];
  for (const u of units) {
    const spec = UNITS[u.kind];
    const ws: Window[] = [];
    switch (u.kind) {
      case "aes":
        ws.push(run(0, 24));
        break;
      case "ies": {
        const dur = 14;
        const s = bestWindowStart(res, dur, [], "max");
        if (s !== null) ws.push(run(s, dur));
        break;
      }
      case "pgu": {
        for (let i = 0; i < spec.maxWindows; i++) {
          const s = bestWindowStart(res, 7, ws, "max");
          if (s !== null) ws.push(run(s, 7));
        }
        break;
      }
      case "gtu": {
        for (let i = 0; i < 2; i++) {
          const s = bestWindowStart(res, 3, ws, "max");
          if (s !== null) ws.push(run(s, 3));
        }
        break;
      }
      case "ges": {
        const hrs = Math.max(1, Math.round((spec.hydroHours ?? 8) * sc.hydroMWhFactor * 0.7));
        const s = bestWindowStart(res, hrs, [], "max");
        if (s !== null) ws.push(run(s, hrs));
        hydroUsed.push(hrs);
        break;
      }
      case "bess": {
        const c = bestWindowStart(res, 4, [], "min");
        if (c !== null) ws.push({ start: c, dur: 4, mode: "charge" });
        const d = bestWindowStart(res, 4, ws.map((w) => ({ ...w, mode: "run" as const })), "max");
        if (d !== null) ws.push({ start: d, dur: 4, mode: "discharge" });
        break;
      }
      default:
        break;
    }
    ws.sort((a, b) => a.start - b.start);
    plan[u.id] = ws.filter((w, i) => checkWindow(spec, ws.slice(0, i), w) === null);
  }
  return plan;
}

function withPlan(units: SimUnit[], plan: Plan): SimUnit[] {
  return units.map((u) => (plan[u.id] ? { ...u, windows: plan[u.id] } : u));
}

interface EvalCtx {
  st: GameState;
  firm: number;
  all: SimUnit[]; // ro'yxatda hamma birliklar (raqiblarning taxminiy rejalari bilan)
  scenarios: { sc: Scenario; real: boolean; tag: string }[];
  firmUnitIds: Set<string>;
  nFirms: number;
  /** Raqiblar foydasining og'irligi: g'olib kapitali eng ko'p bo'lgani uchun "kuchli" daraja raqibga ham qaraydi. */
  rivalW?: number;
}

function buildScenarios(st: GameState, level: AiLevel, round = st.round): { sc: Scenario; real: boolean; tag: string }[] {
  const base = makeScenario(st.seed, round, st.settings.rounds, st.settings.nFirms);
  const k = AI_BUDGET[level].samples;
  if (k === 0) {
    // O'rta daraja: prognozga 7% zaxira qo'shib rejalashtiradi (avariyani alohida hisoblamaydi)
    const pad = { ...base, demandF: base.demandF.map((v) => v * 1.03) };
    return [{ sc: pad, real: false, tag: "f" }];
  }
  const out: { sc: Scenario; real: boolean; tag: string }[] = [{ sc: base, real: false, tag: "f" }];
  for (let i = 0; i < k; i++) out.push({ sc: sampleScenario(base, `${st.seed}|ai${round}`, i), real: true, tag: `s${i}` });
  return out;
}

function profitOf(ctx: EvalCtx, plan: Plan, firm = ctx.firm): number {
  const units = withPlan(ctx.all, plan);
  let sum = 0;
  for (const s of ctx.scenarios) {
    const res = simulateRound(units, s.sc, ctx.nFirms, {
      real: s.real,
      seed: `${ctx.st.seed}|e${s.tag}`,
      outages: s.real ? undefined : [],
    });
    let v = res.firms[firm].profit;
    if (ctx.rivalW && firm === ctx.firm && ctx.nFirms > 1) {
      let others = 0;
      res.firms.forEach((f, i) => { if (i !== firm) others += f.profit; });
      v -= (ctx.rivalW * others) / (ctx.nFirms - 1);
    }
    sum += v;
  }
  return sum / ctx.scenarios.length;
}

// ---------- Tepalikka chiqish ----------

const DELTAS = [-4, -2, -1, 0, 1, 2, 4];

function candidatesFor(spec: (typeof UNITS)[UnitKind], cur: Window[], budgetAdd: boolean): Window[][] {
  const out: Window[][] = [];
  const valid = (ws: Window[]): Window[] | null => {
    const sorted = ws.slice().sort((x, y) => x.start - y.start);
    const acc: Window[] = [];
    for (const w of sorted) {
      if (checkWindow(spec, acc, w) !== null) return null;
      acc.push(w);
    }
    return acc;
  };
  for (let i = 0; i < cur.length; i++) {
    for (const ds of DELTAS) {
      for (const dd of DELTAS) {
        if (ds === 0 && dd === 0) continue;
        const w = { ...cur[i], start: cur[i].start + ds, dur: cur[i].dur + dd };
        const next = cur.map((x, j) => (j === i ? w : x));
        const v = valid(next);
        if (v) out.push(v);
      }
    }
    const rem = cur.filter((_, j) => j !== i);
    out.push(rem);
  }
  if (budgetAdd) {
    const modes: Window["mode"][] = spec.cls === "storage" ? ["charge", "discharge"] : spec.cls === "renewable" ? ["curtail"] : ["run"];
    const minD = spec.cls === "thermal" ? spec.minUp : 1;
    for (const mode of modes) {
      for (const dur of [minD, minD + 2, minD + 5]) {
        for (let start = 0; start + dur <= 24; start += 2) {
          const v = valid([...cur, { start, dur, mode }]);
          if (v) out.push(v);
        }
      }
    }
  }
  return out;
}

let DEADLINE = Infinity;
/** AI hisoblashiga vaqt chegarasi (ms). Chegaradan keyin qidiruv to'xtaydi va shu paytgacha topilgan eng yaxshi reja qaytariladi. */
export function withTimeLimit<T>(ms: number, fn: () => T): T {
  const prev = DEADLINE;
  DEADLINE = Date.now() + ms;
  try { return fn(); } finally { DEADLINE = prev; }
}

function climb(ctx: EvalCtx, start: Plan, unitIds: string[], evals: number, _r: Rng, firm = ctx.firm): Plan {
  if (evals <= 0 || unitIds.length === 0) return start;
  void _r;
  const kinds = new Map(ctx.all.map((u) => [u.id, u.kind]));
  let best = start;
  let bestV = profitOf(ctx, best, firm);
  let used = 0;
  for (let sweep = 0; sweep < 4 && used < evals && Date.now() < DEADLINE; sweep++) {
    let improved = false;
    for (const id of unitIds) {
      const spec = UNITS[kinds.get(id)!];
      if (spec.cls === "renewable" && sweep > 0) continue;
      const cur = best[id] ?? [];
      const maxW = spec.maxWindows * (spec.cls === "storage" ? 2 : 1);
      let bestC: Window[] | null = null;
      let bestCV = bestV;
      for (const cand of candidatesFor(spec, cur, cur.length < maxW)) {
        if (used++ >= evals || (used & 7) === 0 && Date.now() > DEADLINE) break;
        const v = profitOf(ctx, { ...best, [id]: cand }, firm);
        if (v > bestCV + 1e-9) { bestCV = v; bestC = cand; }
      }
      if (bestC) { best = { ...best, [id]: bestC }; bestV = bestCV; improved = true; }
    }
    if (!improved) break;
  }
  return best;
}

// ---------- Rejalashtirish ----------

function currentPlan(st: GameState): Plan {
  const p: Plan = {};
  for (const u of st.units) p[u.id] = u.windows.map((w) => ({ ...w }));
  return p;
}

/** Raqiblar hali reja qo'ymagan bo'lsa, ularning taxminiy (evristik) rejasi. */
function assumedAll(st: GameState, firm: number): SimUnit[] {
  const all = simUnits(st);
  // Ketma-ket rejimda raqib oynalari ochiq va navbatma-navbat o'zgaradi: faqat haqiqiy oynalarga javob beramiz
  // (aks holda ikkala tomon ham "raqib qoplaydi" deb o'ylab, hech kim qoplamaydi).
  if (st.settings.planMode === "sequential") return all;
  const sc = scenarioOf(st);
  const guess = heuristicPlan(all.filter((u) => u.owner !== firm), sc, all);
  return all.map((u) => {
    if (u.owner === firm) return u;
    const opp = st.firms[u.owner];
    if (opp.planPassed || u.windows.length > 0) return u;
    return { ...u, windows: guess[u.id] ?? [] };
  });
}

function rngFor(st: GameState, firm: number, tag: string): Rng {
  return streamFor(st.seed, "ai", st.round, firm, tag);
}

/** Firmaning to'liq maqsad rejasi. */
export function planFor(st: GameState, firm: number, level: AiLevel): Plan {
  const sc = scenarioOf(st);
  const all = assumedAll(st, firm);
  const mine = all.filter((u) => u.owner === firm);
  const r = rngFor(st, firm, "plan");
  const heur = heuristicPlan(mine, sc, all);
  if (level === "easy") {
    // Oson: evristika + xatolar (soatlarni surish, ba'zi birliklarni unutish)
    const out: Plan = {};
    for (const u of mine) {
      const spec = UNITS[u.kind];
      const ws: Window[] = [];
      if (r() < 0.12) { out[u.id] = []; continue; }
      for (const w of heur[u.id] ?? []) {
        const shifted = { ...w, start: Math.max(0, Math.min(24 - w.dur, w.start + Math.round((r() - 0.5) * 6))) };
        if (checkWindow(spec, ws, shifted) === null) ws.push(shifted);
      }
      out[u.id] = ws.sort((a, b) => a.start - b.start);
    }
    return out;
  }
  const budget = AI_BUDGET[level];
  const ctx: EvalCtx = { st, firm, all, scenarios: buildScenarios(st, level), firmUnitIds: new Set(mine.map((u) => u.id)), nFirms: st.settings.nFirms, rivalW: level === "strong" ? AI_RIVAL_WEIGHT : 0 };
  const ids = mine.filter((u) => UNITS[u.kind].cls !== "renewable").map((u) => u.id);
  const renewIds = level === "strong" ? mine.filter((u) => UNITS[u.kind].cls === "renewable").map((u) => u.id) : [];
  let plan = heur;
  // Mavjud (qisman qo'yilgan) oynalar bor bo'lsa, ularni ham nomzod sifatida tekshiramiz
  const existing = currentPlan(st);
  const haveAny = mine.some((u) => (existing[u.id] ?? []).length > 0);
  if (haveAny) {
    const merged: Plan = { ...heur };
    for (const u of mine) if ((existing[u.id] ?? []).length > 0) merged[u.id] = existing[u.id];
    if (profitOf(ctx, merged) >= profitOf(ctx, heur)) plan = merged;
  }
  // Avval issiqlik/GES/BESS (o'rta daraja bilan bir xil byudjet), "kuchli" daraja esa qolgan byudjetda qirqish oynalarini ham sinaydi.
  plan = climb(ctx, plan, ids, budget.climbEvals, r);
  if (renewIds.length > 0) plan = climb(ctx, plan, renewIds, Math.floor(budget.climbEvals / 3), r);
  const basePlan = plan;
  let lastCtx: EvalCtx | null = null;
  if (level === "strong" && budget.opponentRounds > 0 && st.settings.nFirms > 1) {
    // Raqibning ehtimoliy javobi: raqib ham o'z foydasi uchun tepalikka chiqadi, keyin biz qayta javob beramiz.
    for (let k = 0; k < budget.opponentRounds; k++) {
      let allNow = withPlan(ctx.all, plan);
      for (let g = 0; g < st.settings.nFirms; g++) {
        if (g === firm) continue;
        const gUnits = allNow.filter((u) => u.owner === g);
        const gCtx: EvalCtx = { ...ctx, all: allNow, firm: g };
        const gHeur: Plan = {};
        for (const u of gUnits) gHeur[u.id] = u.windows;
        const gPlan = climb(gCtx, gHeur, gUnits.filter((u) => UNITS[u.kind].cls !== "renewable").map((u) => u.id), Math.floor(budget.climbEvals / 2), rngFor(st, g, `opp${k}`), g);
        allNow = withPlan(allNow, gPlan);
      }
      const ctx2: EvalCtx = { ...ctx, all: allNow };
      plan = climb(ctx2, plan, ids, Math.floor(budget.climbEvals / 2), rngFor(st, firm, `resp${k}`));
      lastCtx = ctx2;
    }
    // Javob rejasi faqat neytral baholash ham, raqib-javob baholash ham uni afzal ko'rsa tanlanadi (mos kelmasa — asosiy reja).
    if (lastCtx && profitOf(ctx, plan) + profitOf(lastCtx, plan) < profitOf(ctx, basePlan) + profitOf(lastCtx, basePlan)) plan = basePlan;
  }
  const out: Plan = {};
  for (const u of mine) out[u.id] = plan[u.id] ?? [];
  return out;
}

const same = (a: Window, b: Window) => a.start === b.start && a.dur === b.dur && a.mode === b.mode;

/** Maqsad rejadan keyingi bitta action (navbatma-navbat rejim uchun). */
export function nextPlanAction(st: GameState, firm: number, target: Plan): Action {
  for (const u of st.units.filter((x) => x.owner === firm)) {
    const spec = UNITS[u.kind];
    const tgt = (target[u.id] ?? []).slice().sort((a, b) => a.start - b.start);
    const cur = u.windows;
    let i = 0;
    while (i < cur.length && i < tgt.length && same(cur[i], tgt[i])) i++;
    if (i === cur.length && i === tgt.length) continue;
    const cand: Action[] = [];
    if (i < cur.length && i < tgt.length) cand.push({ t: "editWindow", firm, unit: u.id, index: i, window: tgt[i] });
    if (i < cur.length) cand.push({ t: "editWindow", firm, unit: u.id, index: i, window: null });
    if (i >= cur.length && i < tgt.length) cand.push({ t: "commitWindow", firm, unit: u.id, window: tgt[i] });
    for (const a of cand) {
      if (a.t === "commitWindow" && checkWindow(spec, cur, a.window) === null) return a;
      if (a.t === "editWindow") {
        if (a.window === null || checkWindow(spec, cur, a.window, a.index) === null) return a;
      }
    }
  }
  return { t: "pass", firm };
}

export interface PlanCache {
  key: string;
  plan: Plan;
}

const oppSig = (st: GameState, firm: number) =>
  `${st.round}|` + st.units.filter((u) => u.owner !== firm).map((u) => u.windows.map((w) => `${w.start}.${w.dur}`).join(",")).join(";");

/** Navbat kelganda AI qiladigan bitta action. cache — joriy raund uchun hisoblangan reja. */
export function aiPlanAction(st: GameState, firm: number, level: AiLevel, cache?: { value: PlanCache | null; recomputes: number }): Action {
  const key = oppSig(st, firm);
  let plan: Plan;
  if (cache && cache.value && (cache.value.key === key || cache.recomputes >= 6)) {
    plan = cache.value.plan;
  } else {
    plan = planFor(st, firm, level);
    if (cache) { cache.value = { key, plan }; cache.recomputes++; }
  }
  return nextPlanAction(st, firm, plan);
}

/** Yopiq rejim: bir martalik to'liq reja (windows by unit). */
export function aiClosedPlan(st: GameState, firm: number, level: AiLevel): Plan {
  return planFor(st, firm, level);
}

// ---------- Bozor (draft) ----------

/** Birlikning kutilgan qiymati: qolgan raundlar bo'yicha qo'shimcha foyda − narx (zaxira + N-1 hisobga olingan). */
function unitValue(st: GameState, firm: number, kind: UnitKind, price: number, level: AiLevel): number {
  const base = simUnits(st);
  const extra: SimUnit = { id: "cand-1", kind, owner: firm, windows: [] };
  const withU = [...base, extra];
  let gain = 0;
  const first = st.round;
  const last = st.settings.rounds;
  const step = level === "strong" ? 1 : 2;
  const evalsN = level === "strong" ? 90 : 50;
  for (let r = first; r <= last; r += step) {
    const raw = makeScenario(st.seed, r, last, st.settings.nFirms);
    const sc = { ...raw, demandF: raw.demandF.map((v) => v * 1.03) };
    const fix = (all: SimUnit[], mine: Plan, other: Plan) => all.map((u) => ({ ...u, windows: (u.owner === firm ? mine[u.id] : other[u.id]) ?? [] }));
    const run1 = (all: SimUnit[]): number => {
      const mine = heuristicPlan(all.filter((u) => u.owner === firm), sc, all);
      const opp = heuristicPlan(all.filter((u) => u.owner !== firm), sc, all);
      const ctx: EvalCtx = { st, firm, all: fix(all, mine, opp), scenarios: [{ sc, real: false, tag: "v" }], firmUnitIds: new Set(), nFirms: st.settings.nFirms };
      const ids = ctx.all.filter((u) => u.owner === firm && UNITS[u.kind].cls !== "renewable").map((u) => u.id);
      const p = climb(ctx, mine, ids, evalsN, mulberry32(7 + r));
      return profitOf(ctx, p);
    };
    gain += (run1(withU) - run1(base)) * step;
  }
  return gain - price;
}

export function aiDraftAction(st: GameState, firm: number, level: AiLevel): Action {
  const f = st.firms[firm];
  const open = st.offers.filter((o) => !o.taken && o.price <= f.capital);
  if (open.length === 0) return { t: "pass", firm };
  const r = rngFor(st, firm, `draft${st.offers.filter((o) => o.taken).length}`);
  const roundsLeft = st.settings.rounds - st.round + 1;
  if (level === "easy") {
    // Oson: tasodifiy, ba'zan o'tkazib yuboradi, kamdan-kam hisoblaydi
    if (r() < 0.35 || roundsLeft <= 1) return { t: "pass", firm };
    const o = open[Math.floor(r() * open.length)];
    return f.capital - o.price > 800 ? { t: "buy", firm, offer: o.id } : { t: "pass", firm };
  }
  let best: { id: string; v: number } | null = null;
  for (const o of open) {
    const v = unitValue(st, firm, o.kind, o.price, level);
    if (!best || v > best.v) best = { id: o.id, v };
  }
  const reserve = level === "strong" ? 250 : 400;
  // Kalibrlash: "kuchli" aniqroq baholaydi, shuning uchun foyda chegarasi pastroq (kamroq o'tkazib yuboradi).
  const minGain = level === "strong" ? 0.05 : 0.15;
  const o = best && open.find((x) => x.id === best!.id);
  if (!best || !o || best.v < minGain * o.price || f.capital - o.price < reserve) return { t: "pass", firm };
  return { t: "buy", firm, offer: o.id };
}

/** Bitta qadam: navbat egasi uchun AI action (draft yoki ketma-ket rejalashtirish). */
export function aiStep(st: GameState, firm: number, level: AiLevel, cache?: { value: PlanCache | null; recomputes: number }): Action {
  if (st.phase === "draft") return aiDraftAction(st, firm, level);
  return aiPlanAction(st, firm, level, cache);
}

// ---------- Sinov uchun "buzuvchi" strategiyalar ----------
export type BotKind = "idle" | "withhold" | "baseload";

export function exploitPlan(st: GameState, firm: number, kind: BotKind): Plan {
  const mine = st.units.filter((u) => u.owner === firm);
  const sc = scenarioOf(st);
  const all = simUnits(st);
  const plan: Plan = {};
  if (kind === "idle") { for (const u of mine) plan[u.id] = []; return plan; }
  if (kind === "baseload") {
    for (const u of mine) {
      const spec = UNITS[u.kind];
      plan[u.id] = spec.cls === "thermal" || spec.cls === "hydro" ? [run(0, 24)] : [];
    }
    return plan;
  }
  // withhold: faqat eng qimmat 2–3 soatda ishlatib, yetishmovchilikdan narx foydasini ko'rishga urinadi
  const res = residualLoad(sc, all);
  const peak = res.indexOf(Math.max(...res));
  for (const u of mine) {
    const spec = UNITS[u.kind];
    plan[u.id] = [];
    if (spec.cls === "thermal" || spec.cls === "hydro") {
      const dur = Math.max(spec.minUp, 2);
      const s = Math.max(0, Math.min(24 - dur, peak - Math.floor(dur / 2)));
      plan[u.id] = [run(s, dur)];
    }
  }
  return plan;
}

export function applyAction(st: GameState, a: Action): GameState {
  const r = apply(st, a);
  return r.ok ? r.state : st;
}

