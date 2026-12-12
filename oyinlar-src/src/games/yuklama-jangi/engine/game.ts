import { RULES, ROUNDS, START_UNITS, UNITS } from "./config";
import { simulateRound, type SimUnit } from "./dispatch";
import { makeOffers, orderByCapital } from "./market";
import { makeScenario } from "./scenario";
import { checkWindow } from "./validate";
import type { Action, FirmState, GameState, Phase, Settings, UnitKind, UnitState, Window } from "./types";

export interface CreateOpts {
  names?: string[];
  startUnits?: UnitKind[][]; // har firma uchun boshlang'ich birliklar (o'quv rejimi)
  startCapital?: number;
  skipDraft?: boolean;
  round?: number; // o'quv rejimi: boshlang'ich raund
}

export type Applied = { ok: true; state: GameState } | { ok: false; error: string };

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export function defaultSettings(n = 2): Settings {
  return { nFirms: n, rounds: 6, planMode: "sequential" };
}

function newFirm(name: string, capital: number): FirmState {
  return { name, capital, draftPassed: false, planPassed: false, submitted: false, ensTotal: 0, blame: 0, profitTotal: 0 };
}

export function createGame(seed: string, settings: Settings = defaultSettings(), o: CreateOpts = {}): GameState {
  const n = settings.nFirms;
  const names = o.names ?? Array.from({ length: n }, (_, i) => `Kompaniya ${i + 1}`);
  const firms = names.slice(0, n).map((nm) => newFirm(nm, o.startCapital ?? RULES.startCapital));
  const st: GameState = {
    v: 1, seed, settings: { ...settings }, round: o.round ?? 1, phase: "draft", firms, units: [], offers: [], draftOrder: [],
    turn: null, actionsInPlan: firms.map(() => 0), result: null, history: [], nextUnitNo: 1,
  };
  const lists = o.startUnits ?? firms.map(() => START_UNITS);
  const maxLen = Math.max(...lists.map((l) => l.length));
  for (let i = 0; i < maxLen; i++) {
    for (let f = 0; f < n; f++) {
      const k = lists[f][i];
      if (k) st.units.push({ id: `${k}-${st.nextUnitNo++}`, kind: k, owner: f, boughtRound: 0, paid: 0, windows: [] });
    }
  }
  enterRound(st, !!o.skipDraft);
  return st;
}

function enterRound(st: GameState, skipDraft: boolean) {
  st.result = null;
  st.actionsInPlan = st.firms.map(() => 0);
  for (const f of st.firms) { f.draftPassed = false; f.planPassed = false; f.submitted = false; }
  for (const u of st.units) u.windows = [];
  if (skipDraft) {
    st.offers = [];
    enterPlan(st);
    return;
  }
  st.phase = "draft";
  st.offers = makeOffers(st.seed, st.round, st.settings.nFirms);
  st.draftOrder = orderByCapital(st.seed, st.round, st.firms, "last");
  st.turn = st.draftOrder[0];
  autoPassDraft(st);
}

function enterPlan(st: GameState) {
  st.phase = "plan";
  for (const f of st.firms) { f.planPassed = false; f.submitted = false; }
  st.draftOrder = orderByCapital(st.seed, st.round, st.firms, "last");
  st.turn = st.settings.planMode === "sequential" ? st.draftOrder[0] : null;
}

/** Sotib olishga puli yetmaydigan firma avtomatik "pass" qiladi. */
function autoPassDraft(st: GameState) {
  const open = st.offers.filter((o) => !o.taken);
  for (let i = 0; i < st.firms.length; i++) {
    const f = st.firms[i];
    if (!f.draftPassed && (open.length === 0 || !open.some((o) => o.price <= f.capital))) f.draftPassed = true;
  }
  if (st.firms.every((f) => f.draftPassed)) { st.turn = null; return; }
  if (st.turn === null || st.firms[st.turn].draftPassed) advanceTurn(st, "draft");
}

function advanceTurn(st: GameState, phase: "draft" | "plan") {
  const order = st.draftOrder;
  const passed = (f: number) => (phase === "draft" ? st.firms[f].draftPassed : st.firms[f].planPassed);
  if (order.every(passed)) { st.turn = null; return; }
  let pos = st.turn === null ? -1 : order.indexOf(st.turn);
  for (let i = 0; i < order.length; i++) {
    pos = (pos + 1) % order.length;
    if (!passed(order[pos])) { st.turn = order[pos]; return; }
  }
  st.turn = null;
}

export function draftComplete(st: GameState): boolean {
  return st.firms.every((f) => f.draftPassed);
}
export function planComplete(st: GameState): boolean {
  return st.firms.every((f) => f.planPassed || f.submitted);
}

export function currentActor(st: GameState): number | null {
  if (st.phase === "draft" || (st.phase === "plan" && st.settings.planMode === "sequential")) return st.turn;
  return null;
}

export function simUnits(st: GameState): SimUnit[] {
  return st.units.map((u) => ({ id: u.id, kind: u.kind, owner: u.owner, windows: u.windows }));
}

export function scenarioOf(st: GameState) {
  return makeScenario(st.seed, st.round, st.settings.rounds, st.settings.nFirms);
}

export function unitsOf(st: GameState, firm: number): UnitState[] {
  return st.units.filter((u) => u.owner === firm);
}

const err = (error: string): Applied => ({ ok: false, error });

export function apply(prev: GameState, a: Action): Applied {
  const st = clone(prev);
  const n = st.settings.nFirms;
  const checkFirm = (f: number) => Number.isInteger(f) && f >= 0 && f < n;

  switch (a.t) {
    case "buy": {
      if (st.phase !== "draft") return err("Hozir bozor fazasi emas");
      if (!checkFirm(a.firm)) return err("Noma'lum kompaniya");
      if (st.turn !== a.firm) return err("Hozir sizning navbatingiz emas");
      const f = st.firms[a.firm];
      const o = st.offers.find((x) => x.id === a.offer);
      if (!o) return err("Bunday taklif yo'q");
      if (o.taken) return err("Bu birlik allaqachon sotib olingan");
      if (f.capital < o.price) return err("Kapital yetarli emas");
      f.capital -= o.price;
      o.taken = true; o.takenBy = a.firm;
      st.units.push({ id: `${o.kind}-${st.nextUnitNo++}`, kind: o.kind, owner: a.firm, boughtRound: st.round, paid: o.price, windows: [] });
      autoPassDraft(st);
      if (st.turn !== null && !st.firms[st.turn].draftPassed) advanceTurn(st, "draft");
      return { ok: true, state: st };
    }
    case "pass": {
      if (!checkFirm(a.firm)) return err("Noma'lum kompaniya");
      if (st.phase === "draft") {
        if (st.turn !== a.firm) return err("Hozir sizning navbatingiz emas");
        st.firms[a.firm].draftPassed = true;
        autoPassDraft(st);
        if (st.turn !== null && st.firms[st.turn].draftPassed) advanceTurn(st, "draft");
        else if (st.turn === a.firm) advanceTurn(st, "draft");
        return { ok: true, state: st };
      }
      if (st.phase === "plan") {
        if (st.settings.planMode === "sequential" && st.turn !== a.firm) return err("Hozir sizning navbatingiz emas");
        st.firms[a.firm].planPassed = true;
        st.firms[a.firm].submitted = true;
        if (st.settings.planMode === "sequential") advanceTurn(st, "plan");
        return { ok: true, state: st };
      }
      return err("Hozir bu amal mumkin emas");
    }
    case "submitPlan": {
      if (st.phase !== "plan") return err("Hozir rejalashtirish fazasi emas");
      if (!checkFirm(a.firm)) return err("Noma'lum kompaniya");
      if (st.settings.planMode === "sequential") return apply(prev, { t: "pass", firm: a.firm });
      st.firms[a.firm].submitted = true;
      st.firms[a.firm].planPassed = true;
      return { ok: true, state: st };
    }
    case "commitWindow":
    case "editWindow": {
      if (st.phase !== "plan") return err("Hozir rejalashtirish fazasi emas");
      if (!checkFirm(a.firm)) return err("Noma'lum kompaniya");
      const f = st.firms[a.firm];
      if (f.planPassed || f.submitted) return err("Reja allaqachon topshirilgan");
      if (st.settings.planMode === "sequential" && st.turn !== a.firm) return err("Hozir sizning navbatingiz emas");
      const u = st.units.find((x) => x.id === a.unit);
      if (!u || u.owner !== a.firm) return err("Bu birlik sizniki emas");
      const spec = UNITS[u.kind];
      if (a.t === "commitWindow") {
        const e = checkWindow(spec, u.windows, a.window);
        if (e) return err(e);
        u.windows.push({ ...a.window });
      } else {
        if (a.index < 0 || a.index >= u.windows.length) return err("Bunday oyna yo'q");
        if (a.window === null) u.windows.splice(a.index, 1);
        else {
          const e = checkWindow(spec, u.windows, a.window, a.index);
          if (e) return err(e);
          u.windows[a.index] = { ...a.window };
        }
      }
      u.windows.sort((x, y) => x.start - y.start);
      st.actionsInPlan[a.firm]++;
      if (st.actionsInPlan[a.firm] >= RULES.maxActionsPerFirm) { f.planPassed = true; f.submitted = true; }
      if (st.settings.planMode === "sequential") advanceTurn(st, "plan");
      return { ok: true, state: st };
    }
    case "revealPlans": {
      if (st.phase !== "plan") return err("Hozir rejalashtirish fazasi emas");
      for (const u of st.units) {
        const ws = a.plans[u.id];
        if (!ws) continue;
        const spec = UNITS[u.kind];
        const acc: Window[] = [];
        for (const w of ws) {
          if (checkWindow(spec, acc, w) === null) acc.push({ ...w });
        }
        acc.sort((x, y) => x.start - y.start);
        u.windows = acc;
      }
      for (const f of st.firms) { f.submitted = true; f.planPassed = true; }
      return { ok: true, state: st };
    }
    case "advancePhase": {
      const force = !!a.force;
      switch (st.phase) {
        case "draft": {
          if (!draftComplete(st) && !force) return err("Bozor hali tugamagan");
          for (const f of st.firms) f.draftPassed = true;
          enterPlan(st);
          return { ok: true, state: st };
        }
        case "plan": {
          if (!planComplete(st) && !force) return err("Hamma kompaniya rejani topshirmagan");
          const sc = scenarioOf(st);
          const res = simulateRound(simUnits(st), sc, n, { real: true, seed: st.seed });
          st.result = res;
          res.firms.forEach((fr, i) => {
            st.firms[i].capital += fr.profit;
            st.firms[i].profitTotal += fr.profit;
            st.firms[i].ensTotal += res.ensTotal;
            st.firms[i].blame += res.ensBlame[i];
          });
          st.history.push({
            round: st.round, profits: res.firms.map((x) => x.profit), ens: res.ensTotal, reliability: res.reliability,
            collapse: res.collapse, avgPrice: res.avgPrice,
          });
          st.phase = "operate"; st.turn = null;
          return { ok: true, state: st };
        }
        case "operate":
          st.phase = "settle";
          return { ok: true, state: st };
        case "settle": {
          if (st.round >= st.settings.rounds || st.settings.tutorial) { st.phase = "final"; st.turn = null; return { ok: true, state: st }; }
          st.round++;
          enterRound(st, false);
          return { ok: true, state: st };
        }
        default:
          return err("O'yin tugagan");
      }
    }
  }
}

/** Action ro'yxatidan holatni qayta tiklash (replay). Xato action'lar e'tiborga olinmaydi. */
export function replay(seed: string, settings: Settings, actions: Action[], o: CreateOpts = {}): GameState {
  let st = createGame(seed, settings, o);
  for (const a of actions) {
    const r = apply(st, a);
    if (r.ok) st = r.state;
  }
  return st;
}

export interface Standing {
  firm: number;
  name: string;
  capital: number;
  ens: number;
  blame: number;
  rank: number;
}

/** G'olib: eng ko'p kapital; teng bo'lsa ENS uchun aybdorligi kam tomon (ENS soatlarida o'chiq turgan quvvat ulushi). */
export function standings(st: GameState): Standing[] {
  const total = st.history.reduce((a, h) => a + h.ens, 0);
  const list = st.firms.map((f, i) => ({ firm: i, name: f.name, capital: f.capital, ens: total, blame: f.blame, rank: 0 }));
  list.sort((a, b) => Math.round(b.capital) - Math.round(a.capital) || a.blame - b.blame || a.firm - b.firm);
  list.forEach((x, i) => (x.rank = i + 1));
  return list;
}

export { ROUNDS };
export type { Phase };
