import { BLEND_FACTOR, ROUNDS, RULES, SUMMER, WINTER } from "./config";
import { gauss, streamFor } from "./rng";
import type { Round, Scenario } from "./types";

/** Raund tartib raqami (1..R) -> ROUNDS ro'yxatidagi indeks. Oxirgi raund har doim N-1 raundi. */
export function roundIndex(round: number, total: number): number {
  const L = ROUNDS.length;
  if (round >= total) return L - 1;
  if (total <= L) return total === 1 ? 0 : Math.round(((round - 1) * (L - 1)) / (total - 1));
  return (round - 1) % L;
}

export function baseShape(r: Round): number[] {
  if (r.shape === "winter") return WINTER.slice();
  if (r.shape === "summer") return SUMMER.slice();
  return WINTER.map((w, h) => (BLEND_FACTOR * (w + SUMMER[h])) / 2);
}

function ar1(n: number, phi: number, sigma: number, z: () => number): number[] {
  const out: number[] = [];
  let x = sigma * z();
  const inno = Math.sqrt(1 - phi * phi) * sigma;
  for (let i = 0; i < n; i++) {
    out.push(x);
    x = phi * x + inno * z();
  }
  return out;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Raund sharoiti: seed + raund raqamidan deterministik (o'yinchilar harakatiga bog'liq emas). */
export function makeScenario(seed: string, round: number, total: number, nFirms: number): Scenario {
  const info = ROUNDS[roundIndex(round, total)];
  const scale = nFirms * RULES.demandPerFirm;
  const growth = round > ROUNDS.length ? 1 + 0.03 * Math.floor((round - 1) / ROUNDS.length) : 1;
  const shape = baseShape(info);
  const demandF = shape.map((s, h) => {
    let v = s * info.peak * scale * growth;
    if (info.heat && h >= info.heat.from && h < info.heat.to) v *= 1 + info.heat.boost;
    return round2(v);
  });

  const rd = streamFor(seed, "scn", round, "dem");
  const zd = () => gauss(rd);
  const eps = ar1(24, RULES.demandAr, RULES.demandSigma, zd);
  const demandR = demandF.map((v, h) => round2(v * (1 + eps[h])));
  const sigmaDemand = demandF.map((v) => round2(v * RULES.demandSigma));

  // Quyosh
  const sunF: number[] = [];
  for (let h = 0; h < 24; h++) {
    const x = (h + 0.5 - info.sunrise) / (info.sunset - info.sunrise);
    sunF.push(x <= 0 || x >= 1 ? 0 : Math.pow(Math.sin(Math.PI * x), 1.2) * info.solarPeak);
  }
  const rs = streamFor(seed, "scn", round, "sun");
  const cloud = ar1(24, 0.85, RULES.sunCloudSigma, () => gauss(rs));
  const sunR = sunF.map((f, h) => (f === 0 ? 0 : Math.min(1, f * Math.min(1.08, Math.max(0.05, 1 + RULES.sunCloudMean + cloud[h])))));
  const sigmaSun = sunF.map((f) => round2(f * RULES.sunCloudSigma));

  // Shamol
  const rw = streamFor(seed, "scn", round, "wind");
  const slow = ar1(24, 0.9, 0.15, () => gauss(rw));
  const windF = slow.map((n) => Math.min(0.95, Math.max(0.03, info.wind + n)));
  const err = ar1(24, 0.8, RULES.windSigma, () => gauss(rw));
  const windR = windF.map((f, h) => Math.min(1, Math.max(0, f + err[h])));
  const sigmaWind = windF.map(() => RULES.windSigma);

  return {
    round,
    name: info.name,
    info,
    demandF,
    demandR,
    sunF: sunF.map((v) => round2(v)),
    sunR: sunR.map((v) => round2(v)),
    windF: windF.map((v) => round2(v)),
    windR: windR.map((v) => round2(v)),
    sigmaDemand,
    sigmaSun,
    sigmaWind,
    hydroMWhFactor: info.hydro,
    n1: !!info.n1,
  };
}

/** Prognoz noaniqligi bo'yicha tasodifiy "real" variant (AI uchun senariylar). Seed alohida. */
export function sampleScenario(base: Scenario, seed: string, k: number): Scenario {
  const rd = streamFor(seed, "mc", k);
  const z = () => gauss(rd);
  const eps = ar1(24, RULES.demandAr, RULES.demandSigma, z);
  const cloud = ar1(24, 0.85, RULES.sunCloudSigma, z);
  const werr = ar1(24, 0.8, RULES.windSigma, z);
  return {
    ...base,
    demandR: base.demandF.map((v, h) => v * (1 + eps[h])),
    sunR: base.sunF.map((f, h) => (f === 0 ? 0 : Math.min(1, f * Math.min(1.08, Math.max(0.05, 1 + RULES.sunCloudMean + cloud[h]))))),
    windR: base.windF.map((f, h) => Math.min(1, Math.max(0, f + werr[h]))),
  };
}
