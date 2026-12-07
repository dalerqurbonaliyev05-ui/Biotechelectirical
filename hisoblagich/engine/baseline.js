// 5–6-bosqich: qurilmaning o'z bazasi (median + MAD) va undan statistik og'ish.
import { CONFIG } from './config.js';
import { DAY, HOUR, median, mad, theilSen } from './util.js';

/** Har bir xususiyat uchun sutka qismlari bo'yicha median va nisbatlarning robust sigmasi. */
export function buildBaseline(rows, features, now, config = CONFIG) {
  const b = config.baseline;
  const from = now - b.windowDays * DAY;
  const to = now - b.guardHours * HOUR;
  const inWindow = rows.filter((r) => r.ms >= from && r.ms <= to && !r.outOfRange);
  const out = {};
  for (const feature of features) {
    const usable = inWindow.filter((r) => r[feature] != null);
    if (usable.length < b.minSlotSamples) continue;
    const overall = median(usable.map((r) => r[feature]));
    const slots = {};
    for (let slot = 0; slot < 24 / b.slotHours; slot++) {
      const values = usable.filter((r) => r.slot === slot).map((r) => r[feature]);
      if (values.length >= b.minSlotSamples) slots[slot] = median(values);
    }
    const ratios = usable.map((r) => r[feature] / (slots[r.slot] ?? overall));
    out[feature] = {
      overall,
      slots,
      sigma: 1.4826 * mad(ratios),
      n: usable.length,
    };
  }
  return out;
}

const ratio = (row, feature, base) => row[feature] / (base.slots[row.slot] ?? base.overall);

function recentRows(rows, feature, now, config) {
  const a = config.anomaly;
  for (const hours of a.recentWindowsH) {
    const picked = rows.filter((r) => r[feature] != null && !r.outOfRange && r.ms > now - hours * HOUR);
    const need = hours === a.recentWindowsH[0] ? a.minRecentShort : a.minRecent;
    if (picked.length >= need) return { picked, hours };
  }
  return null;
}

/**
 * Bitta xususiyatning bazadan og'ishi. Bir martalik chetga chiqish signal emas:
 * oxirgi sikllarning ko'p qismi (persistence) bir tomonga og'ishi shart.
 */
export function measureDeviation(rows, monitor, base, now, config = CONFIG) {
  if (!base) return null;
  const recent = recentRows(rows, monitor.feature, now, config);
  if (!recent) return null;
  const a = config.anomaly;
  const ratios = recent.picked.map((r) => ratio(r, monitor.feature, base));
  const change = (median(ratios) - 1) * monitor.dir;
  const z = change / Math.max(a.sigmaFloor, base.sigma);
  const persistence = ratios.filter((x) => (x - 1) * monitor.dir > monitor.minRel / 2).length / ratios.length;

  const days = new Map();
  for (const r of rows) {
    if (r[monitor.feature] == null || r.outOfRange || r.ms <= now - a.trendDays * DAY) continue;
    if (!days.has(r.day)) days.set(r.day, []);
    days.get(r.day).push(ratio(r, monitor.feature, base));
  }
  const daily = [...days].sort((x, y) => x[0] - y[0]).map(([day, values]) => [day, median(values)]);
  const slope = daily.length >= 4 ? theilSen(daily) * monitor.dir : 0;

  const current = median(recent.picked.map((r) => r[monitor.feature]));
  return {
    feature: monitor.feature,
    dir: monitor.dir,
    minRel: monitor.minRel,
    change,
    z,
    persistence,
    anomalous: change >= monitor.minRel && z >= a.zMin && persistence >= a.persistence,
    trending: slope >= a.trendPerDay,
    baselineValue: current / median(ratios),
    currentValue: current,
    windowHours: recent.hours,
    samples: recent.picked.length,
    daily: daily.map(([day, x]) => ({ day, ratio: x })),
  };
}
