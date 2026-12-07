// Sintetik hisoblagich: ko'p qurilma yig'indisi + fon yuk + shovqin + kuchlanish.
// Seed bilan to'liq takrorlanadi va istalgan vaqt oralig'ini qayta hosil qila oladi (orqaga qaytarish uchun).
// Chiqishi real adapterlar bilan bir xil `Reading` formati — dvigatel manbani farqlamaydi.
import { DAY, HOUR } from '../engine/util.js';
import { severity } from './faults.js';
import { dayPlan, fridgeCycle, SAMPLE_HOUSE } from './house.js';
import { rng, hashUnit } from './rng.js';

const TZ_MS = 5 * HOUR;
const R_LINE_OHM = 0.35; // sog'lom kirish zanjiri
const smooth = (seed, ms, periodMs) => {
  const k = Math.floor(ms / periodMs);
  const t = ms / periodMs - k;
  return hashUnit(seed, k) * (1 - t) + hashUnit(seed, k + 1) * t - 0.5;
};

/** Barcha qurilmalarning ishlash oraliqlarini [startMs, endMs) uchun tuzadi. */
export function buildActivations({ seed = 1, startMs, endMs, house = SAMPLE_HOUSE, faults = [] }) {
  const out = [];
  const has = (kind) => house.devices.find((d) => d.kind === kind);

  const fridge = has('fridge');
  if (fridge) {
    const random = rng(seed, 'fridge');
    let t = startMs + random() * 20 * 60000;
    while (t < endMs) {
      const { activation, offMs } = fridgeCycle(fridge, t, random, faults);
      out.push(activation);
      t = activation.endMs + offMs;
    }
  }

  // Kunlik reja har kun uchun alohida seed bilan — bir kunni o'zgartirish boshqasiga ta'sir qilmaydi.
  const firstDay = Math.floor((startMs + TZ_MS) / DAY);
  const lastDay = Math.floor((endMs + TZ_MS) / DAY);
  for (let day = firstDay; day <= lastDay; day++) {
    const midnight = day * DAY - TZ_MS;
    for (const device of house.devices) {
      if (device.kind === 'fridge') continue;
      out.push(...dayPlan(device, { day, midnight, random: rng(seed, `${device.id}:${day}`), faults }));
    }
  }

  // "Dazmol unutildi": termostat impulslari to'xtamay davom etadi.
  for (const fault of faults.filter((f) => f.type === 'iron.leftOn')) {
    const iron = has('iron');
    if (!iron) continue;
    const random = rng(seed, 'iron-left-on');
    const until = fault.startMs + (30 + 150 * fault.strength) * 60000;
    for (let t = fault.startMs; t < until;) {
      const on = 40000 * (0.85 + 0.3 * random());
      out.push({ deviceId: iron.id, startMs: t, endMs: t + on, watts: iron.nominalW, load: 'resistive' });
      t += on + 50000 * (0.85 + 0.3 * random());
    }
  }

  return out
    .filter((a) => a.endMs > startMs && a.startMs < endMs)
    .sort((a, b) => a.startMs - b.startMs);
}

/** Faol oraliqning `ms` paytidagi quvvati (nominal kuchlanishda). */
function activationPower(a, ms) {
  const sinceS = (ms - a.startMs) / 1000;
  let watts = a.watts;
  if (a.dropAfterS != null && sinceS >= a.dropAfterS) watts *= a.dropTo;
  if (a.surgeW && sinceS < a.surgeS) watts += (a.surgeW - watts) * Math.exp((-3 * sinceS) / a.surgeS);
  return watts;
}

/**
 * @param {object} options
 * @param {number} options.startMs
 * @param {number} options.endMs
 * @param {number} [options.intervalS]
 * @param {number|string} [options.seed]
 * @param {object} [options.house]
 * @param {Array<{type:string, strength:number, startMs:number, rampHours?:number, durationHours?:number}>} [options.faults]
 * @param {'aggregate'|'submeter'} [options.mode]
 * @returns {{readings: import('../engine/types.js').Reading[], activations: object[]}}
 */
export function simulate({ startMs, endMs, intervalS = 5, seed = 1, house = SAMPLE_HOUSE, faults = [], mode = 'aggregate' }) {
  // Sekin hisoblagich oniy qiymat emas, interval bo'yicha O'RTACHA quvvat beradi.
  if (intervalS > 60) {
    const fine = simulate({ startMs, endMs, intervalS: 10, seed, house, faults, mode });
    return { readings: average(fine.readings, startMs, intervalS), activations: fine.activations };
  }
  // Reja doim sutka boshidan tuziladi, shunda oraliqni qayerdan so'rasangiz ham natija bir xil.
  const origin = house.originMs ?? startMs;
  const activations = buildActivations({ seed, startMs: Math.min(origin, startMs), endMs, house, faults });
  const readings = [];
  let active = [];
  let cursor = 0;
  const stepMs = intervalS * 1000;

  for (let ms = startMs; ms < endMs; ms += stepMs) {
    while (cursor < activations.length && activations[cursor].startMs <= ms) active.push(activations[cursor++]);
    active = active.filter((a) => a.endMs > ms);

    let sag = 0;
    let rLine = R_LINE_OHM;
    for (const f of faults) {
      if (f.type === 'voltage.sag' && ms >= f.startMs && ms < f.startMs + (f.durationHours ?? 6) * HOUR) {
        sag = Math.max(sag, 55 * f.strength);
      }
      if (f.type === 'house.looseContact') rLine = R_LINE_OHM + 1.4 * severity(f, ms);
    }
    const gridV = 226 + 5 * smooth(`${seed}:grid`, ms, 20 * 60000) - sag;

    const k = Math.round(ms / 1000);
    const loads = active.map((a) => ({ a, nominal: activationPower(a, ms) }));
    loads.push({ a: { deviceId: 'base', load: 'electronic' }, nominal: house.baseW });
    const estimate = loads.reduce((s, l) => s + l.nominal, 0);
    const volts = gridV - rLine * (estimate / gridV) + 0.6 * (hashUnit(`${seed}:v`, k) - 0.5);

    const perDevice = new Map();
    for (const { a, nominal } of loads) {
      const scale = a.load === 'resistive' ? (volts / 220) ** 2 : 1;
      const noise = 1 + 0.04 * (hashUnit(`${seed}:${a.deviceId}`, k) - 0.5); // ±2 %
      perDevice.set(a.deviceId, (perDevice.get(a.deviceId) ?? 0) + nominal * scale * noise);
    }

    const ts = new Date(ms).toISOString();
    const v = Math.round(volts * 10) / 10;
    const f = Math.round((50 + 0.06 * smooth(`${seed}:f`, ms, 60000)) * 1000) / 1000;
    const reading = (p, deviceId) => {
      const r = { meterId: house.meterId, ts, p_w: Math.round(p * 10) / 10, v_v: v, i_a: Math.round((p / volts) * 100) / 100, f_hz: f };
      if (deviceId) r.deviceId = deviceId;
      return r;
    };
    if (mode === 'submeter') {
      for (const d of house.devices) readings.push(reading(perDevice.get(d.id) ?? 0, d.id));
    } else {
      let total = 0;
      for (const p of perDevice.values()) total += p;
      readings.push(reading(total));
    }
  }
  return { readings, activations: activations.filter((a) => a.endMs > startMs) };
}

function average(readings, startMs, intervalS) {
  const buckets = new Map();
  for (const r of readings) {
    const slot = Math.floor((Date.parse(r.ts) - startMs) / (intervalS * 1000));
    const key = `${r.deviceId ?? ''}|${slot}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { first: r, n: 0, p: 0, v: 0, i: 0 }));
    b.n++;
    b.p += r.p_w;
    b.v += r.v_v;
    b.i += r.i_a;
  }
  return [...buckets.values()].map(({ first, n, p, v, i }) => ({
    ...first,
    p_w: Math.round((p / n) * 10) / 10,
    v_v: Math.round((v / n) * 10) / 10,
    i_a: Math.round((i / n) * 100) / 100,
  }));
}
