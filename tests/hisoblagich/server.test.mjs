// Server qismi haqiqiy SQL migratsiyalari bilan sinaladi (_baza.mjs). Oldin: npm install (shu papkada).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBase, fakeTelegram, CONFIG, post } from './_baza.mjs';
import { handleAccount } from '../../api/_hm/account.mjs';
import { handleIngest } from '../../api/_hm/ingest.mjs';
import { handleUpdate } from '../../api/_hm/bot.mjs';
import { handleWebhook } from '../../api/_hm/webhook.mjs';
import { TelegramNotifier } from '../../api/_hm/telegram.mjs';
import { normalizePhone, maskPhone, sha256 } from '../../api/_hm/util.mjs';
import { simulate } from '../../hisoblagich/sim/simulator.js';
import { SAMPLE_HOUSE } from '../../hisoblagich/sim/house.js';
import { csvReplay } from '../../hisoblagich/adapters/csv-replay.js';
import { pushReadings } from '../../hisoblagich/adapters/http-push.js';
import { START, HOUR, MIN } from './_yordam.mjs';

const DEVICES = SAMPLE_HOUSE.devices.map((d) => ({ kind: d.kind, nominalW: d.nominalW }));
const quiet = () => {};

async function world(config = {}) {
  const base = await createBase();
  const tg = fakeTelegram();
  const deps = { ...base, config: { ...CONFIG, ...config }, api: tg.api, notifier: new TelegramNotifier(tg.api), log: quiet };

  async function call(body, token, ip = '10.0.0.1') {
    const headers = { 'x-real-ip': ip, ...(token && { authorization: `Bearer ${token}` }) };
    const response = await handleAccount(post('/api/hm', body, headers), deps);
    return { status: response.status, ...await response.json() };
  }

  async function ingest(key, body, now) {
    const response = await handleIngest(post('/api/ingest', body, { authorization: `Bearer ${key}` }), { ...deps, now });
    return { status: response.status, ...await response.json() };
  }

  /** Ro'yxatdan o'tgan egasi, hisoblagichi bilan. */
  async function owner(login = 'sinov', phone = '90 123 45 12', ip = '10.0.0.1') {
    const { token } = await call({ action: 'register', login, password: 'parol-12345', name: 'Sinovchi', phone, consent: true }, null, ip);
    const meter = await call({ action: 'meterCreate', label: 'Uy', devices: DEVICES }, token);
    return { token, meter: meter.id, key: meter.apiKey };
  }

  const say = (chat, text) => handleUpdate({ message: { chat: { id: chat, type: 'private' }, from: { id: chat }, text } }, deps);
  const press = (chat, data) => handleUpdate({ callback_query: { id: 'q', data, message: { message_id: 1, chat: { id: chat, type: 'private' } } } }, deps);
  const contact = (chat, phone, userId = chat) => handleUpdate({
    message: { chat: { id: chat, type: 'private' }, from: { id: chat }, contact: { user_id: userId, phone_number: phone } },
  }, deps);
  const linkCode = async (token) => new URL((await call({ action: 'link' }, token)).url).searchParams.get('start');
  const linked = async (chat) => (await base.rows('select 1 from hm_owners where telegram_chat_id = $1 and consent_at is not null', [chat])).length === 1;

  async function link(token, chat = 777, phone = '998901234512') {
    await say(chat, `/start ${await linkCode(token)}`);
    await press(chat, 'consent');
    await contact(chat, phone);
  }

  return { ...base, tg, deps, call, ingest, owner, say, press, contact, linkCode, linked, link };
}

/** Simulyatordagi o'qishlar, real qurilma yuboradigan ko'rinishda. */
function feed({ from, to, faults = [], intervalS = 5 }) {
  return simulate({ startMs: from, endMs: to, intervalS, seed: 7, house: SAMPLE_HOUSE, faults }).readings
    .map(({ meterId, ...reading }) => reading);
}

/** 5 daqiqalik portsiyalar bilan yuboradi; har portsiyadan keyin tahlil ishlaydi. */
async function stream(w, key, readings, from, stepMs = 5 * MIN) {
  let index = 0;
  for (let end = from + stepMs; index < readings.length; end += stepMs) {
    const batch = [];
    while (index < readings.length && Date.parse(readings[index].ts) < end) batch.push(readings[index++]);
    if (!batch.length) continue;
    const result = await w.ingest(key, batch, Date.parse(batch.at(-1).ts));
    assert.equal(result.status, 200);
  }
}

const reading = (ms, extra = {}) => ({ ts: new Date(ms).toISOString(), p_w: 100, v_v: 220, ...extra });

test('telefon: E.164 ga keltiriladi va hech qachon to‘liq ko‘rsatilmaydi', () => {
  assert.equal(normalizePhone('90 123-45-12'), '+998901234512');
  assert.equal(normalizePhone('+998 (90) 123 45 12'), '+998901234512');
  assert.equal(normalizePhone('998901234512'), '+998901234512');
  assert.equal(normalizePhone('+998 90 123'), null);
  assert.equal(normalizePhone('abc'), null);
  assert.equal(maskPhone('+998901234512'), '+998 90 *** ** 12');
});

test('hisob: ro‘yxatdan o‘tish, cheklovlar, API kalit faqat xesh ko‘rinishida saqlanadi', async () => {
  const w = await world({ maxMeters: 2 });
  const form = { action: 'register', login: 'ali', password: 'parol-12345', name: 'Ali', phone: '901234512', consent: true };
  assert.equal((await w.call({ ...form, consent: false })).status, 400);
  assert.equal((await w.call({ ...form, password: '123' })).status, 400);
  assert.equal((await w.call({ ...form, phone: '+7 900 000 00 00' })).status, 400);
  const registered = await w.call(form);
  assert.equal(registered.status, 200);
  assert.equal((await w.call(form)).status, 409);

  const first = await w.call({ action: 'meterCreate', label: 'Uy', devices: DEVICES }, registered.token);
  assert.match(first.apiKey, /^hm_[\w-]{40,}$/);
  const [stored] = await w.rows('select api_key_hash from hm_meters');
  assert.equal(stored.api_key_hash, sha256(first.apiKey));
  assert.equal((await w.call({ action: 'meterCreate', label: 'Yana' }, registered.token)).status, 409);

  const me = await w.call({ action: 'me' }, registered.token);
  assert.equal(me.phone, '+998 90 *** ** 12');
  assert.equal(me.meters[0].devices.length, DEVICES.length);
  assert.equal((await w.call({ action: 'me' }, 'soxta')).status, 401);

  const second = await w.owner('vali', '901112233', '10.0.0.2');
  assert.equal((await w.call({ action: 'meterDelete', meter: first.id }, second.token)).status, 404, 'birovning hisoblagichi');
  const third = await w.call({ ...form, login: 'uchinchi' }, null, '10.0.0.3');
  assert.equal((await w.call({ action: 'meterCreate', label: 'Uy' }, third.token)).status, 409, 'umumiy chegara');

  assert.equal((await w.call({ action: 'accountDelete' }, registered.token)).status, 200);
  assert.equal((await w.rows('select 1 from hm_meters where public_id = $1', [first.id])).length, 0);
});

test('hisob: yopiq ro‘yxat va parol taxmin qilishga cheklov', async () => {
  const closed = await world({ registrationOpen: false });
  assert.equal((await closed.call({ action: 'register', login: 'ali', password: 'parol-12345', name: 'A', phone: '901234512', consent: true })).status, 403);

  const w = await world();
  await w.owner();
  const statuses = [];
  for (let i = 0; i < 12; i++) statuses.push((await w.call({ action: 'login', login: 'sinov', password: 'notogri-parol' })).status);
  assert.ok(statuses.slice(0, 9).every((s) => s === 401));
  assert.equal(statuses.at(-1), 429);
});

test('baza: brauzer rollari jadval va funksiyalarga kira olmaydi', async () => {
  const w = await world();
  await w.owner();
  for (const role of ['anon', 'authenticated']) {
    await w.pg.exec(`set role ${role}`);
    await assert.rejects(w.pg.query('select * from public.hm_owners'), /permission denied/);
    await assert.rejects(w.pg.query("select public.hm_meter_auth('x')"), /permission denied/);
    await w.pg.exec('reset role');
  }
});

test('ingest: kalit, tekshiruv sabablari, takroriy va tartibsiz o‘qishlar', async () => {
  const w = await world();
  const { key, meter } = await w.owner();
  const now = START + HOUR;
  assert.equal((await w.ingest('hm_noto‘g‘ri'.replace(/[^\w]/g, ''), [reading(now)], now)).status, 401);
  assert.equal((await w.ingest(key, { p_w: 1 }, now)).status, 400);
  assert.equal((await w.ingest(key, Array.from({ length: 501 }, (_, i) => reading(now - i * 1000)), now)).status, 413);

  const mixed = await w.ingest(key, [
    reading(now - 10000),
    reading(now - 30000),                         // tartibsiz kelgan
    reading(now - 20000, { p_w: -5 }),
    reading(now + HOUR),                          // kelajak
    reading(now - 40000, { p_w: 'ko‘p' }),
    reading(now - 50000, { meterId: 'boshqa' }),
    reading(now - 40 * 24 * HOUR),
  ], now);
  assert.equal(mixed.status, 200);
  assert.equal(mixed.inserted, 2);
  assert.deepEqual(mixed.rejected.map((r) => r.index), [2, 3, 4, 5, 6]);
  assert.ok(mixed.rejected.every((r) => r.reason));

  const again = await w.ingest(key, [reading(now - 10000), reading(now - 30000, { meterId: meter })], now);
  assert.equal(again.inserted, 0);
  assert.equal(again.duplicates, 2);
  const [{ n }] = await w.rows('select sum(n)::int as n from hm_readings_hourly');
  assert.equal(n, 2, 'takror soatlik agregatni oshirmaydi');
  assert.equal((await w.ingest(key, [reading(now, { p_w: -1 })], now)).status, 422);
});

test('ingest: tahlil xatosi qabulni bekor qilmaydi', async () => {
  const w = await world();
  const { key } = await w.owner();
  const broken = { rpc: (name, args) => (name === 'hm_claim_eval' ? Promise.reject(new Error('uzildi')) : w.db.rpc(name, args)) };
  const response = await handleIngest(post('/api/ingest', [reading(START)], { 'x-api-key': key }), { ...w.deps, db: broken, now: START });
  assert.equal(response.status, 200);
  assert.equal((await w.rows('select 1 from hm_readings')).length, 1);
});

test('ulash: o‘z raqami bilan ulanadi va sinov xabari keladi', async () => {
  const w = await world();
  const { token } = await w.owner();
  await w.link(token);
  assert.ok(await w.linked(777));
  assert.match(w.tg.texts().at(-1), /Ulandi/);
  assert.equal((await w.call({ action: 'me' }, token)).linked, true);
});

test('ulash: boshqa odamning kontakti va mos kelmagan raqam rad etiladi', async () => {
  const w = await world();
  const { token } = await w.owner();
  const code = await w.linkCode(token);
  await w.say(777, `/start ${code}`);
  await w.contact(777, '998901234512');
  assert.ok(!await w.linked(777), 'roziliksiz ulanmaydi');
  await w.press(777, 'consent');
  await w.contact(777, '998901234512', 999);
  assert.ok(!await w.linked(777), 'birovning kontakti');
  for (let i = 0; i < 3; i++) await w.contact(777, '998909999999');
  await w.contact(777, '998901234512');
  assert.ok(!await w.linked(777), '3 xatodan keyin kod bekor');
  assert.ok(w.tg.texts().every((t) => !t.includes('901234512')), 'raqam xabarda chiqmaydi');
});

test('ulash: muddati o‘tgan yoki boshqa chat ochgan kod ishlamaydi', async () => {
  const w = await world();
  const { token } = await w.owner();
  const code = await w.linkCode(token);
  await w.say(777, `/start ${code}`);
  await w.say(888, `/start ${code}`);
  assert.match(w.tg.texts().at(-1), /eskirgan/);
  await w.press(888, 'consent');
  await w.contact(888, '998901234512');
  assert.ok(!await w.linked(888));

  const expired = await w.linkCode(token);
  await w.pg.exec("update hm_link_codes set expires_at = now() - interval '1 second'");
  await w.say(777, `/start ${expired}`);
  assert.match(w.tg.texts().at(-1), /eskirgan/);
});

test('webhook: sirsiz so‘rov rad etiladi', async () => {
  const w = await world();
  const update = { message: { chat: { id: 5, type: 'private' }, from: { id: 5 }, text: '/yordam' } };
  const bad = await handleWebhook(post('/api/telegram', update, { 'x-telegram-bot-api-secret-token': 'xato' }), w.deps);
  assert.equal(bad.status, 403);
  assert.equal(w.tg.calls.length, 0);
  const good = await handleWebhook(post('/api/telegram', update, { 'x-telegram-bot-api-secret-token': CONFIG.webhookSecret }), w.deps);
  assert.equal(good.status, 200);
  assert.match(w.tg.texts()[0], /\/holat/);
});

// Dazmol qoidasi o'rganish davrisiz ishlaydi: bir necha soatlik oqim yetarli.
const FROM = START + 9 * HOUR;
const IRON = START + 10 * HOUR;
const ironFeed = () => feed({ from: FROM, to: IRON + 2 * HOUR, faults: [{ type: 'iron.leftOn', strength: 1, startMs: IRON }] });

test('signal: dazmol unutilsa Telegramga tugmali xabar boradi, javob qayd etiladi', async () => {
  const w = await world({ evalGapS: 0 });
  const { token, key } = await w.owner();
  await w.link(token);
  const before = w.tg.calls.length;
  await stream(w, key, ironFeed(), FROM);

  const sent = w.tg.calls.slice(before).filter((c) => c.method === 'sendMessage' && /Dazmol/i.test(c.body.text));
  assert.ok(sent.length >= 1 && sent.length <= 2, `ogohlantirish va qizil, spamsiz: ${sent.length}`);
  const red = sent.at(-1).body;
  assert.match(red.text, /🔴/);
  assert.match(red.text, /Bu tashxis emas/);
  const buttons = red.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
  assert.ok(buttons.every((data) => /^fb:\d+:(ack|electrician|false)$/.test(data)), 'qizilda “sokin” yo‘q');
  assert.ok((await w.rows("select 1 from hm_notifications where status = 'sent'")).length >= 1);

  await w.press(31337, buttons[0]);
  assert.equal((await w.rows('select 1 from hm_feedback')).length, 0, 'begona chat javob bera olmaydi');
  await w.press(777, buttons.find((d) => d.endsWith('electrician')));
  assert.deepEqual(await w.rows('select verdict from hm_feedback'), [{ verdict: 'electrician' }]);

  await w.say(777, '/holat');
  assert.match(w.tg.texts().at(-1), /Dazmol/i);
  await w.say(777, '/elektrik');
  assert.match(w.tg.texts().at(-1), /Boshlangan/);
});

test('signal: /stop dan keyin xabar kelmaydi, hisobni o‘chirish ishlaydi', async () => {
  const w = await world({ evalGapS: 0 });
  const { token, key } = await w.owner();
  await w.link(token);
  await w.say(777, '/stop');
  const before = w.tg.calls.length;
  await stream(w, key, ironFeed(), FROM);
  assert.equal(w.tg.calls.length, before);
  assert.ok((await w.rows('select 1 from hm_alerts')).length >= 1, 'tahlil davom etadi');
  await w.press(777, 'delete:yes');
  assert.equal((await w.rows('select 1 from hm_owners')).length, 0);
  assert.equal((await w.rows('select 1 from hm_readings')).length, 0);
});

test('signal: Telegram xatosi qayd etiladi va qayta uriniladi; bloklagan chat uziladi', async () => {
  const w = await world({ evalGapS: 0 });
  const { token, key } = await w.owner();
  await w.link(token);
  const readings = ironFeed();
  const middle = IRON + 50 * MIN;
  const early = readings.filter((r) => Date.parse(r.ts) < middle);

  w.tg.fail(500);
  await stream(w, key, early, FROM);
  const failed = await w.rows("select 1 from hm_notifications where status = 'failed'");
  assert.ok(failed.length > 1, 'har tahlilda qayta uriniladi');

  w.tg.recover();
  await stream(w, key, readings.filter((r) => Date.parse(r.ts) >= middle && Date.parse(r.ts) < middle + 10 * MIN), middle);
  assert.ok((await w.rows("select 1 from hm_notifications where status = 'sent'")).length >= 1);

  await w.link(token); // qayta ulash signal tarixini tozalaydi
  w.tg.fail(403, 'Forbidden: bot was blocked by the user');
  const late = middle + 10 * MIN;
  await stream(w, key, readings.filter((r) => Date.parse(r.ts) >= late && Date.parse(r.ts) < late + 10 * MIN), late);
  assert.ok(!await w.linked(777));
});

// Eng nozik joy: server 14 kunlik xom ma'lumotni qayta o'qimaydi, sikl va soatlik agregatlardan yig'adi.
// Brauzer demosidagi (senariy.test.mjs) chegaralar shu yo'lda ham bajarilishi kerak.
test('server tahlili: sog‘lom kunlarda jim, muzlatgich yeyilishi 24 soatda sariq, 72 soatda qizil', async () => {
  const w = await world({ evalGapS: 0 });
  const { key } = await w.owner();
  const day = 24 * HOUR;
  const wear = START + 5 * day;
  const readings = feed({ from: START, to: START + 8 * day, intervalS: 10, faults: [{ type: 'fridge.compressorWear', strength: 1, startMs: wear }] });

  const seen = new Map(); // "daraja:kalit" → birinchi ko'ringan vaqt
  let index = 0;
  for (let end = START + HOUR; index < readings.length; end += HOUR) {
    const batch = [];
    while (index < readings.length && Date.parse(readings[index].ts) < end) batch.push(readings[index++]);
    await w.pg.exec('delete from hm_rate'); // 8 kun bir daqiqada yuborilyapti: tezlik cheklovi bu testga tegishli emas
    assert.equal((await w.ingest(key, batch, Date.parse(batch.at(-1).ts))).status, 200);
    for (const a of await w.rows('select key, device_key, level from hm_alerts where resolved_at is null')) {
      const id = `${a.level}:${a.device_key}:${a.key}`;
      if (!seen.has(id)) seen.set(id, end);
    }
  }

  const first = (level, device) => Math.min(...[...seen].filter(([id]) => id.startsWith(`${level}:${device}`)).map(([, at]) => at));
  const early = [...seen].filter(([, at]) => at <= wear).map(([id]) => id);
  assert.ok(early.filter((id) => id.startsWith('red')).length === 0, `nosozlikdan oldin qizil: ${early}`);
  assert.ok(early.length <= 1, `nosozlikdan oldin: ${early}`);
  const yellow = (Math.min(first('yellow', 'fridge'), first('red', 'fridge')) - wear) / HOUR;
  const red = (first('red', 'fridge') - wear) / HOUR;
  assert.ok(yellow > 0 && yellow <= 24, `sariq: ${yellow} soat`);
  assert.ok(red <= 72, `qizil: ${red} soat`);

  const [{ snapshot, engine_state: state }] = await w.rows('select snapshot, engine_state from hm_meters');
  assert.equal(snapshot.learning.ready, true, 'o‘rganish davri tugagan deb hisoblanadi');
  assert.ok(state);
  const [{ baseline_json: baseline }] = await w.rows("select baseline_json from hm_devices where device_key = 'fridge'");
  assert.ok(baseline, 'muzlatgich bazasi saqlangan');
});

test('CSV → server: adapterlar haqiqiy ingest bilan, takror yuborish zarar qilmaydi', async () => {
  const w = await world();
  const { key } = await w.owner();
  const csv = ['ts,p_w,v_v', ...Array.from({ length: 800 }, (_, i) => `${new Date(START + i * 10000).toISOString()},120,221`), `${new Date(START).toISOString()},-1,221`].join('\n');
  const source = csvReplay(csv);
  const send = (url, options) => handleIngest(post('/api/ingest', options.body, { authorization: options.headers.Authorization }), { ...w.deps, now: START + 800 * 10000 });
  const options = { url: '/api/ingest', apiKey: key, fetch: send };
  const first = await pushReadings(source.batches(), options);
  assert.equal(first.inserted, 800);
  assert.equal(source.errors.length, 1, 'yaroqsiz qator yuborilmaydi');
  const second = await pushReadings(source.batches(), options);
  assert.equal(second.inserted, 0);
  assert.equal(second.duplicates, 800);
});

test('server tahlili: oflayn bo‘lib to‘plab yuborilgan soatlar ham sikllarga ajratiladi', async () => {
  const w = await world({ evalGapS: 0 });
  const { key } = await w.owner();
  const readings = feed({ from: START + 6 * HOUR, to: START + 16 * HOUR, intervalS: 10 });
  const upTo = (hour) => readings.findIndex((r) => Date.parse(r.ts) >= START + hour * HOUR);
  // Bir portsiya to'plami: tahlil faqat oxirgi so'rovdan keyin ishlaydi (serverdagi oraliq cheklovi kabi).
  const send = async (batch) => {
    for (let i = 0; i < batch.length; i += 500) {
      const last = i + 500 >= batch.length;
      await w.pg.exec(`update hm_meters set last_eval_at = ${last ? 'null' : "now() + interval '1 hour'"}`);
      assert.equal((await w.ingest(key, batch.slice(i, i + 500), Date.parse(batch.at(-1).ts))).status, 200);
    }
  };
  await send(readings.slice(0, upTo(8)));       // jonli
  // Ochiq qolgan sikl oynani o'zi kengaytirmasin — aynan uzilish holati tekshirilsin.
  await w.pg.exec("update hm_events set ts_off = ts_on + interval '1 minute' where ts_off is null");
  await send(readings.slice(upTo(8)));          // 8 soatlik to'plam
  const [{ n }] = await w.rows("select count(*)::int as n from hm_events where ts_on >= $1 and ts_on < $2",
    [new Date(START + 9 * HOUR).toISOString(), new Date(START + 13 * HOUR).toISOString()]);
  assert.ok(n >= 5, `9:00–13:00 oralig‘idagi sikllar: ${n}`);
});
