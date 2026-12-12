// Cloudflare Worker darajasi: marshrutlar, CORS, IP manzil, Cron va bepul tarif byudjeti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../hisoblagich-worker/src/index.js';
import { createBase, fakeTelegram } from './_baza.mjs';
import { simulate } from '../../hisoblagich/sim/simulator.js';
import { SAMPLE_HOUSE } from '../../hisoblagich/sim/house.js';
import { START, HOUR, MIN } from './_yordam.mjs';

const SITE = 'https://energyvibe.uz';
const DEVICES = SAMPLE_HOUSE.devices.map((d) => ({ kind: d.kind, nominalW: d.nominalW }));

async function setup(vars = {}) {
  const base = await createBase();
  const tg = fakeTelegram();
  const env = {
    DB: base.d1, HM_ALLOWED_ORIGINS: SITE, HM_REGISTRATION: 'open', HM_EVAL_GAP_S: '300',
    TELEGRAM_BOT_TOKEN: 't', TELEGRAM_BOT_USERNAME: 'sinov_bot', TELEGRAM_WEBHOOK_SECRET: 'sir', ...vars,
  };
  // Sinovda: tezroq parol xeshi (base.auth) va soxta Telegram.
  const overrides = { auth: base.auth, api: tg.api, log: () => {} };
  const call = (path, { body, headers = {}, method = 'POST' } = {}) => worker.fetch(new Request(`https://api.test${path}`, {
    method, headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, {}, overrides);
  return { ...base, env, tg, call };
}

const register = (w, login, headers = {}) => w.call('/api/hm', {
  body: { action: 'register', login, password: 'parol-12345', name: 'Sinov', phone: '901234512', consent: true }, headers,
});

test('worker: noma’lum manzil 404, bazasiz 503', async () => {
  const w = await setup();
  assert.equal((await w.call('/api/yoq')).status, 404);
  const response = await worker.fetch(new Request('https://api.test/api/hm', { method: 'POST', body: '{}' }), {}, {});
  assert.equal(response.status, 503);
});

test('worker: CORS faqat ro‘yxatdagi saytga, boshqa saytdan brauzer so‘rovi rad etiladi', async () => {
  const w = await setup();
  const preflight = await w.call('/api/hm', { method: 'OPTIONS', headers: { origin: SITE } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), SITE);
  assert.equal((await w.call('/api/hm', { method: 'OPTIONS', headers: { origin: 'https://yomon.example' } })).status, 403);

  const config = await w.call('/api/hm', { body: { action: 'config' }, headers: { origin: SITE } });
  assert.equal(config.status, 200);
  assert.equal(config.headers.get('access-control-allow-origin'), SITE);
  assert.deepEqual(await config.json(), { registration: true, telegram: true, bot: 'sinov_bot' });
  assert.equal((await w.call('/api/hm', { body: { action: 'config' }, headers: { origin: 'https://yomon.example' } })).status, 403);
  // Telegram webhooki brauzer uchun emas: CORS sarlavhasi qaytmaydi.
  assert.equal((await w.call('/api/telegram', { method: 'OPTIONS', headers: { origin: SITE } })).status, 403);
});

test('worker: IP faqat Cloudflare sarlavhasidan — soxta x-real-ip cheklovni aylanib o‘tolmaydi', async () => {
  const w = await setup();
  const statuses = [];
  for (let i = 0; i < 6; i++) {
    statuses.push((await register(w, `user${i}`, { 'x-real-ip': `10.0.0.${i}`, 'x-forwarded-for': `10.1.0.${i}` })).status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
});

test('worker: kabinet → hisoblagich → ingest → Cron tozalash', async () => {
  const w = await setup();
  const { token } = await (await register(w, 'ali')).json();
  const auth = { authorization: `Bearer ${token}` };
  const meter = await (await w.call('/api/hm', { body: { action: 'meterCreate', label: 'Uy', devices: DEVICES }, headers: auth })).json();

  const now = Date.now();
  const readings = Array.from({ length: 60 }, (_, i) => ({ ts: new Date(now - (60 - i) * 5000).toISOString(), p_w: 300, v_v: 221 }));
  const ingest = await w.call('/api/ingest', { body: readings, headers: { authorization: `Bearer ${meter.apiKey}` } });
  assert.equal(ingest.status, 200);
  assert.equal((await ingest.json()).inserted, 60);
  assert.equal((await w.rows('select 1 from hm_readings')).length, 60);
  const me = await (await w.call('/api/hm', { body: { action: 'me' }, headers: auth })).json();
  assert.ok(me.meters[0].last_reading_ms > now - MIN);

  // 31 kun oldingi paket Cron'da o'chadi, yangisi qoladi.
  await w.exec('insert into hm_chunks (meter_id, start_ms, device_key, data) select id, ?, \'\', \'[]\' from hm_meters', [now - 31 * 24 * HOUR]);
  const fresh = (await w.rows('select 1 from hm_chunks where start_ms > ?', [now - HOUR])).length;
  await worker.scheduled({}, w.env);
  assert.equal((await w.rows('select 1 from hm_chunks where start_ms < ?', [now - 30 * 24 * HOUR])).length, 0);
  assert.equal((await w.rows('select 1 from hm_chunks')).length, fresh);
});

// Bepul tarif: kuniga 100 000 qator yozish va 5 mln o'qish (butun akkaunt uchun).
// Bitta hisoblagich 5 s intervalda, 5 daqiqalik paketlar bilan bir sutka ishlasa, qancha sarflaydi?
test('bepul tarif byudjeti: bitta hisoblagich bir sutkada', async () => {
  const w = await setup({ HM_EVAL_GAP_S: '1' });
  const { token } = await (await register(w, 'ali')).json();
  const meter = await (await w.call('/api/hm', {
    body: { action: 'meterCreate', label: 'Uy', devices: DEVICES }, headers: { authorization: `Bearer ${token}` },
  })).json();

  // Sutka "hozir" bilan tugaydi (server vaqti bo'yicha tekshiruvlar uchun).
  const end = Math.floor(Date.now() / (5 * MIN)) * 5 * MIN;
  const shift = end - (START + 24 * HOUR);
  const readings = simulate({ startMs: START, endMs: START + 24 * HOUR, intervalS: 5, seed: 7, house: SAMPLE_HOUSE }).readings
    .map(({ meterId, ts, ...r }) => ({ ...r, ts: new Date(Date.parse(ts) + shift).toISOString() }));

  const before = { ...w.d1.stats };
  let index = 0;
  for (let to = end - 24 * HOUR + 5 * MIN; index < readings.length; to += 5 * MIN) {
    const batch = [];
    while (index < readings.length && Date.parse(readings[index].ts) < to) batch.push(readings[index++]);
    if (!batch.length) continue;
    await w.exec('update hm_meters set last_eval_ms = null, rate_n = 0');
    const response = await w.call('/api/ingest', { body: batch, headers: { 'x-api-key': meter.apiKey } });
    assert.equal(response.status, 200);
  }
  const written = w.d1.stats.written - before.written;
  const read = w.d1.stats.read - before.read;
  const meters = Math.floor(Math.min(100000 / written, 5000000 / read));
  console.log(`# bir sutka: ${written} yozuv, ${read} o‘qilgan qator → bepul tarifda taxminan ${meters} ta hisoblagich`);
  assert.ok(written < 3000, `yozuvlar: ${written}`);
  assert.ok(meters >= 30, `hisoblagichlar: ${meters}`);
});
