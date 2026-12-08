// Kirish ma'lumoti: tekshirish, idempotentlik, bo'shliqlar, ma'lumot sifati, submeter, determinizm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, replay, START, DAY, HOUR, MIN } from './_yordam.mjs';
import { analyze, extract, evaluate, cleanReadings, describeQuality } from '../../hisoblagich/engine/index.js';
import { simulate } from '../../hisoblagich/sim/simulator.js';
import { SAMPLE_HOUSE } from '../../hisoblagich/sim/house.js';
import { rng } from '../../hisoblagich/sim/rng.js';

const registry = SAMPLE_HOUSE.devices;
const sim = (options) => simulate({ startMs: START, endMs: START + DAY, intervalS: 5, seed: 11, ...options });
const strip = ({ extraction: { rejected, duplicates, ...extraction }, ...rest }) => ({ ...rest, extraction });

test('simulyator seed bo‘yicha takrorlanadi, boshqa seed boshqa natija beradi', () => {
  const a = sim().readings;
  assert.deepEqual(a, sim().readings);
  assert.notDeepEqual(a, sim({ seed: 12 }).readings);
});

test('simulyator: oraliqni qayerdan so‘rasangiz ham bir xil (orqaga qaytarish uchun)', () => {
  const house = { ...SAMPLE_HOUSE, originMs: START };
  const whole = sim({ house }).readings;
  const part = sim({ house, startMs: START + 12 * HOUR, endMs: START + 13 * HOUR }).readings;
  const from = whole.findIndex((r) => r.ts === part[0].ts);
  assert.deepEqual(part, whole.slice(from, from + part.length));
});

test('dublikat va tartibsiz o‘qishlar natijani o‘zgartirmaydi', () => {
  const { readings } = sim();
  const random = rng(1, 'shuffle');
  const messy = [...readings, ...readings.filter(() => random() < 0.2)]
    .map((r) => [random(), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r);
  const now = START + DAY;
  const clean = analyze(readings, { registry, now });
  const shuffled = analyze(messy, { registry, now });
  assert.ok(shuffled.extraction.duplicates > 0);
  assert.deepEqual(strip(shuffled), strip(clean));
});

test('noto‘g‘ri qiymatlar sababi bilan rad etiladi', () => {
  const ok = { meterId: 'm1', ts: '2026-06-01T00:00:00Z', p_w: 100 };
  const now = Date.parse('2026-06-01T01:00:00Z');
  const bad = [
    { ...ok, p_w: -5 },
    { ...ok, p_w: NaN },
    { ...ok, p_w: '100' },
    { ...ok, ts: '2026-06-01T03:00:00Z' },
    { ...ok, ts: '2026-06-01T00:00:00' },
    { ...ok, ts: 'kecha' },
    { ...ok, meterId: '' },
    { ...ok, v_v: 900 },
    { ...ok, f_hz: 5 },
    null,
  ];
  const { samples, rejected } = cleanReadings([ok, ...bad], { now });
  assert.equal(samples.length, 1);
  assert.equal(rejected.length, bad.length);
  assert.deepEqual(rejected.map((r) => r.index), bad.map((_, i) => i + 1));
  assert.ok(rejected.every((r) => r.reason.length > 0));
});

test('uzun bo‘shliq soxta "uzoq ishlayapti" signalini bermaydi', () => {
  const from = START + 5 * HOUR;
  const { readings } = sim({ faults: [{ type: 'iron.leftOn', strength: 1, startMs: from }] });
  // Dazmol yonganidan 10 daqiqa o'tib ma'lumot 2 soatga uziladi.
  const cut = readings.filter((r) => {
    const ms = Date.parse(r.ts);
    return ms < from + 10 * MIN || ms > from + 130 * MIN;
  });
  const extraction = extract(cut, { registry });
  const duringGap = evaluate(extraction, { now: from + 100 * MIN, registry });
  assert.equal(duringGap.dataFresh, false);
  assert.deepEqual(duringGap.alerts, []);
  const afterGap = evaluate(extraction, { now: from + 140 * MIN, registry });
  assert.ok(!afterGap.alerts.some((a) => a.kind === 'run_too_long'));
});

test('ma‘lumot to‘xtasa qurilma "ishlayapti" deb ko‘rsatilmaydi', () => {
  const { readings } = sim();
  const result = analyze(readings, { registry, now: START + DAY + 5 * HOUR });
  assert.ok(result.devices.every((d) => !d.running));
});

test('kelajakdagi ma‘lumot bahoga ta‘sir qilmaydi (now bo‘yicha kesilgan bilan bir xil signal)', () => {
  const from = START + 10 * HOUR;
  const now = from + 50 * MIN;
  const { readings } = sim({ faults: [{ type: 'iron.leftOn', strength: 1, startMs: from }] });
  const full = evaluate(extract(readings, { registry }), { now, registry });
  const cut = evaluate(extract(readings.filter((r) => Date.parse(r.ts) <= now), { registry }), { now, registry });
  assert.deepEqual(full.alerts.map((a) => [a.key, a.level]), cut.alerts.map((a) => [a.key, a.level]));
});

test('ma‘lumot sifati intervalga qarab', () => {
  assert.deepEqual([1, 5, 30, 900].map((s) => describeQuality(s).tier), ['high', 'high', 'medium', 'limited']);
  assert.equal(describeQuality(1).startFeatures, true);
  assert.equal(describeQuality(5).startFeatures, false);
  assert.equal(describeQuality(900).label, '15 min: cheklangan');
});

test('15 daqiqalik interval: qurilma signali yo‘q, faqat sutkalik profil anomaliyasi', () => {
  const { readings } = simulate({ startMs: START, endMs: START + 8 * DAY, intervalS: 900, seed: 5 });
  const healthy = analyze(readings, { registry });
  assert.equal(healthy.quality.tier, 'limited');
  assert.deepEqual(healthy.alerts, []);
  assert.equal(healthy.extraction.cycles.length, 0);

  // Oxirgi sutkada 600 Vt lik yuk o'chirilmay qolgan.
  const boosted = readings.map((r) => (Date.parse(r.ts) >= START + 7 * DAY ? { ...r, p_w: r.p_w + 600 } : r));
  const result = analyze(boosted, { registry, now: START + 8 * DAY });
  assert.ok(result.alerts.some((a) => a.kind === 'daily_energy_up'));
  assert.ok(result.alerts.some((a) => a.kind === 'night_load_up'));
  assert.ok(result.alerts.every((a) => a.category === 'profile' && a.level === 'yellow'));
});

test('1 s interval: ishga tushish davomiyligi ko‘rinadi', () => {
  const { readings } = sim({ intervalS: 1, endMs: START + 6 * HOUR });
  const extraction = extract(readings, { registry });
  const fridge = extraction.cycles.filter((c) => c.deviceId === 'fridge');
  assert.ok(fridge.length >= 6);
  // Cho'qqi qisqa: namuna olish lahzasiga qarab ko'rinadigan balandligi har xil.
  const ratios = fridge.map((c) => c.peakW / c.powerW).sort((a, b) => a - b);
  assert.ok(ratios[ratios.length >> 1] > 1.5, `cho'qqi/barqaror: ${ratios}`);
  assert.ok(fridge.filter((c) => c.startS >= 1).length >= 0.8 * fridge.length);
});

test('submeter rejimi: NILM siz, muzlatgich yeyilishi aniqlanadi', () => {
  const data = run({ days: 7, intervalS: 10, mode: 'submeter', faults: [{ type: 'fridge.compressorWear', strength: 1, startMs: START + 5 * DAY }] });
  assert.equal(data.extraction.mode, 'submeter');
  const rep = replay(data);
  const alert = rep.first((a) => a.deviceId === 'fridge');
  assert.ok(alert && (alert.now - START - 5 * DAY) / HOUR <= 24);
  assert.deepEqual([...new Set(rep.all.map((a) => a.deviceId))], ['fridge']);
});
