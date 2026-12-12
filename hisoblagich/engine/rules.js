// 6 va 9-bosqich: qat'iy xavfsizlik, tarmoq va profil qoidalari.
// Ular o'rganish rejimida ham ishlaydi. Har bir natijada `reason` bor — sababsiz signal yo'q.
import { CONFIG } from './config.js';
import { CATALOG } from './catalog.js';
import { sessions } from './features.js';
import { DAY, HOUR, median, mad, localHour, iso, round } from './util.js';

const minutes = (ms) => ms / 60000;

/**
 * Uzluksiz ishlash. Chegaraning 80 % ida — "ehtiyot", oshganda — qizil.
 * `until` — ma'lumot bor oxirgi vaqt: ma'lumot to'xtasa, "ishlayapti" deb da'vo qilinmaydi.
 */
export function runDurationRule(deviceId, kind, cycles, until, config = CONFIG) {
  const entry = CATALOG[kind];
  const limit = entry?.limits.maxContinuousRunMin;
  if (!limit) return null;
  const gap = entry.limits.sessionGapS;
  // Faol seanslarning eng avval boshlangani olinadi.
  const last = sessions(cycles, gap).find((s) => s.endMs == null || (gap > 0 && until - s.endMs <= gap * 1000));
  if (!last) return null;
  const running = minutes((last.endMs ?? until) - last.startMs);
  if (running < limit * config.rules.warnAtFraction) return null;
  const over = running >= limit;
  return {
    deviceId, deviceKind: kind,
    kind: over ? 'run_too_long' : 'run_warning',
    category: 'safety',
    risk: over ? config.rules.runOverRisk : config.rules.runWarnRisk,
    confidence: 'heuristic',
    reason: {
      rule: 'maxContinuousRunMin',
      currentMin: Math.round(running),
      limitMin: limit,
      sinceTs: iso(last.startMs),
    },
  };
}

export function unknownLongRunRule(cycles, until, config = CONFIG) {
  const limit = CATALOG.heater.limits.maxContinuousRunMin;
  const open = cycles.find((c) => c.offMs == null && c.powerW >= 900 && minutes(until - c.onMs) >= limit);
  if (!open) return null;
  return {
    deviceId: 'unknown', deviceKind: 'unknown', kind: 'run_too_long', category: 'safety',
    risk: config.rules.runWarnRisk, confidence: 'heuristic',
    reason: {
      rule: 'unknownHeavyLoad', currentMin: Math.round(minutes(until - open.onMs)), limitMin: limit,
      powerW: Math.round(open.powerW), sinceTs: iso(open.onMs),
    },
  };
}

export function shortCyclingRule(deviceId, kind, cycles, until, activeSinceMs, config = CONFIG) {
  const limits = CATALOG[kind]?.limits;
  if (!limits?.maxStartsPerHour) return null;
  const lastHour = cycles.filter((c) => c.onMs > until - HOUR && c.onMs <= until);
  if (lastHour.length < limits.maxStartsPerHour) return null;
  const durations = lastHour.filter((c) => c.offMs != null).map((c) => (c.offMs - c.onMs) / 1000);
  const typical = median(durations);
  if (typical == null || typical > limits.shortOnS) return null;
  const since = activeSinceMs ?? lastHour[0].onMs;
  const severe =
    lastHour.length >= limits.maxStartsPerHour * config.rules.shortCycleRedFactor ||
    until - since >= config.rules.shortCycleRedAfterH * HOUR;
  return {
    deviceId, deviceKind: kind, kind: 'short_cycling', category: 'device',
    risk: severe ? config.risk.red + 5 : config.rules.shortCycleRisk,
    confidence: CATALOG[kind].facts[0].confidence,
    reason: {
      rule: 'maxStartsPerHour',
      startsLastHour: lastHour.length,
      limit: limits.maxStartsPerHour,
      typicalOnS: Math.round(typical),
      sinceTs: iso(since),
    },
  };
}

export function dryRunRule(deviceId, kind, cycles, until, config = CONFIG) {
  if (kind !== 'pump') return null;
  const r = config.rules;
  const hit = [...cycles].reverse().find((c) =>
    c.loadDropRel >= r.dryRunMinDrop &&
    (c.offMs ?? until) >= until - 30 * 60000 &&
    minutes((c.offMs ?? until) - c.onMs) >= r.dryRunMinMin);
  if (!hit) return null;
  return {
    deviceId, deviceKind: kind, kind: 'dry_run', category: 'safety',
    risk: r.dryRunRisk, confidence: CATALOG[kind].facts[0].confidence,
    reason: {
      rule: 'loadDrop',
      dropPct: Math.round(hit.loadDropRel * 100),
      currentMin: Math.round(minutes((hit.offMs ?? until) - hit.onMs)),
      sinceTs: iso(hit.onMs),
    },
  };
}

/** Tarmoq sifati: bu qurilma aybi emas. */
export function gridRules(extraction, until, config = CONFIG) {
  const g = config.grid;
  const out = [];
  const check = (events, kind, unit) => {
    const event = [...events].reverse().find((e) => e.startMs <= until); // findLast iOS 15 da yo'q
    if (!event) return;
    const end = Math.min(event.endMs, until);
    const lasted = minutes(end - event.startMs);
    if (lasted < g.sustainedMin || until - end > 15 * 60000) return;
    const severe = (event.severeFromMs != null && event.severeFromMs <= until) || lasted >= g.severeAfterMin;
    out.push({
      deviceId: 'grid', deviceKind: 'grid', kind: `${kind}_${event.dir}`, category: 'grid',
      risk: severe ? config.rules.gridSevereRisk : config.rules.gridRisk,
      confidence: 'documented',
      reason: {
        rule: 'gridLimits', extreme: round(event.extreme, 1), unit,
        currentMin: Math.round(lasted), sinceTs: iso(event.startMs),
        ongoing: until - end <= extraction.gapS * 1000,
        ...(event.phase ? { phase: event.phase } : {}),
      },
    });
  };
  check(extraction.voltageEvents, 'voltage', 'V');
  check(extraction.freqEvents, 'frequency', 'Hz');
  return out;
}

/** Uch fazali kirish: faza yo'qolishi va kuchlanish nosimmetriyasi (uch fazali motorlar uchun xavfli). */
export function phaseRules(extraction, until, config = CONFIG) {
  const g = config.grid;
  const out = [];
  const check = (events, kind, minMin, severe) => {
    const event = [...(events ?? [])].reverse().find((e) => e.startMs <= until);
    if (!event) return;
    const end = Math.min(event.endMs, until);
    const lasted = minutes(end - event.startMs);
    if (lasted < minMin || until - end > 15 * 60000) return;
    out.push({
      deviceId: 'grid', deviceKind: 'grid', kind, category: 'grid',
      risk: severe(event, lasted) ? config.rules.gridSevereRisk : config.rules.gridRisk,
      confidence: 'heuristic',
      reason: {
        rule: 'phaseLimits', unit: kind === 'phase_loss' ? 'V' : '%',
        ...(event.phase ? { phase: event.phase } : {}),
        ...(event.extreme != null ? { extreme: round(event.extreme, 1) } : {}),
        currentMin: Math.round(lasted), sinceTs: iso(event.startMs),
        ongoing: until - end <= extraction.gapS * 1000,
      },
    });
  };
  // Faza yo'qolishi har doim jiddiy: motor ikki fazada qiziydi.
  check(extraction.phaseLossEvents, 'phase_loss', g.phaseLossMin, () => true);
  check(extraction.phaseImbalanceEvents, 'phase_imbalance', g.sustainedMin,
    (e, lasted) => (e.severeFromMs != null && e.severeFromMs <= until) || lasted >= g.severeAfterMin);
  return out;
}

/** GIPOTEZA: kirish zanjiri qarshiligining o'sishi (bo'sh kontakt). */
export function looseContactRule(extraction, now, stored, config = CONFIG) {
  const r = config.rules.looseContact;
  const seen = extraction.rSamples.filter((s) => s.ms <= now);
  const recent = seen.filter((s) => s.ms > now - r.recentH * HOUR).map((s) => s.ohm);
  if (recent.length < r.minEvents) return { alert: null, baseline: stored };
  const old = seen
    .filter((s) => s.ms <= now - (r.recentH + config.baseline.guardHours) * HOUR && s.ms > now - config.baseline.windowDays * DAY)
    .map((s) => s.ohm);
  const baseline = stored ?? (old.length >= r.minEvents * 2 ? median(old) : null);
  if (baseline == null) return { alert: null, baseline: null };
  const base = Math.max(baseline, 0.1);
  const current = median(recent);
  const delta = current - base;
  if (current / base < r.warnRatio || delta < r.warnDeltaOhm) return { alert: null, baseline: null };
  const severe = current / base >= r.redRatio && delta >= r.redDeltaOhm;
  return {
    baseline,
    alert: {
      deviceId: 'house', deviceKind: 'house', kind: 'loose_contact', category: 'safety',
      risk: severe ? r.redRisk : r.risk,
      confidence: 'heuristic',
      reason: {
        rule: 'rEstGrowth', hypothesis: true,
        baselineOhm: round(base), currentOhm: round(current),
        changePct: Math.round((current / base - 1) * 100), samples: recent.length,
      },
    },
  };
}

/** Sekin hisoblagich: faqat sutkalik energiya va tungi baza yuk. */
export function profileRules(extraction, now, config = CONFIG) {
  const p = config.rules.profile;
  const hours = extraction.hourly.filter((h) => h.hourMs + HOUR <= now);
  const days = [];
  for (let k = 0; k < config.baseline.windowDays; k++) {
    const from = now - (k + 1) * DAY;
    const block = hours.filter((h) => h.hourMs >= from && h.hourMs < from + DAY);
    const covered = block.reduce((s, h) => s + h.coveredS, 0);
    if (covered < 0.8 * 86400) continue;
    const night = block.filter((h) => localHour(h.hourMs, config.tzOffsetMin) < 5);
    const nightS = night.reduce((s, h) => s + h.coveredS, 0);
    days.push({
      k,
      kwh: block.reduce((s, h) => s + h.wh, 0) / 1000,
      nightW: nightS ? (night.reduce((s, h) => s + h.wh, 0) * 3600) / nightS : null,
    });
  }
  const today = days.find((d) => d.k === 0);
  const past = days.filter((d) => d.k > 0);
  if (!today || past.length < p.minDays) return [];

  const out = [];
  const compare = (key, kind, minRel, minAbs, unit) => {
    const values = past.map((d) => d[key]).filter((v) => v != null);
    if (today[key] == null || values.length < p.minDays) return;
    const base = median(values);
    const sigma = Math.max(0.1 * base, 1.4826 * mad(values, base));
    const change = today[key] / base - 1;
    if (change < minRel || (today[key] - base) / sigma < p.zMin || today[key] - base < minAbs) return;
    out.push({
      deviceId: 'house', deviceKind: 'house', kind, category: 'profile',
      risk: p.risk, confidence: 'heuristic',
      reason: {
        rule: 'dailyProfile', baseline: round(base), current: round(today[key]), unit,
        changePct: Math.round(change * 100), days: values.length,
      },
    });
  };
  compare('kwh', 'daily_energy_up', p.energyRel, 0.5, 'kWh');
  compare('nightW', 'night_load_up', p.nightRel, p.nightMinW, 'Vt');
  return out;
}
