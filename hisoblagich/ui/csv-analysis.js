// CSV o'qishlarini brauzerning o'zida tahlil qiladi (hech narsa serverga yuborilmaydi).
// DOM'ga bog'liq emas: Worker va testda bir xil.
import { extract, evaluate, emptyState, explain } from '../engine/index.js';

const MIN = 60000;
const HOUR = 3600000;
export const MAX_DAYS = 31;
const RANK = { yellow: 1, red: 2 };

/**
 * @param {object[]} readings  parseCsv().readings (vaqt bo'yicha tartiblangan)
 * @param {{registry?: object[]|null, stepMs?: number}} [options]  registry — egasi belgilagan qurilmalar
 */
export function analyzeReadings(readings, { registry = null, stepMs = 15 * MIN } = {}) {
  if (!readings.length) return null;
  const from = Date.parse(readings.at(-1).ts) - MAX_DAYS * 24 * HOUR;
  const used = readings.filter((r) => Date.parse(r.ts) >= from).map((r) => ({ ...r, meterId: 'csv' }));
  const list = registry?.length ? registry : null;
  const extraction = extract(used, { registry: list, meterId: 'csv' });

  // Serverdagidek vaqt bo'yicha qadamlab baholaymiz: signal qachon paydo bo'lishi ko'rinsin.
  let state = emptyState();
  let result = null;
  const episodes = new Map();
  const step = (now) => {
    result = evaluate(extraction, { now, registry: list, state });
    state = result.state;
    const labels = new Map(result.devices.map((d) => [d.id, d.label]));
    for (const alert of result.alerts) {
      if (!RANK[alert.level]) continue;
      const known = episodes.get(alert.key);
      if (!known || RANK[alert.level] > RANK[known.level]) {
        episodes.set(alert.key, {
          level: alert.level, risk: alert.risk, firstMs: known?.firstMs ?? now, text: explain(alert, labels.get(alert.deviceId)),
        });
      }
    }
  };
  for (let now = extraction.firstMs + stepMs; now < extraction.lastMs; now += stepMs) step(now);
  step(extraction.lastMs);

  return {
    count: used.length,
    skippedOld: readings.length - used.length,
    duplicates: extraction.duplicates,
    firstMs: extraction.firstMs,
    lastMs: extraction.lastMs,
    gaps: extraction.gaps.length,
    intervalS: extraction.intervalS,
    mode: extraction.mode,
    quality: extraction.quality,
    learning: result.learning,
    devices: extraction.quality.nilm || extraction.mode === 'submeter'
      ? result.devices.filter((d) => d.cycles).map((d) => ({ label: d.label, cycles: d.cycles, level: d.level, risk: d.risk }))
      : [],
    episodes: [...episodes.values()].sort((a, b) => a.firstMs - b.firstMs),
  };
}
