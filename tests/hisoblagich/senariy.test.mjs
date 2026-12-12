// Qabul stsenariylari: sog'lom uy va nosozliklar. Ishga tushirish: node --test tests/hisoblagich/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, replay, START, DAY, HOUR, MIN } from './_yordam.mjs';
import { SUMMER_HOUSE } from '../../hisoblagich/sim/house.js';
import { evaluate } from '../../hisoblagich/engine/index.js';

const DAY5 = START + 5 * DAY;
const hoursAfter = (alert, from = DAY5) => (alert.now - from) / HOUR;
const fault = (type, strength = 1, startMs = DAY5, extra = {}) => [{ type, strength, startMs, ...extra }];
const keys = (list) => [...new Set(list.map((a) => a.key))];

/** Bir necha soat ichidagi signal epizodlari (bir xil kalit bir marta). */
const episodes = (rep, level) => keys(rep.all.filter((a) => a.level === level));

for (const [name, options] of [
  ['ro‘yxatli uy, seed 7', { seed: 7 }],
  ['ro‘yxatli uy, seed 41', { seed: 41 }],
  ['yozgi uy (konditsioner bilan)', { seed: 3, house: SUMMER_HOUSE }],
  ['ro‘yxatsiz (qurilma o‘zi taxmin qilinadi)', { seed: 7, registry: null }],
]) {
  test(`sog‘lom hafta — ${name}: qizil yo‘q, sariq ko‘pi bilan 1`, () => {
    const rep = replay(run({ days: 10, ...options }));
    assert.deepEqual(episodes(rep, 'red'), []);
    assert.ok(episodes(rep, 'yellow').length <= 1, `sariq: ${episodes(rep, 'yellow')}`);
  });
}

test('NILM aniqligi (ro‘yxatli): asosiy qurilmalar sikllarining kamida 90 % i topiladi', () => {
  const { activations, extraction } = run({ days: 7 });
  for (const id of ['fridge', 'pump', 'kettle', 'boiler', 'microwave', 'stove', 'iron']) {
    const truth = activations.filter((a) => a.deviceId === id);
    const found = extraction.cycles.filter((c) => c.deviceId === id);
    const hit = truth.filter((a) => found.some((c) => Math.abs(c.onMs - a.startMs) <= 30000)).length;
    assert.ok(hit / truth.length >= 0.9, `${id}: recall ${hit}/${truth.length}`);
    assert.ok(found.filter((c) => truth.some((a) => Math.abs(c.onMs - a.startMs) <= 30000)).length / found.length >= 0.9, `${id}: precision`);
  }
});

test('muzlatgich yeyilishi: 24 soatda sariq, 72 soatda qizil', () => {
  const rep = replay(run({ faults: fault('fridge.compressorWear') }));
  const yellow = rep.first((a) => a.deviceId === 'fridge' && a.level !== 'green');
  const red = rep.first((a) => a.deviceId === 'fridge' && a.level === 'red');
  assert.ok(yellow && yellow.now > DAY5 && hoursAfter(yellow) <= 24, `sariq: ${yellow && hoursAfter(yellow)}`);
  assert.ok(red && hoursAfter(red) <= 72, `qizil: ${red && hoursAfter(red)}`);
  assert.equal(yellow.kind, 'load_up');
  const [first] = yellow.reason.features;
  assert.ok(first.changePct >= 20 && first.current > first.baseline);
});

test('muzlatgich qisqa sikli: qoida 12 soat ichida ishga tushadi', () => {
  const rep = replay(run({ days: 7, faults: fault('fridge.shortCycling') }));
  const alert = rep.first((a) => a.kind === 'short_cycling' && a.deviceId === 'fridge');
  assert.ok(alert && hoursAfter(alert) <= 12);
  assert.ok(alert.reason.startsLastHour >= alert.reason.limit);
});

test('nasos qisqa sikli: birinchi ishga tushishdayoq signal, kuchaysa qizil', () => {
  const rep = replay(run({ days: 6, faults: fault('pump.shortCycling', 1, DAY5 + 6 * HOUR) }), { stepMs: 15 * MIN });
  const alert = rep.first((a) => a.kind === 'short_cycling' && a.deviceId === 'pump');
  assert.ok(alert && hoursAfter(alert) <= 8);
  const red = rep.first((a) => a.kind === 'short_cycling' && a.level === 'red');
  assert.ok(red && hoursAfter(red) <= 10);
});

test('nasos quruq ishlashi: yuk kamayishi aniqlanadi', () => {
  const rep = replay(run({ days: 6, faults: fault('pump.dryRun') }), { stepMs: 5 * MIN });
  const alert = rep.first((a) => a.kind === 'dry_run');
  assert.ok(alert && hoursAfter(alert) <= 8);
  assert.equal(alert.level, 'red');
  assert.ok(alert.reason.dropPct >= 25);
  assert.equal(alert.confidence, 'heuristic'); // manbasi soha maqolasi/forum
});

test('dazmol unutildi: 80 % da ehtiyot, chegarada qizil', () => {
  const from = DAY5 + 10 * HOUR;
  const rep = replay(run({ days: 6, faults: fault('iron.leftOn', 1, from) }), { from: from - HOUR, to: from + 3 * HOUR, stepMs: MIN });
  const warn = rep.first((a) => a.kind === 'run_warning' && a.deviceId === 'iron');
  const over = rep.first((a) => a.kind === 'run_too_long' && a.deviceId === 'iron');
  assert.ok(warn && over);
  assert.equal(warn.level, 'yellow');
  assert.equal(over.level, 'red');
  // Chegara 40 daqiqa: ogohlantirish 32–35, qizil 40–43 daqiqada.
  assert.ok((warn.now - from) / MIN >= 32 && (warn.now - from) / MIN <= 35, `${(warn.now - from) / MIN}`);
  assert.ok((over.now - from) / MIN >= 40 && (over.now - from) / MIN <= 43, `${(over.now - from) / MIN}`);
});

test('dazmol qoidasi o‘rganish rejimida ham ishlaydi (birinchi kun)', () => {
  const from = START + 10 * HOUR;
  const data = run({ days: 1, faults: fault('iron.leftOn', 1, from) });
  const result = evaluate(data.extraction, { now: from + 45 * MIN, registry: data.registry });
  assert.equal(result.learning.ready, false);
  assert.ok(result.alerts.some((a) => a.kind === 'run_too_long' && a.level === 'red'));
});

test('kuchlanish pasayishi: tarmoq signali, qurilma aybi deb ko‘rsatilmaydi', () => {
  const from = DAY5 + 10 * HOUR;
  const rep = replay(run({ days: 7, faults: fault('voltage.sag', 0.8, from, { durationHours: 8 }) }), { stepMs: 15 * MIN });
  const alert = rep.first((a) => a.kind === 'voltage_low');
  assert.ok(alert && (alert.now - from) / MIN <= 30);
  assert.equal(alert.category, 'grid');
  assert.ok(alert.reason.extreme < 198);
  assert.deepEqual(keys(rep.all.filter((a) => a.category === 'device')), []);
});

test('nakipli choynak: isitish vaqti ≥ 20 % oshsa signal', () => {
  const rep = replay(run({ days: 10, faults: fault('kettle.scale', 0.7) }));
  const alert = rep.first((a) => a.kind === 'heat_time_up' && a.deviceId === 'kettle');
  assert.ok(alert);
  assert.ok(alert.reason.features[0].changePct >= 20);
});

test('nakipli choynak: +10 % hali signal emas', () => {
  const rep = replay(run({ days: 10, faults: fault('kettle.scale', 0.2) }));
  assert.equal(rep.first((a) => a.deviceId === 'kettle'), null);
});

for (const [type, deviceId, kind, options] of [
  ['boiler.scale', 'boiler', 'heat_time_up', {}],
  ['microwave.powerDrift', 'microwave', 'power_up', {}],
  // Kuchli kondensator nosozligida termal himoya ham tez-tez o'chiradi (qisqa sikl).
  ['ac.weakCapacitor', 'ac', 'load_up', { house: SUMMER_HOUSE }],
]) {
  test(`${type}: 4 kun ichida signal, faqat shu qurilmaga`, () => {
    const rep = replay(run({ days: 10, faults: fault(type), ...options }));
    const alert = rep.first((a) => a.deviceId === deviceId && a.kind === kind);
    assert.ok(alert && alert.now > DAY5 && hoursAfter(alert) <= 96, `${alert && hoursAfter(alert)}`);
    assert.ok(rep.first((a) => a.deviceId === deviceId).now > DAY5);
    assert.deepEqual(keys(rep.all).filter((k) => !k.includes(`:${deviceId}:`)), []);
  });
}

test('bo‘sh kontakt: gipoteza sifatida belgilanadi va kuchaysa qizil', () => {
  const rep = replay(run({ days: 8, faults: fault('house.looseContact') }));
  const alert = rep.first((a) => a.kind === 'loose_contact');
  assert.ok(alert && alert.now > DAY5 && hoursAfter(alert) <= 48);
  assert.equal(alert.confidence, 'heuristic');
  assert.equal(alert.reason.hypothesis, true);
  assert.ok(rep.first((a) => a.kind === 'loose_contact' && a.level === 'red'));
});
