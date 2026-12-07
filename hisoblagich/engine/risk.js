// 7-bosqich: xavf bali (0–100) va darajalar. Og'irliklar config.risk da.
import { CONFIG } from './config.js';
import { clamp } from './util.js';

export function levelOf(risk, config = CONFIG) {
  return risk >= config.risk.red ? 'red' : risk >= config.risk.yellow ? 'yellow' : 'green';
}

export const LEVEL_TEXT = { green: 'past', yellow: 'o‘rtacha', red: 'yuqori' };

/** Statistik anomaliya bali. deviations — faqat `anomalous` bo'lganlar. */
export function anomalyRisk({ deviations, daysActive, ageYears }, config = CONFIG) {
  const w = config.risk;
  const strongest = Math.max(...deviations.map((d) => d.change / d.minRel));
  const parts = {
    base: w.anomalyBase,
    magnitude: clamp((strongest - 1) * w.magnitudeMax, 0, w.magnitudeMax),
    persistence: clamp(daysActive * w.persistencePerDay, 0, w.persistenceMax),
    trend: deviations.some((d) => d.trending) ? w.trend : 0,
    multiFeature: deviations.length > 1 ? w.multiFeature : 0,
    age: ageYears != null && ageYears >= w.oldAgeYears ? w.age : 0,
  };
  const risk = Math.round(clamp(Object.values(parts).reduce((s, x) => s + x, 0), 0, 100));
  return { risk, parts };
}

/** Anomaliya yo'q qurilma uchun "past xavf" bali (sariqdan doim past). */
export function quietRisk(deviations, config = CONFIG) {
  const worst = Math.max(0, ...deviations.map((d) => d.change / d.minRel));
  return Math.round(clamp(worst * (config.risk.yellow - 10), 0, config.risk.yellow - 1));
}
