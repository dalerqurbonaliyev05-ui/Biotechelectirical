// Sinovlar uchun umumiy yordamchi: simulyatsiya va dvigatelni serverdagidek ketma-ket chaqirish.
import { extract, evaluate, emptyState } from '../../hisoblagich/engine/index.js';
import { simulate } from '../../hisoblagich/sim/simulator.js';
import { SAMPLE_HOUSE } from '../../hisoblagich/sim/house.js';
import { DAY, HOUR } from '../../hisoblagich/engine/util.js';

export { DAY, HOUR };
export const MIN = 60000;
/** Dushanba, 00:00 Toshkent vaqti. */
export const START = Date.parse('2026-06-01T00:00:00+05:00');

export function run({ days = 8, intervalS = 5, seed = 7, house = SAMPLE_HOUSE, faults = [], mode = 'aggregate', registry = house.devices } = {}) {
  const sim = simulate({ startMs: START, endMs: START + days * DAY, intervalS, seed, house, faults, mode });
  const extraction = extract(sim.readings, { registry });
  return { ...sim, extraction, registry };
}

/**
 * `from` dan `to` gacha har `stepMs` da baholaydi, holatni (state) uzatib boradi.
 * @returns {{timeline: {now:number, alerts:object[]}[], last: object, first: (pred) => object|null, all: object[]}}
 */
export function replay({ extraction, registry }, { from = START + HOUR, to = extraction.lastMs, stepMs = HOUR } = {}) {
  let state = emptyState();
  let last = null;
  const timeline = [];
  for (let now = from; now <= to; now += stepMs) {
    last = evaluate(extraction, { now, registry, state });
    state = last.state;
    timeline.push({ now, alerts: last.alerts });
  }
  const all = timeline.flatMap((t) => t.alerts.map((a) => ({ ...a, now: t.now })));
  return { timeline, last, all, first: (predicate) => all.find(predicate) ?? null };
}
