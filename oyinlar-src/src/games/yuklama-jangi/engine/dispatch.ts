import { RULES, UNITS } from "./config";
import { covers } from "./validate";
import { streamFor } from "./rng";
import type {
  FirmResult, GameEvent, HourResult, LimitFlag, RoundResult, Scenario, UnitKind, UnitResult, UnitSpec, Window,
} from "./types";

export interface SimUnit {
  id: string;
  kind: UnitKind;
  owner: number;
  windows: Window[];
}

export interface Outage {
  unit: string;
  start: number;
  dur: number;
}

export interface SimOptions {
  /** true: haqiqiy talab/ob-havo; false: prognoz */
  real: boolean;
  seed: string;
  /** Avariyalar: berilmasa seed bo'yicha tashlanadi; [] — avariyasiz */
  outages?: Outage[];
  /** Rejalashtirishda ko'rsatiladigan nolga tenglashtirilgan o'zgarishlarni o'chirish uchun */
  noN1?: boolean;
}

const EPS = 1e-9;

export const isThermal = (s: UnitSpec) => s.cls === "thermal";

export function scheduledHours(u: SimUnit): number[] {
  const hs: number[] = [];
  for (let h = 0; h < 24; h++) if (u.windows.some((w) => w.mode === "run" && covers(w, h))) hs.push(h);
  return hs;
}

/** Issiqlik birliklari uchun tasodifiy avariya (seed + raund + birlik id), rejaga qarab soati tanlanadi. */
export function rollOutages(seed: string, round: number, units: SimUnit[]): Outage[] {
  const out: Outage[] = [];
  for (const u of units) {
    if (UNITS[u.kind].cls !== "thermal") continue;
    const r = streamFor(seed, "outage", round, u.id);
    const a = r();
    const b = r();
    const c = r();
    const hs = scheduledHours(u);
    if (hs.length === 0 || a >= RULES.outageProb) continue;
    const start = hs[Math.floor(b * hs.length)];
    const dur = RULES.outageMin + Math.floor(c * (RULES.outageMax - RULES.outageMin + 1));
    out.push({ unit: u.id, start, dur });
  }
  return out;
}

/**
 * N-1: 18:00 da ishlayotgan (oynasi bor) eng katta birlik. Quvvati teng birliklar orasida tanlov
 * seed + raund bo'yicha deterministik tasodifiy (aks holda har doim birinchi firma jabr ko'rardi).
 */
export function pickN1(units: SimUnit[], seed = "", round = 0): string | null {
  let top: SimUnit[] = [];
  let topCap = -1;
  for (const u of units) {
    const s = UNITS[u.kind];
    if (s.cls === "renewable") continue;
    const mode = s.cls === "storage" ? "discharge" : "run";
    if (!u.windows.some((w) => w.mode === mode && covers(w, RULES.n1Hour))) continue;
    if (s.cap > topCap) { topCap = s.cap; top = [u]; } else if (s.cap === topCap) top.push(u);
  }
  if (top.length === 0) return null;
  if (top.length === 1) return top[0].id;
  const r = streamFor(seed, "n1", round);
  return top[Math.floor(r() * top.length)].id;
}

interface RT {
  u: SimUnit;
  spec: UnitSpec;
  idx: number;
  prev: number;
  running: boolean;
  hydroLeft: number;
  soc: number;
  res: UnitResult;
  outMask: boolean[];
  tripMask: boolean[];
}

interface Flex {
  rt: RT;
  lo: number;
  hi: number;
  limit: LimitFlag;
  started: boolean;
  mc: number;
}

function emptyUnitResult(u: SimUnit): UnitResult {
  const z = () => new Array<number>(24).fill(0);
  return {
    id: u.id, kind: u.kind, owner: u.owner,
    out: z(), charge: z(), limit: new Array<LimitFlag>(24).fill(""), headroom: z(),
    committed: new Array<boolean>(24).fill(false), started: new Array<boolean>(24).fill(false),
    energy: 0, chargeEnergy: 0, revenue: 0, varCost: 0, startCost: 0, starts: 0, fixed: UNITS[u.kind].fixed,
    chargeCost: 0, surplusPenalty: 0, curtailed: 0, loadFactor: 0, net: 0, outage: null, tripped: null,
  };
}

export function simulateRound(units: SimUnit[], sc: Scenario, nFirms: number, opt: SimOptions): RoundResult {
  const demand = opt.real ? sc.demandR : sc.demandF;
  const sunP = opt.real ? sc.sunR : sc.sunF;
  const windP = opt.real ? sc.windR : sc.windF;
  const etaSide = Math.sqrt(RULES.roundEff);
  const events: GameEvent[] = [];
  const outages = opt.outages ?? rollOutages(opt.seed, sc.round, units);

  const rts: RT[] = units.map((u, idx) => {
    const spec = UNITS[u.kind];
    const res = emptyUnitResult(u);
    return {
      u, spec, idx, prev: 0, running: false,
      hydroLeft: spec.cls === "hydro" ? spec.cap * (spec.hydroHours ?? 8) * sc.hydroMWhFactor : 0,
      soc: spec.cls === "storage" ? (spec.energyMWh ?? 80) * RULES.bessInitSoc : 0,
      res, outMask: new Array<boolean>(24).fill(false), tripMask: new Array<boolean>(24).fill(false),
    };
  });
  const byId = new Map(rts.map((r) => [r.u.id, r]));

  for (const o of outages) {
    const rt = byId.get(o.unit);
    if (!rt) continue;
    for (let h = o.start; h < Math.min(24, o.start + o.dur); h++) rt.outMask[h] = true;
    rt.res.outage = { start: o.start, dur: Math.min(o.dur, 24 - o.start) };
    events.push({ hour: o.start, kind: "outage", unit: o.unit, text: `${rt.spec.short} (${o.unit}) avariyadan uzildi: ${o.dur} soat` });
  }
  if (sc.n1 && !opt.noN1) {
    const id = pickN1(units, opt.seed, sc.round);
    if (id) {
      const rt = byId.get(id)!;
      for (let h = RULES.n1Hour; h < Math.min(24, RULES.n1Hour + RULES.n1Dur); h++) rt.tripMask[h] = true;
      rt.res.tripped = { start: RULES.n1Hour, dur: RULES.n1Dur };
      events.push({ hour: RULES.n1Hour, kind: "n1", unit: id, text: `N-1 sinovi: eng katta ishlayotgan birlik — ${rt.spec.short} (${id}) ${RULES.n1Hour}:00 da ${RULES.n1Dur} soatga uzildi` });
    }
  }

  const hours: HourResult[] = [];
  const firmSurplus = new Array<number>(nFirms).fill(0);
  let ensTotal = 0;
  let demandEnergy = 0;
  let priceDemandSum = 0;

  for (let h = 0; h < 24; h++) {
    const D = demand[h];
    const flex: Flex[] = [];
    const renew: { rt: RT; avail: number }[] = [];
    const dis: { rt: RT; hi: number }[] = [];
    const chg: { rt: RT; req: number }[] = [];

    for (const rt of rts) {
      const { spec, u, res } = rt;
      if (spec.cls === "thermal" || spec.cls === "hydro") {
        const committed = u.windows.some((w) => w.mode === "run" && covers(w, h));
        res.committed[h] = committed;
        const failed = rt.outMask[h] || rt.tripMask[h];
        if (!committed) {
          rt.running = false; rt.prev = 0;
          continue;
        }
        if (failed) {
          rt.running = false; rt.prev = 0;
          res.limit[h] = rt.tripMask[h] ? "trip" : "outage";
          continue;
        }
        const min = spec.cls === "thermal" ? spec.cap * spec.minFrac : 0;
        let lo: number, hi: number, limit: LimitFlag = "";
        let started = false;
        if (rt.running) {
          lo = Math.max(min, rt.prev - spec.ramp);
          hi = Math.min(spec.cap, rt.prev + spec.ramp);
          if (hi < spec.cap - EPS) limit = "ramp";
        } else {
          started = true;
          lo = min;
          hi = Math.min(spec.cap, Math.max(min, min + spec.ramp));
          if (hi < spec.cap - EPS) limit = "ramp";
        }
        if (spec.cls === "hydro") {
          if (hi > rt.hydroLeft) { hi = rt.hydroLeft; limit = "energy"; }
          if (lo > hi) lo = hi;
          if (hi <= EPS) { res.limit[h] = "energy"; rt.running = false; rt.prev = 0; continue; }
        }
        flex.push({ rt, lo, hi, limit, started, mc: spec.mc });
      } else if (spec.cls === "renewable") {
        const curtailed = u.windows.some((w) => w.mode === "curtail" && covers(w, h));
        const p = spec.kind === "sun" ? sunP[h] : windP[h];
        const avail = curtailed ? 0 : spec.cap * p;
        res.committed[h] = !curtailed;
        if (curtailed) res.limit[h] = "min";
        if (avail > EPS) renew.push({ rt, avail });
        else res.headroom[h] = 0;
      } else {
        // storage
        const cw = u.windows.some((w) => w.mode === "charge" && covers(w, h));
        const dw = u.windows.some((w) => w.mode === "discharge" && covers(w, h));
        res.committed[h] = cw || dw;
        const E = spec.energyMWh ?? 80;
        if (dw) {
          const hi = Math.min(spec.cap, rt.soc * etaSide);
          if (hi > EPS) dis.push({ rt, hi });
          else res.limit[h] = "soc";
        } else if (cw) {
          const req = Math.min(spec.cap, (E - rt.soc) / etaSide);
          if (req > EPS) chg.push({ rt, req });
          else res.limit[h] = "soc";
        }
      }
    }

    const R = renew.reduce((a, r) => a + r.avail, 0);
    const totalMax = R + flex.reduce((a, f) => a + f.hi, 0) + dis.reduce((a, d) => a + d.hi, 0);
    const ens = Math.max(0, D - totalMax);
    let spare = Math.max(0, totalMax - D);
    let charge = 0;
    const chargeBy = new Map<string, number>();
    for (const c of chg) {
      const q = Math.min(c.req, spare);
      if (q > EPS) { chargeBy.set(c.rt.u.id, q); spare -= q; charge += q; }
    }
    const Dtot = D + charge;

    const mustRun = flex.reduce((a, f) => a + f.lo, 0);
    const supply0 = mustRun + R;
    const outBy = new Map<string, number>();
    let price = 0;
    let curtail = 0;
    let surplus = 0;
    let marginal: string | null = null;
    const renewOut = new Map<string, number>();

    if (supply0 >= Dtot - EPS) {
      const excess = Math.max(0, supply0 - Dtot);
      curtail = Math.min(excess, R);
      surplus = excess - curtail;
      const keep = R > 0 ? (R - curtail) / R : 0;
      for (const r of renew) renewOut.set(r.rt.u.id, r.avail * keep);
      for (const f of flex) outBy.set(f.rt.u.id, f.lo);
      price = 0;
      if (curtail > EPS) marginal = renew[0]?.rt.u.id ?? null;
    } else {
      let resid = Dtot - supply0;
      for (const r of renew) renewOut.set(r.rt.u.id, r.avail);
      const items: { id: string; lo: number; hi: number; mc: number; idx: number; kind: "f" | "d" }[] = [];
      for (const f of flex) items.push({ id: f.rt.u.id, lo: f.lo, hi: f.hi, mc: f.mc, idx: f.rt.idx, kind: "f" });
      for (const d of dis) items.push({ id: d.rt.u.id, lo: 0, hi: d.hi, mc: d.rt.spec.mc, idx: d.rt.idx, kind: "d" });
      items.sort((a, b) => a.mc - b.mc || a.idx - b.idx);
      let marg: { id: string; mc: number } | null = null;
      // Bir xil MC li birliklar yukni xonalariga mutanosib bo'lishadi (o'rin tartibi ustunlik bermaydi).
      for (let i = 0; i < items.length; ) {
        let j = i;
        while (j < items.length && Math.abs(items[j].mc - items[i].mc) < EPS) j++;
        const grp = items.slice(i, j);
        const roomSum = grp.reduce((a, it) => a + (it.hi - it.lo), 0);
        const incTot = Math.min(roomSum, resid);
        for (const it of grp) {
          const inc = roomSum > EPS ? (incTot * (it.hi - it.lo)) / roomSum : 0;
          outBy.set(it.id, it.lo + Math.max(0, inc));
        }
        if (incTot > EPS) marg = { id: grp[grp.length - 1].id, mc: grp[0].mc };
        resid -= incTot;
        i = j;
      }
      marginal = marg ? marg.id : null;
      price = ens > EPS ? RULES.priceCap : marg ? marg.mc : 0;
    }

    // Natijalarni yozish
    let gen = 0;
    let surplusBase = 0;
    for (const f of flex) surplusBase += outBy.get(f.rt.u.id) ?? 0;
    for (const rt of rts) {
      const { spec, res } = rt;
      let out = 0;
      if (spec.cls === "renewable") {
        out = renewOut.get(rt.u.id) ?? 0;
        const availRaw = spec.cap * (spec.kind === "sun" ? sunP[h] : windP[h]);
        res.curtailed += Math.max(0, availRaw - out);
        res.headroom[h] = 0;
        if (res.limit[h] !== "min" && availRaw - out > 1e-6) res.limit[h] = "min";
      } else if (spec.cls === "storage") {
        out = outBy.get(rt.u.id) ?? 0;
        const q = chargeBy.get(rt.u.id) ?? 0;
        res.charge[h] = q;
        res.chargeEnergy += q;
        rt.soc = rt.soc + q * etaSide - out / etaSide;
        if (rt.soc < 1e-9) rt.soc = 0;
        res.chargeCost += q * price;
        const d = dis.find((x) => x.rt === rt);
        if (d) res.headroom[h] = Math.max(0, d.hi - out);
      } else {
        const f = flex.find((x) => x.rt === rt);
        if (f) {
          out = outBy.get(rt.u.id) ?? 0;
          res.limit[h] = f.limit;
          res.started[h] = f.started;
          if (f.started) { res.startCost += spec.startCost; res.starts++; }
          res.headroom[h] = Math.max(0, f.hi - out);
          if (spec.cls === "hydro") rt.hydroLeft = Math.max(0, rt.hydroLeft - out);
          rt.running = out > EPS || spec.cls === "thermal";
          rt.prev = out;
        }
      }
      res.out[h] = out;
      res.energy += out;
      res.revenue += price * out;
      res.varCost += spec.mc * out;
      gen += out;
    }
    if (surplus > EPS && surplusBase > EPS) {
      for (const f of flex) {
        const share = (outBy.get(f.rt.u.id) ?? 0) / surplusBase;
        const pen = surplus * RULES.surplusPenalty * share;
        f.rt.res.surplusPenalty += pen;
        firmSurplus[f.rt.u.owner] += pen;
      }
    }
    ensTotal += ens;
    demandEnergy += D;
    priceDemandSum += price * D;
    hours.push({ demand: D, demandF: sc.demandF[h], price, ens, surplus, curtail, charge, gen, marginal });
  }

  const firms: FirmResult[] = [];
  for (let f = 0; f < nFirms; f++) firms.push({ revenue: 0, varCost: 0, startCost: 0, fixed: 0, chargeCost: 0, surplusPenalty: 0, ensShare: (RULES.voll * ensTotal) / nFirms, profitRaw: 0, profit: 0 });
  const unitsRes: Record<string, UnitResult> = {};
  for (const rt of rts) {
    const r = rt.res;
    r.loadFactor = r.energy / (rt.spec.cap * 24);
    r.net = r.revenue - r.varCost - r.startCost - r.fixed - r.chargeCost - r.surplusPenalty;
    unitsRes[rt.u.id] = r;
    const F = firms[rt.u.owner];
    F.revenue += r.revenue; F.varCost += r.varCost; F.startCost += r.startCost; F.fixed += r.fixed;
    F.chargeCost += r.chargeCost; F.surplusPenalty += r.surplusPenalty;
  }
  const collapse = RULES.collapseOn && demandEnergy > 0 && ensTotal > RULES.collapseShare * demandEnergy;
  for (const F of firms) {
    F.profitRaw = F.revenue - F.varCost - F.startCost - F.fixed - F.chargeCost - F.surplusPenalty - F.ensShare;
    F.profit = collapse && F.profitRaw > 0 ? F.profitRaw * RULES.collapseProfitFactor : F.profitRaw;
  }
  events.sort((a, b) => a.hour - b.hour);
  const ensBlame = new Array<number>(nFirms).fill(0);
  for (let h = 0; h < 24; h++) {
    const e = hours[h].ens;
    if (e <= EPS) continue;
    const idle = new Array<number>(nFirms).fill(0);
    for (const rt of rts) {
      if (rt.spec.cls === "renewable") continue;
      if (!rt.res.committed[h]) idle[rt.u.owner] += rt.spec.cap;
    }
    const sum = idle.reduce((a, b) => a + b, 0);
    for (let f = 0; f < nFirms; f++) ensBlame[f] += sum > 0 ? (e * idle[f]) / sum : e / nFirms;
  }
  return {
    hours, units: unitsRes, firms, ensTotal, demandEnergy,
    reliability: demandEnergy > 0 ? (1 - ensTotal / demandEnergy) * 100 : 100,
    collapse, avgPrice: demandEnergy > 0 ? priceDemandSum / demandEnergy : 0, events, ensBlame,
  };
}
