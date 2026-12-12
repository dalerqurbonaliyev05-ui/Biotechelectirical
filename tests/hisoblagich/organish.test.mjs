// 3-bosqich: Telegram orqali qurilmalarni o'rgatish (/organish, /qoshish) va "Yangi qurilma ulandimi?".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBase, fakeTelegram, CONFIG, post } from './_baza.mjs';
import { handleIngest } from '../../hisoblagich-worker/src/hm/ingest.mjs';
import { handlePair } from '../../hisoblagich-worker/src/hm/ulash.mjs';
import { handleUpdate } from '../../hisoblagich-worker/src/hm/bot.mjs';
import { newDeviceCandidate } from '../../hisoblagich-worker/src/hm/evaluate.mjs';
import { findSwitchOn } from '../../hisoblagich-worker/src/hm/organish.mjs';
import { MockNotifier } from '../../hisoblagich/alerts/mock-notifier.js';

const MIN = 60000;

async function world() {
  const base = await createBase();
  const tg = fakeTelegram();
  const notifier = new MockNotifier();
  let clock = Date.now();
  const deps = { ...base, notifier, config: { ...CONFIG, siteUrl: 'https://energyvibe.uz' }, api: tg.api, log: () => {} };
  const ctx = () => ({ ...deps, now: clock });
  const from = { id: 701, first_name: 'Aziz' };
  const say = (text) => handleUpdate({ message: { chat: { id: 701, type: 'private' }, from, text } }, ctx());
  const press = (data) => handleUpdate({ callback_query: { id: 'q', data, message: { message_id: 1, chat: { id: 701, type: 'private' } } } }, ctx());
  const contact = () => handleUpdate({ message: { chat: { id: 701, type: 'private' }, from, contact: { user_id: 701, phone_number: '998901112233' } } }, ctx());
  await say('/royxat');
  await press('reg:consent');
  await contact();
  const code = tg.texts().at(-1).match(/ulash kodi: (\d{6})/)[1];
  const paired = await handlePair(post('/api/ulash', { kod: code, qurilma: 'A1B2C3D4' }, { 'x-real-ip': '10.0.0.1' }), deps);
  const [key] = (await paired.json()).kalitlar;
  const ingest = async (readings) => {
    const response = await handleIngest(post('/api/ingest', readings, { authorization: `Bearer ${key}` }), { ...deps, now: clock });
    return response.json();
  };
  const buttons = () => tg.calls.filter((c) => c.method === 'sendMessage').at(-1).body.reply_markup?.inline_keyboard.flat() ?? [];
  const button = (re) => buttons().find((b) => re.test(b.text))?.callback_data;
  return { ...base, tg, notifier, say, press, ingest, buttons, button, last: () => tg.texts().at(-1), at: (ms) => { clock = ms; }, now: () => clock };
}

/** Har soniyada o'qishlar: fon 120 Vt, `extra(ms)` qo'shimcha [P, PF]. */
function series(fromMs, seconds, extra = () => null) {
  const out = [];
  for (let s = 0; s < seconds; s++) {
    const ms = fromMs + s * 1000;
    const add = extra(ms);
    const p = 120 + (add ? add[0] : 0);
    const q = 120 * Math.tan(Math.acos(0.9)) + (add ? add[0] * Math.tan(Math.acos(add[1])) : 0);
    out.push({ ts: new Date(ms).toISOString(), p_w: p, v_v: 228, f_hz: 50, pf: Math.round((p / Math.hypot(p, q)) * 100) / 100 });
  }
  return out;
}

test('/organish: o‘chiring → turini tanlang → yoqing → "Bu fenmi?" → ro‘yxatga o‘lchangan quvvat bilan yoziladi', async () => {
  const w = await world();
  const t0 = Math.floor((Date.now() - 30 * MIN) / 1000) * 1000;
  w.at(t0);
  await w.say('/organish');
  assert.match(w.last(), /hamma qurilmalarni o‘chiring/);
  await w.press(w.button(/O‘chirdim/));
  assert.match(w.last(), /Qaysi qurilmani yoqasiz/);
  await w.press(w.button(/^Fen/));
  assert.match(w.last(), /Fen \(soch quritgich\) ni hozir yoqing/);
  const yoqdim = w.button(/Yoqdim/);

  // Ma'lumot hali kelmagan
  w.at(t0 + 30000);
  await w.press(yoqdim);
  assert.match(w.last(), /hali kelmadi/);

  // Fen t0+20 s da yoqildi, 1750 Vt, PF 0,99; o'qishlar 3 daqiqa (ESP32 har daqiqada yuboradi).
  for (let k = 0; k < 3; k++) {
    w.at(t0 + (k + 1) * MIN + 2000);
    const r = await w.ingest(series(t0 - 2 * MIN + k * MIN, 60, (ms) => (ms >= t0 + 20000 && ms < t0 + 150000 ? [1750, 0.99] : null)));
    assert.equal(r.rejected.length, 0, JSON.stringify(r.rejected));
  }
  await w.ingest(series(t0 + MIN, 60, (ms) => (ms < t0 + 150000 ? [1750, 0.99] : null)));
  w.at(t0 + 2 * MIN + 5000);
  await w.press(yoqdim);
  assert.match(w.last(), /Yangi yuk topildi: 1750 Vt, PF 0,99/);
  assert.match(w.last(), /Bu Fen \(soch quritgich\)mi\?/);
  await w.press(w.button(/Ha/));
  assert.match(w.last(), /Saqlandi: Fen \(soch quritgich\) — 1750 Vt/);
  assert.ok(w.buttons().some((b) => b.text === '✓ Fen (soch quritgich)'), 'o‘rgatilgan qurilma belgilangan');

  const [device] = await w.rows('select device_key, kind, nominal_w, confirmed from hm_devices');
  assert.deepEqual(device, { device_key: 'hairdryer', kind: 'hairdryer', nominal_w: 1750, confirmed: 1 });

  // Qayta o'rgatilsa — yangi yozuv emas, o'sha qurilma yangilanadi (bir marta so'raladi).
  const meterId = (await w.rows('select public_id from hm_meters'))[0].public_id;
  await w.press(`lr:h:${meterId}:hairdryer:1700`);
  assert.equal((await w.rows('select * from hm_devices')).length, 1);
  await w.press(w.button(/Tugatdim/));
  assert.match(w.last(), /Ro‘yxatda 1 ta qurilma bor/);
});

test('soxta yoki eskirgan tugmalar zarar qilmaydi', async () => {
  const w = await world();
  await w.press('lr:h:m_begona0000000000000:hairdryer:1700');
  await w.press('lr:k:m_begona0000000000000:noma');
  assert.equal((await w.rows('select * from hm_devices')).length, 0);
  const meterId = (await w.rows('select public_id from hm_meters'))[0].public_id;
  await w.press(`lr:h:${meterId}:hairdryer:99999999`);
  await w.press(`lr:h:${meterId}:tv:100`);
  assert.equal((await w.rows('select * from hm_devices')).length, 0);
  await w.press(`lr:y:${meterId}:hairdryer:${Math.floor((w.now() - 60 * MIN) / 1000).toString(36)}`);
  assert.match(w.last(), /eskirgan/);
});

test('findSwitchOn: yoqilishdan oldingi sakrashlarni hisobga olmaydi', () => {
  const t0 = Date.parse('2026-12-01T10:00:00Z');
  const rows = [];
  for (let s = 0; s < 600; s++) {
    const ms = t0 + s * 1000;
    const p = 120 + (s >= 60 && s < 200 ? 2000 : 0) + (s >= 400 ? 600 : 0);
    rows.push([ms, '', p, 228, 50, null]);
  }
  const found = findSwitchOn(rows, 'm', t0 + 390000);
  assert.equal(Math.round(found.cycle.powerW), 600);
});

test('takrorlanayotgan noma’lum yuk — "Yangi qurilma ulandimi?" bir marta so‘raladi', () => {
  const at = Date.parse('2026-12-10T10:00:00Z');
  const cycle = (h, w, kind = 'unknown') => ({ kind, onMs: at - h * 3600000, offMs: at - h * 3600000 + 60000, powerW: w });
  const cycles = [cycle(30, 1450), cycle(20, 1500), cycle(5, 1530), cycle(3, 400), cycle(2, 2000, 'kettle')];
  const found = newDeviceCandidate(cycles, [], at);
  assert.deepEqual(found, { watts: 1500, count: 3 });
  assert.equal(newDeviceCandidate(cycles, [{ w: 1520, atMs: at - 1000 }], at), null);
  assert.equal(newDeviceCandidate(cycles.slice(1), [], at), null);
  // 7 kundan eskilari hisobga olinmaydi
  assert.equal(newDeviceCandidate([cycle(200, 1500), cycle(190, 1500), cycle(5, 1500)], [], at), null);
});
