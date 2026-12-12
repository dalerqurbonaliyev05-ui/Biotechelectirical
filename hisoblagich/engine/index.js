// Aniqlash dvigateli: sof modul (DB, tarmoq, brauzer API'siga bog'liq emas).
// Brauzerda (simulyatsiya), serverda (real ma'lumot) va testlarda bir xil ishlaydi.
//
//   extract(readings)            → sikllar, tarmoq hodisalari, soatlik agregatlar
//   evaluate(extraction, {now})  → qurilmalar holati, signallar va keyingi chaqiruv uchun `state`
//   analyze(readings, options)   → ikkalasi birga
//
// `now` va avvalgi `state` tashqaridan beriladi.
import { CONFIG } from './config.js';
import { CATALOG, kindLabel } from './catalog.js';
import { extract } from './extract.js';
import { visibleCycles, groupByDevice, cycleFeatures } from './features.js';
import { buildBaseline, measureDeviation } from './baseline.js';
import { anomalyRisk, quietRisk, levelOf } from './risk.js';
import {
  runDurationRule, unknownLongRunRule, shortCyclingRule, dryRunRule,
  gridRules, phaseRules, looseContactRule, profileRules,
} from './rules.js';
import { DAY, HOUR, iso, round } from './util.js';

export { extract } from './extract.js';
export { explain, DISCLAIMER } from './explain.js';
export { CONFIG, withConfig } from './config.js';
export { CATALOG, SOURCES, HOUSE_FACTS } from './catalog.js';
export { validateReading, cleanReadings, describeQuality } from './clean.js';
export { levelOf, LEVEL_TEXT } from './risk.js';

export const emptyState = () => ({ baselines: {}, active: {}, rBaseline: null });

const featureReason = (d) => ({
  feature: d.feature,
  baseline: round(d.baselineValue),
  current: round(d.currentValue),
  changePct: Math.round(d.change * d.dir * 100),
  samples: d.samples,
  windowHours: d.windowHours,
});

/**
 * @param {ReturnType<typeof extract>} extraction
 * @param {{now?: number, registry?: import('./types.js').Device[], state?: object, config?: object}} [options]
 */
export function evaluate(extraction, { now = extraction.lastMs, registry = null, state = emptyState(), config = CONFIG } = {}) {
  const next = { baselines: { ...state.baselines }, active: {}, rBaseline: state.rBaseline };
  const meterId = extraction.meterId;
  // Ma'lumot to'xtagan bo'lsa, qoidalar oxirgi ma'lumot vaqtidan nariga o'tmaydi.
  const gap = extraction.gaps.find((g) => now > g.fromMs && now < g.toMs);
  const lastSeen = gap?.fromMs ?? extraction.lastMs ?? now;
  const until = Math.min(now, lastSeen + extraction.gapS * 1000);
  const fresh = now - until <= extraction.gapS * 1000;

  const cycles = visibleCycles(extraction.cycles, now);
  const groups = groupByDevice(cycles);
  const ids = new Set([...(registry ?? []).map((d) => d.id), ...groups.keys()]);
  ids.delete('unknown');

  const found = [];
  const devices = [];

  for (const id of ids) {
    const info = registry?.find((d) => d.id === id);
    const own = groups.get(id) ?? [];
    const kind = info?.kind ?? own.at(-1)?.kind ?? 'unknown';
    const entry = CATALOG[kind];
    if (!entry) continue;

    // Ma'lumot tarixi
    const rows = cycleFeatures(own, extraction.quality, config);
    const spanDays = own.length ? (now - own[0].onMs) / DAY : 0;
    const learning = {
      ready: spanDays >= config.baseline.minDays && rows.length >= config.baseline.minCycles,
      days: round(Math.min(spanDays, config.baseline.minDays), 1),
      needDays: config.baseline.minDays,
      cycles: Math.min(rows.length, config.baseline.minCycles),
      needCycles: config.baseline.minCycles,
    };

    // Statistik anomaliya (faqat o'rganib bo'lingach va ma'lumot sifati yetarli bo'lsa)
    const key = `${meterId}:${id}:${entry.alertKind}`;
    const previous = state.active[key];
    let deviations = [];
    if (learning.ready && extraction.quality.deviceStats && entry.monitors.length) {
      // Signal faol paytda baza muzlatiladi, aks holda nosozlik "me'yor"ga aylanib qoladi.
      const baseline = previous && state.baselines[id]
        ? state.baselines[id]
        : buildBaseline(rows, entry.monitors.map((m) => m.feature), now, config);
      next.baselines[id] = baseline;
      deviations = entry.monitors
        .map((m) => measureDeviation(rows, m, baseline[m.feature], now, config))
        .filter(Boolean);
    }
    const bad = deviations.filter((d) => d.anomalous);
    if (bad.length && fresh) {
      const sinceMs = previous?.sinceMs ?? now;
      const daysActive = (now - sinceMs) / DAY;
      const { risk, parts } = anomalyRisk({ deviations: bad, daysActive, ageYears: info?.ageYears }, config);
      const alert = {
        deviceId: id, deviceKind: kind, kind: entry.alertKind, category: 'device', risk,
        // Birinchi fakt — qurilmaning asosiy nosozlik belgisi; signal ishonchliligi shunga teng.
        confidence: entry.facts[0].confidence,
        reason: {
          rule: 'baselineDeviation',
          features: bad.sort((a, b) => b.change / b.minRel - a.change / a.minRel).map(featureReason),
          sinceTs: iso(sinceMs), days: round(daysActive, 1), scoreParts: parts,
        },
      };
      next.active[key] = { sinceMs, lastSeenMs: now, alert };
      found.push(alert);
    } else if (previous && now - previous.lastSeenMs < config.anomaly.holdHours * HOUR) {
      next.active[key] = previous;
      found.push(previous.alert);
    }

    // Qat'iy qoidalar (o'rganish rejimida ham)
    if (fresh) {
      const scKey = `${meterId}:${id}:short_cycling`;
      const short = shortCyclingRule(id, kind, own, until, state.active[scKey]?.sinceMs, config);
      if (short) next.active[scKey] = { sinceMs: Date.parse(short.reason.sinceTs), lastSeenMs: now, alert: short };
      for (const alert of [runDurationRule(id, kind, own, until, config), short, dryRunRule(id, kind, own, until, config)]) {
        if (alert) found.push(alert);
      }
    }

    const last = own.at(-1);
    devices.push({
      id,
      kind,
      label: info?.label ?? kindLabel(kind),
      confirmed: Boolean(info?.confirmed),
      running: Boolean(last && last.offMs == null && fresh),
      cycles: own.length,
      lastPowerW: last ? Math.round(last.fullPowerW ?? last.powerW) : null,
      learning,
      metrics: deviations.map((d) => ({ ...featureReason(d), anomalous: d.anomalous, daily: d.daily })),
      risk: quietRisk(deviations, config),
    });
  }

  if (fresh) {
    const unknown = unknownLongRunRule(groups.get('unknown') ?? [], until, config);
    if (unknown) found.push(unknown);
    found.push(...gridRules(extraction, until, config));
    found.push(...phaseRules(extraction, until, config));
    const loose = looseContactRule(extraction, now, state.rBaseline, config);
    next.rBaseline = loose.baseline;
    if (loose.alert) found.push(loose.alert);
    if (extraction.quality.tier === 'limited') found.push(...profileRules(extraction, now, config));
  }

  const alerts = found.map((a) => ({
    ...a,
    meterId,
    key: `${meterId}:${a.deviceId}:${a.kind}`,
    level: levelOf(a.risk, config),
    at: iso(now),
  })).sort((a, b) => b.risk - a.risk);

  for (const device of devices) {
    device.risk = Math.max(device.risk, ...alerts.filter((a) => a.deviceId === device.id).map((a) => a.risk));
    device.level = levelOf(device.risk, config);
  }

  const dataDays = extraction.firstMs == null ? 0 : (now - extraction.firstMs) / DAY;
  return {
    meterId,
    now: iso(now),
    quality: extraction.quality,
    dataFresh: fresh,
    learning: {
      ready: dataDays >= config.baseline.minDays,
      days: round(Math.min(dataDays, config.baseline.minDays), 1),
      needDays: config.baseline.minDays,
    },
    devices,
    alerts,
    state: next,
  };
}

export function analyze(readings, options = {}) {
  const extraction = extract(readings, options);
  return { ...evaluate(extraction, options), extraction };
}
