// Taxta uchun ma'lumot adapteri: RoundResult (haqiqiy) yoki oldindan ko'rish (prognoz) -> bir xil shakl.
import { UNITS } from "../engine/config";
import { scenarioOf, simUnits } from "../engine/game";
import { simulateRound } from "../engine/dispatch";
import type { GameState, RoundResult, UnitKind } from "../engine/types";
import { KIND_RANK } from "./theme";

export interface BoardUnit {
  id: string;
  kind: UnitKind;
  owner: number;
  out: number[];
  charge: number[];
}
export interface BoardData {
  demandF: number[];
  demandR: number[] | null;
  units: BoardUnit[];
  ens: number[];
  surplus: number[];
  curtail: number[];
  price: number[];
  /** haqiqiy (true) yoki prognoz (false) */
  real: boolean;
  /** Prognoz ishonch oralig'i yarmi (MVt) — faqat prognoz-muhandis rolida ko'rinadi */
  band: number[] | null;
}

export function sortUnits<T extends { kind: UnitKind; id: string }>(us: T[]): T[] {
  return [...us].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.id.localeCompare(b.id));
}

export function fromResult(st: GameState, res: RoundResult): BoardData {
  const sc = scenarioOf(st);
  return {
    demandF: res.hours.map((h) => h.demandF),
    demandR: res.hours.map((h) => h.demand),
    units: sortUnits(Object.values(res.units).map((u) => ({ id: u.id, kind: u.kind, owner: u.owner, out: u.out, charge: u.charge }))),
    ens: res.hours.map((h) => h.ens),
    surplus: res.hours.map((h) => h.surplus),
    curtail: res.hours.map((h) => h.curtail),
    price: res.hours.map((h) => h.price),
    real: true,
    band: sc.sigmaDemand,
  };
}

/** Rejalashtirish paytidagi ko'rinish: prognoz bo'yicha, avariyasiz. `only` — faqat shu firmalar birliklari. */
export function previewResult(st: GameState, only?: number[]): RoundResult {
  const sc = scenarioOf(st);
  let us = simUnits(st);
  if (only) us = us.filter((u) => only.includes(u.owner));
  return simulateRound(us, sc, st.settings.nFirms, { real: false, seed: st.seed, outages: [], noN1: true });
}

export function fromPreview(st: GameState, res: RoundResult, showBand: boolean): BoardData {
  const sc = scenarioOf(st);
  const d = fromResult(st, res);
  return { ...d, demandR: null, real: false, band: showBand ? sc.sigmaDemand.map((v) => v * 1.64) : null };
}

export function maxY(d: BoardData): number {
  const peak = Math.max(...d.demandF, ...(d.demandR ?? [0]));
  const capTotal = d.units.reduce((a, u) => a + UNITS[u.kind].cap, 0);
  const top = Math.max(peak * 1.18, Math.min(capTotal * 1.02, peak * 1.4));
  return Math.ceil(top / 20) * 20;
}
