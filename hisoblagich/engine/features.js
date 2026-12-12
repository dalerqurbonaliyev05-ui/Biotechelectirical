// 4-bosqich: har bir sikl va ishlash seansi uchun xususiyatlar.
import { CONFIG } from './config.js';
import { CATALOG } from './catalog.js';
import { normalizedPower } from './nilm.js';
import { localDay, localHour } from './util.js';

export const FEATURE_INFO = {
  powerW: { label: 'o‘rtacha quvvat', unit: 'Vt' },
  onS: { label: 'bitta ishlash davri', unit: 's' },
  heatS: { label: 'isitish vaqti', unit: 's' },
  duty: { label: 'ish vaqti ulushi', unit: '' },
  startS: { label: 'ishga tushish davomiyligi', unit: 's' },
};

/** `now` paytida ko'rinadigan sikllar: kelajakda yopilganlari hali ochiq hisoblanadi. */
export function visibleCycles(cycles, now) {
  const out = [];
  for (const c of cycles) {
    if (c.onMs > now) continue;
    const dropSeen = c.loadDropMs != null && c.loadDropMs <= now;
    out.push({
      ...c,
      offMs: c.offMs != null && c.offMs <= now ? c.offMs : null,
      closedBy: c.offMs != null && c.offMs <= now ? c.closedBy : null,
      loadDropRel: dropSeen ? c.loadDropRel : null,
    });
  }
  return out;
}

export function groupByDevice(cycles) {
  const groups = new Map();
  for (const c of cycles) {
    if (!groups.has(c.deviceId)) groups.set(c.deviceId, []);
    groups.get(c.deviceId).push(c);
  }
  return groups;
}

/** To'liq (sakrash bilan yopilgan) sikllarning xususiyatlari. */
export function cycleFeatures(deviceCycles, quality, config = CONFIG) {
  const rows = [];
  let previous = null;
  for (const c of deviceCycles) {
    if (c.closedBy === 'edge') {
      const entry = CATALOG[c.kind];
      const onS = (c.offMs - c.onMs) / 1000;
      const gapS = previous?.closedBy === 'edge' ? (c.onMs - previous.offMs) / 1000 : null;
      const vNorm = entry?.load === 'resistive' && c.v ? (c.v / config.grid.nominalV) ** 2 : 1;
      const outOfRange = c.v != null &&
        Math.abs(c.v - config.grid.nominalV) > config.grid.nominalV * (config.grid.voltageTolerancePct / 100);
      rows.push({
        ms: c.onMs,
        day: localDay(c.onMs, config.tzOffsetMin),
        slot: Math.floor(localHour(c.onMs, config.tzOffsetMin) / config.baseline.slotHours),
        outOfRange,
        powerW: normalizedPower(c, entry?.load, config),
        onS,
        // Past kuchlanishda element sekinroq isitadi — buni nakip bilan adashtirmaslik uchun 220 V ga keltiramiz.
        heatS: onS * vNorm,
        duty: gapS != null && gapS >= 0 ? onS / (onS + gapS) : null,
        startS: quality.startFeatures && c.startS > 0 ? c.startS : null,
      });
    }
    previous = c;
  }
  return rows;
}

/** Ishlash seanslari: termostatli qurilmada qisqa tanaffuslar bitta seansga birlashadi. */
export function sessions(deviceCycles, sessionGapS) {
  const out = [];
  for (const c of deviceCycles) {
    const last = out[out.length - 1];
    // sessionGapS = 0: har bir sikl alohida seans (motor ishlab turib qayta start olmaydi).
    if (sessionGapS > 0 && last && (last.endMs == null || c.onMs - last.endMs <= sessionGapS * 1000)) {
      last.endMs = last.endMs == null || c.offMs == null ? null : Math.max(last.endMs, c.offMs);
      last.cycles++;
    } else {
      out.push({ startMs: c.onMs, endMs: c.offMs, cycles: 1 });
    }
  }
  return out;
}
