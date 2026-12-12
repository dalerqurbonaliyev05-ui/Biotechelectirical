import { RULES, UNITS, UNIT_ORDER } from "./config";
import { shuffled, streamFor } from "./rng";
import type { FirmState, Offer, UnitKind } from "./types";

/** Bozor (draft): seed + raund bo'yicha deterministik takliflar. */
export function makeOffers(seed: string, round: number, nFirms: number): Offer[] {
  const r = streamFor(seed, "offers", round);
  const n = RULES.offerCount(nFirms);
  const kinds: UnitKind[] = [];
  const counts: Partial<Record<UnitKind, number>> = {};
  let guard = 0;
  while (kinds.length < n && guard++ < 500) {
    const pool = UNIT_ORDER.filter((k) => k !== "aes" || (round >= RULES.aesFromRound && nFirms >= 3));
    const total = pool.reduce((a, k) => a + RULES.offerWeights[k], 0);
    let x = r() * total;
    let pick = pool[0];
    for (const k of pool) {
      x -= RULES.offerWeights[k];
      if (x <= 0) { pick = k; break; }
    }
    if ((counts[pick] ?? 0) >= 2) continue;
    counts[pick] = (counts[pick] ?? 0) + 1;
    kinds.push(pick);
  }
  return kinds.map((kind, i) => {
    const jitter = 1 + (r() * 2 - 1) * RULES.priceJitter;
    return { id: `o${round}-${i + 1}-${kind}`, kind, price: Math.round((UNITS[kind].buyPrice * jitter) / 10) * 10, taken: false };
  });
}

/** Navbat: kapitali kam tomon birinchi (catch-up); teng bo'lsa seed + raund bo'yicha aralashtirilgan tartib. */
export function orderByCapital(seed: string, round: number, firms: FirmState[], rich: "first" | "last" = "last"): number[] {
  const perm = shuffled(firms.map((_, i) => i), streamFor(seed, "order", round));
  const rank = new Map(perm.map((f, i) => [f, i]));
  const idx = firms.map((_, i) => i);
  idx.sort((a, b) => {
    const d = Math.round(firms[a].capital) - Math.round(firms[b].capital);
    if (d !== 0) return rich === "last" ? d : -d;
    return (rank.get(a) ?? 0) - (rank.get(b) ?? 0);
  });
  return idx;
}
