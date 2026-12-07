// O'qishlar → sikllar, tarmoq hodisalari va soatlik agregatlar (`events` va `readings_hourly` ga mos).
import { CONFIG } from './config.js';
import { CATALOG } from './catalog.js';
import { cleanReadings, detectInterval, describeQuality, gapThresholdS } from './clean.js';
import { detectSteps } from './events.js';
import { pairSteps, classify, normalizedPower } from './nilm.js';
import { HOUR, clamp, median } from './util.js';

/** Bo'shliqlarda bo'laklarga ajratadi: uzun bo'shliq ustidan interpolyatsiya qilinmaydi. */
function segments(samples, gapMs) {
  const out = [];
  let from = 0;
  for (let i = 1; i <= samples.length; i++) {
    if (i === samples.length || samples[i].ms - samples[i - 1].ms > gapMs) {
      out.push(samples.slice(from, i));
      from = i;
    }
  }
  return out;
}

function aggregateCycles(parts, registry, config) {
  const cycles = [];
  // Qurilma quvvati asta o'zgarsa (yeyilish), taxmin ham unga ergashadi — faqat o'tgan sikllardan.
  const tracked = registry?.map((d) => {
    const nominalW = d.nominalW ?? CATALOG[d.kind]?.nominalW;
    return { ...d, nominalW, registeredW: nominalW };
  }) ?? null;
  const follow = (cycle, guess) => {
    const d = tracked?.find((x) => x.id === guess.deviceId);
    if (!d || (guess.probs[d.id] ?? 0) < config.nilm.trackMinProbability) return;
    const power = normalizedPower(cycle, CATALOG[d.kind]?.load, config);
    if (Math.abs(power / d.nominalW - 1) > config.nilm.trackMaxJump) return;
    d.nominalW = clamp(
      d.nominalW + config.nilm.trackRate * (power - d.nominalW),
      d.registeredW * (1 - config.nilm.trackLimit),
      d.registeredW * (1 + config.nilm.trackLimit),
    );
  };
  parts.forEach((part, index) => {
    const paired = pairSteps(detectSteps(part, config), config);
    // Shu quvvatdagi boshqa impuls `gapS` ichida bormi (paired onMs bo'yicha tartiblangan).
    const hasNeighbour = (cycle, gapS) => {
      const i = paired.indexOf(cycle);
      const near = (other) => other && Math.abs(other.powerW - cycle.powerW) <= 0.12 * cycle.powerW;
      for (let j = i - 1; j >= 0 && j >= i - 6; j--) {
        if (near(paired[j]) && paired[j].offMs != null && cycle.onMs - paired[j].offMs <= gapS * 1000) return true;
      }
      for (let j = i + 1; j < paired.length && j <= i + 6; j++) {
        if (near(paired[j]) && paired[j].onMs - cycle.offMs <= gapS * 1000) return true;
      }
      return false;
    };
    for (const c of paired) {
      const guess = classify(c, tracked, config, hasNeighbour);
      follow(c, guess);
      if (c.offMs == null && index < parts.length - 1) {
        c.offMs = part[part.length - 1].ms;
        c.closedBy = 'gap';
      }
      cycles.push({ ...c, ...guess });
    }
  });
  return cycles;
}

/** Submeter rejimi: NILM kerak emas, har bir deviceId o'z qatori. */
function submeterCycles(samples, deviceId, registry, config) {
  const powers = samples.map((s) => s.p).sort((a, b) => a - b);
  const high = powers[Math.floor(powers.length * 0.995)] ?? 0;
  const threshold = Math.max(15, 0.15 * high);
  const gapMs = gapThresholdS(detectInterval(samples), config) * 1000;
  const device = registry?.find((d) => d.id === deviceId);
  const cycles = [];
  let run = [];
  let previousMs = null;

  const finish = (offMs, closedBy) => {
    if (!run.length) return;
    const steady = median(run.map((s) => s.p));
    const settled = run.findIndex((s) => Math.abs(s.p - steady) <= 0.1 * steady);
    const volts = run.map((s) => s.v).filter((v) => v != null);
    const third = Math.max(1, Math.floor(run.length / 3));
    const early = median(run.slice(0, third).map((s) => s.p));
    const late = median(run.slice(-third).map((s) => s.p));
    const dropped = run.length >= 6 && late < early * (1 - config.rules.dryRunMinDrop);
    const cycle = {
      onMs: run[0].ms, offMs, closedBy,
      powerW: steady,
      fullPowerW: dropped ? early : undefined,
      peakW: Math.max(...run.map((s) => s.p)),
      startS: settled > 0 ? (run[settled].ms - run[0].ms) / 1000 : 0,
      v: volts.length ? median(volts) : null,
      rEst: null,
      loadDropRel: dropped ? (early - late) / early : null,
      loadDropMs: dropped ? run[third].ms : null,
    };
    const guess = device
      ? { deviceId, kind: device.kind, probs: { [deviceId]: 1 } }
      : { deviceId, kind: classify(cycle, null, config).kind, probs: { [deviceId]: 1 } };
    cycles.push({ ...cycle, ...guess });
    run = [];
  };

  for (const s of samples) {
    if (previousMs != null && s.ms - previousMs > gapMs) finish(previousMs, 'gap');
    if (s.p >= threshold) run.push(s);
    else finish(s.ms, 'edge');
    previousMs = s.ms;
  }
  finish(null, null);
  return cycles;
}

/** Kuchlanish yoki chastota me'yordan chiqqan oraliqlar. */
function excursions(samples, field, low, high, severeLow, severeHigh, mergeMs) {
  const out = [];
  let current = null;
  for (const s of samples) {
    const x = s[field];
    if (x == null) continue;
    const dir = x < low ? 'low' : x > high ? 'high' : null;
    if (!dir) continue;
    if (!current || current.dir !== dir || s.ms - current.endMs > mergeMs) {
      current = { dir, startMs: s.ms, endMs: s.ms, extreme: x, severeFromMs: null };
      out.push(current);
    }
    current.endMs = s.ms;
    current.extreme = dir === 'low' ? Math.min(current.extreme, x) : Math.max(current.extreme, x);
    if (current.severeFromMs == null && (x < severeLow || x > severeHigh)) current.severeFromMs = s.ms;
  }
  return out;
}

function hourlyBuckets(samples, gapS, intervalS) {
  const buckets = new Map();
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const next = samples[i + 1];
    let dt = next ? (next.ms - s.ms) / 1000 : intervalS ?? 0;
    if (dt > gapS) dt = intervalS ?? 0;
    const hourMs = Math.floor(s.ms / HOUR) * HOUR;
    let b = buckets.get(hourMs);
    if (!b) buckets.set(hourMs, (b = { hourMs, wh: 0, coveredS: 0, minW: Infinity }));
    b.wh += (s.p * dt) / 3600;
    b.coveredS += dt;
    if (s.p < b.minW) b.minW = s.p;
  }
  return [...buckets.values()].sort((a, b) => a.hourMs - b.hourMs);
}

/**
 * @param {import('./types.js').Reading[]} readings
 * @param {{registry?: import('./types.js').Device[], meterId?: string, now?: number, config?: object}} [options]
 */
export function extract(readings, { registry = null, meterId = null, now = null, config = CONFIG } = {}) {
  const { samples: all, rejected, duplicates } = cleanReadings(readings, { now, config });
  const meter = meterId ?? all[0]?.meterId ?? null;
  const samples = all.filter((s) => s.meterId === meter);

  const total = samples.filter((s) => s.deviceId == null);
  const byDevice = new Map();
  for (const s of samples) {
    if (s.deviceId == null) continue;
    if (!byDevice.has(s.deviceId)) byDevice.set(s.deviceId, []);
    byDevice.get(s.deviceId).push(s);
  }
  const mode = byDevice.size ? 'submeter' : 'aggregate';
  const reference = total.length ? total : [...byDevice.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  const intervalS = detectInterval(reference);
  const quality = describeQuality(intervalS, config);
  const gapS = gapThresholdS(intervalS, config);

  let cycles = [];
  if (mode === 'submeter') {
    for (const [deviceId, series] of byDevice) cycles.push(...submeterCycles(series, deviceId, registry, config));
    cycles.sort((a, b) => a.onMs - b.onMs);
  } else if (quality.nilm) {
    cycles = aggregateCycles(segments(total, gapS * 1000), registry, config);
  }
  for (const c of cycles) c.load = CATALOG[c.kind]?.load ?? null;

  const g = config.grid;
  const band = (pct) => [g.nominalV * (1 - pct / 100), g.nominalV * (1 + pct / 100)];
  const mergeMs = Math.max(60000, (intervalS ?? 1) * 3000);
  const voltageEvents = excursions(reference, 'v', ...band(g.voltageTolerancePct), ...band(g.voltageSeverePct), mergeMs);
  const freqEvents = excursions(reference, 'f', g.freqMinHz, g.freqMaxHz, g.freqMinHz - 0.5, g.freqMaxHz + 0.5, mergeMs);

  const rSamples = mode === 'aggregate'
    ? cycles
      .filter((c) => c.rEst != null && c.powerW >= config.rules.looseContact.minStepW && Math.abs(c.rEst) < 5)
      .map((c) => ({ ms: c.onMs, ohm: c.rEst }))
    : [];

  // "Ma'lumot yo'q" oraliqlari: ular ustidan hech narsa taxmin qilinmaydi.
  const gaps = [];
  for (let i = 1; i < reference.length; i++) {
    if (reference[i].ms - reference[i - 1].ms > gapS * 1000) gaps.push({ fromMs: reference[i - 1].ms, toMs: reference[i].ms });
  }

  return {
    meterId: meter,
    mode,
    intervalS,
    quality,
    firstMs: reference[0]?.ms ?? null,
    lastMs: reference[reference.length - 1]?.ms ?? null,
    gapS,
    gaps,
    cycles,
    voltageEvents,
    freqEvents,
    rSamples,
    hourly: hourlyBuckets(total.length ? total : samples, gapS, intervalS),
    rejected,
    duplicates,
  };
}
