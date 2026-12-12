// 2-bosqich: 1 soniyalik ma'lumot, PF, uch fazali kirish (L1/L2/L3), faza yo'qolishi va nosimmetriya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { START, MIN } from './_yordam.mjs';
import { analyze, extract, validateReading, explain } from '../../hisoblagich/engine/index.js';
import { annotatePf } from '../../hisoblagich/engine/extract.js';
import { prepare } from '../../hisoblagich-worker/src/hm/ingest.mjs';

const ts = (ms) => new Date(ms).toISOString();

/**
 * Uch faza, har soniyada. `loads(ms)` → { L1: [[P, PF], ...], ... } — fazadagi yoqilgan yuklar.
 * Fon yuki har fazada 150 Vt (PF 0,9).
 */
function threePhase({ minutes, loads = () => ({}), volts = () => null, skip = () => false }) {
  const out = [];
  for (let s = 0; s < minutes * 60; s++) {
    const ms = START + s * 1000;
    const on = loads(ms);
    for (const phase of ['L1', 'L2', 'L3']) {
      if (skip(phase, ms)) continue;
      const list = [[150, 0.9], ...(on[phase] ?? [])];
      const p = list.reduce((t, [w]) => t + w, 0);
      const q = list.reduce((t, [w, pf]) => t + w * Math.tan(Math.acos(pf)), 0);
      out.push({
        meterId: 'm1', deviceId: phase, ts: ts(ms),
        p_w: Math.round(p * 10) / 10, v_v: volts(phase, ms) ?? 228, f_hz: 50,
        pf: Math.round((p / Math.hypot(p, q)) * 100) / 100,
      });
    }
  }
  return out;
}

const between = (ms, a, b) => ms >= START + a * MIN && ms < START + b * MIN;

test('pf o‘qishda ixtiyoriy, 0…1 oralig‘ida bo‘lishi kerak', () => {
  const base = { meterId: 'm1', ts: ts(START), p_w: 100 };
  assert.equal(validateReading({ ...base, pf: 0.8 }), null);
  assert.equal(validateReading(base), null);
  assert.equal(validateReading({ ...base, pf: 1.4 }), 'pf noto‘g‘ri');
});

test('server qabuli pf ni saqlaydi', () => {
  const { rows, rejected } = prepare([{ ts: ts(START), p_w: 350, pf: 0.96, deviceId: 'L2' }], 'm1', START + MIN);
  assert.deepEqual(rejected, []);
  assert.deepEqual(rows[0], [START, 'L2', 350, null, null, null, 0.96]);
});

test('sakrash PF i umumiy PF emas, aynan ulangan yukniki', () => {
  // Fon 300 Vt PF 0,6 (kuchli induktiv), keyin 2000 Vt rezistiv qo'shiladi.
  const part = [];
  for (let s = 0; s < 40; s++) {
    const on = s >= 20;
    const p = 300 + (on ? 2000 : 0);
    const q = 300 * Math.tan(Math.acos(0.6));
    part.push({ ms: START + s * 1000, p, v: 228, pf: p / Math.hypot(p, q) });
  }
  const steps = [{ ms: START + 20000, delta: 2000, startS: 0 }];
  annotatePf(part, steps);
  assert.ok(steps[0].pf >= 0.98, `pf=${steps[0].pf}`);
});

test('uch fazali kirish: motor uchala fazada bir vaqtda — "Uch fazali motor", choynak — bir fazali', () => {
  const readings = threePhase({
    minutes: 90,
    loads: (ms) => {
      const on = {};
      if (between(ms, 10, 40)) for (const ph of ['L1', 'L2', 'L3']) on[ph] = [[1500, 0.82]];
      if (between(ms, 50, 54)) on.L1 = [...(on.L1 ?? []), [2100, 1]];
      return on;
    },
  });
  const x = extract(readings);
  assert.equal(x.mode, 'three_phase');
  assert.deepEqual(x.phases, ['L1', 'L2', 'L3']);
  const motor = x.cycles.find((c) => Math.abs(c.onMs - (START + 10 * MIN)) < 5000);
  assert.ok(motor, 'motor sikli topilmadi');
  assert.equal(motor.threePhase, true);
  assert.equal(motor.kind, 'motor3');
  assert.ok(Math.abs(motor.pf - 0.82) < 0.05, `motor pf=${motor.pf}`);
  const kettle = x.cycles.find((c) => Math.abs(c.onMs - (START + 50 * MIN)) < 5000);
  assert.ok(kettle, 'choynak sikli topilmadi');
  assert.equal(kettle.threePhase, false);
  assert.notEqual(kettle.kind, 'motor3');
  assert.ok(kettle.pf >= 0.97, `choynak pf=${kettle.pf}`);
  // Soatlik sarf uchala fazaning yig'indisi.
  const wh = x.hourly.reduce((t, b) => t + b.wh, 0);
  assert.ok(wh > 450 * 1.5 + 4500 * 0.5 - 50, `wh=${wh}`);
});

test('bitta faza yo‘qolsa — qizil "faza yo‘qoldi" ogohlantirishi', () => {
  const readings = threePhase({ minutes: 60, skip: (phase, ms) => phase === 'L3' && ms >= START + 40 * MIN });
  const result = analyze(readings, { now: START + 60 * MIN });
  const alert = result.alerts.find((a) => a.kind === 'phase_loss');
  assert.ok(alert, JSON.stringify(result.alerts.map((a) => a.kind)));
  assert.equal(alert.reason.phase, 'L3');
  assert.equal(alert.level, 'red');
  const text = explain(alert);
  assert.match(text.title, /L3 faza yo‘qoldi/);
  assert.doesNotMatch(Object.values(text).join(' '), /aniq buziladi/);
});

test('fazalar kuchlanishi teng bo‘lmasa — nosimmetriya ogohlantirishi', () => {
  const readings = threePhase({
    minutes: 60,
    volts: (phase, ms) => (ms < START + 30 * MIN ? 228 : { L1: 238, L2: 226, L3: 214 }[phase]),
  });
  const result = analyze(readings, { now: START + 60 * MIN });
  const alert = result.alerts.find((a) => a.kind === 'phase_imbalance');
  assert.ok(alert, JSON.stringify(result.alerts.map((a) => a.kind)));
  assert.ok(alert.reason.extreme >= 4 && alert.reason.extreme < 6, `extreme=${alert.reason.extreme}`);
  assert.equal(alert.level, 'red');
  assert.match(explain(alert).observed, /%/);
  // Sog'lom tarmoqda fazalar bo'yicha hech narsa yo'q.
  const calm = analyze(threePhase({ minutes: 60 }), { now: START + 60 * MIN });
  assert.deepEqual(calm.alerts.filter((a) => a.category === 'grid'), []);
});

test('bir fazali kuchlanish signali qaysi fazada ekanini aytadi', () => {
  const readings = threePhase({ minutes: 60, volts: (phase, ms) => (phase === 'L2' && ms >= START + 30 * MIN ? 190 : 228) });
  const result = analyze(readings, { now: START + 60 * MIN });
  const alert = result.alerts.find((a) => a.kind === 'voltage_low');
  assert.ok(alert);
  assert.equal(alert.reason.phase, 'L2');
  assert.match(explain(alert).observed, /L2 faza/);
});

test('PF motorli yukni (karcher) shu quvvatdagi qizdirgichdan ajratishga yordam beradi', () => {
  // Bir fazali uy: fon 200 Vt; 1800 Vt qizdirgich (PF 0,99) 5 daqiqa va 1800 Vt karcher (PF 0,78) 1 daqiqa.
  const house = (withPf) => {
    const out = [];
    for (let s = 0; s < 3600; s++) {
      const ms = START + s * 1000;
      const list = [[200, 0.9]];
      if (s >= 300 && s < 600) list.push([1800, 0.99]);
      if (s >= 1200 && s < 1260) list.push([1800, 0.78]);
      const p = list.reduce((t, [w]) => t + w, 0);
      const q = list.reduce((t, [w, pf]) => t + w * Math.tan(Math.acos(pf)), 0);
      out.push({ meterId: 'm1', ts: ts(ms), p_w: p, v_v: 228, f_hz: 50, ...(withPf ? { pf: Math.round((p / Math.hypot(p, q)) * 100) / 100 } : {}) });
    }
    return extract(out).cycles;
  };
  const [heat, washer] = house(true);
  const [, washerNoPf] = house(false);
  assert.equal(washer.kind, 'karcher');
  assert.ok(washer.probs.karcher > washerNoPf.probs.karcher, `${washer.probs.karcher} > ${washerNoPf.probs.karcher}`);
  assert.notEqual(heat.kind, 'karcher');
  assert.equal(heat.probs.karcher, undefined);
});
