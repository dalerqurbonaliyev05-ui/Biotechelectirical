// 3-bosqich: Telegram orqali ro'yxatdan o'tish, /kabinet havolasi va /kalit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBase, fakeTelegram, CONFIG, post } from './_baza.mjs';
import { handleAccount } from '../../hisoblagich-worker/src/hm/account.mjs';
import { handleIngest } from '../../hisoblagich-worker/src/hm/ingest.mjs';
import { handleUpdate } from '../../hisoblagich-worker/src/hm/bot.mjs';
import { handlePair } from '../../hisoblagich-worker/src/hm/ulash.mjs';

async function world(config = {}) {
  const base = await createBase();
  const tg = fakeTelegram();
  const deps = { ...base, config: { ...CONFIG, siteUrl: 'https://energyvibe.uz', ...config }, api: tg.api, log: () => {} };
  const from = (id) => ({ id, first_name: 'Aziz', last_name: 'Karimov' });
  const say = (chat, text) => handleUpdate({ message: { chat: { id: chat, type: 'private' }, from: from(chat), text } }, deps);
  const press = (chat, data) => handleUpdate({ callback_query: { id: 'q', data, message: { message_id: 1, chat: { id: chat, type: 'private' } } } }, deps);
  const contact = (chat, phone, userId = chat) => handleUpdate({
    message: { chat: { id: chat, type: 'private' }, from: from(chat), contact: { user_id: userId, phone_number: phone } },
  }, deps);
  const call = async (body, token) => {
    const response = await handleAccount(post('/api/hm', body, { 'x-real-ip': '10.0.0.9', ...(token && { authorization: `Bearer ${token}` }) }), deps);
    return { status: response.status, ...await response.json() };
  };
  const last = () => tg.texts().at(-1);
  const keyIn = (text) => text.match(/\bhm_[A-Za-z0-9_-]{20,}/)?.[0];
  const codeIn = (text) => text.match(/ulash kodi: (\d{6})/)?.[1];
  // ESP32 sozlash sahifasi qiladigan so'rov
  const pair = async (kod, qurilma = 'A1B2C3D44F2A', kanallar, ip = '10.0.0.7') => {
    const response = await handlePair(post('/api/ulash', { kod, qurilma, ...(kanallar && { kanallar }) }, { 'x-real-ip': ip }), deps);
    return { status: response.status, ...await response.json() };
  };
  async function register(chat = 501, phone = '998901112233') {
    await say(chat, '/royxat');
    await press(chat, 'reg:consent');
    await contact(chat, phone);
    return last();
  }
  return { ...base, tg, deps, say, press, contact, call, last, keyIn, codeIn, pair, register };
}

test('Telegram: /royxat → rozilik → raqam → hisob va 6 xonali ulash kodi', async () => {
  const w = await world();
  await w.say(501, '/royxat');
  assert.match(w.last(), /Nima saqlanadi/);
  assert.equal(w.tg.calls.at(-1).body.reply_markup.inline_keyboard[0][0].callback_data, 'reg:consent');

  // Rozilik bermasdan raqam yuborilsa — hisob ochilmaydi
  await w.contact(501, '998901112233');
  assert.equal((await w.rows('select * from hm_owners')).length, 0);

  await w.press(501, 'reg:consent');
  await w.contact(501, '998901112233');
  const reply = w.last();
  assert.match(reply, /Ro‘yxatdan o‘tdingiz/);
  assert.match(reply, /EnergyVibe-/);
  const code = w.codeIn(reply);
  assert.ok(code, 'kod xabarda bo‘lishi kerak');
  assert.equal(w.keyIn(reply), undefined, 'API kalit endi chatda ko‘rsatilmaydi');
  assert.equal((await w.rows('select * from hm_meters')).length, 0, 'hisoblagich kod kiritilganda ochiladi');

  const [owner] = await w.rows('select login, display_name, phone_e164, telegram_chat_id, consent_ms from hm_owners');
  assert.equal(owner.login, 'tg501');
  assert.equal(owner.display_name, 'Aziz Karimov');
  assert.equal(owner.phone_e164, '+998901112233');
  assert.equal(owner.telegram_chat_id, 501);
  assert.ok(owner.consent_ms > 0);
  // bazada kodning o'zi yo'q
  assert.equal((await w.rows('select 1 from hm_pair_codes where code_hash = $1', [code])).length, 0);

  // ESP32 kod bilan kalit oladi va u ishlaydi
  const paired = await w.pair(code);
  assert.equal(paired.status, 200);
  assert.equal(paired.kalitlar.length, 1);
  assert.match(w.last(), /Hisoblagich ulandi/);
  const response = await handleIngest(post('/api/ingest', [{ ts: new Date().toISOString(), p_w: 300, v_v: 221 }], { authorization: `Bearer ${paired.kalitlar[0]}` }), w.deps);
  assert.equal(response.status, 200);
});

test('Telegram: boshqa odamning kontakti va chet raqami rad etiladi', async () => {
  const w = await world();
  await w.say(502, '/royxat');
  await w.press(502, 'reg:consent');
  await w.contact(502, '998901112233', 999);
  assert.match(w.last(), /Faqat o‘z raqamingizni/);
  await w.contact(502, '79161234567');
  assert.match(w.last(), /\+998/);
  assert.equal((await w.rows('select * from hm_owners')).length, 0);
});

test('Telegram: ro‘yxat yopiq bo‘lsa va qayta /royxat', async () => {
  const closed = await world({ registrationOpen: false });
  await closed.say(503, '/royxat');
  assert.match(closed.last(), /yopiq/);

  const w = await world();
  await w.register(504);
  await w.say(504, '/royxat');
  assert.match(w.last(), /allaqachon/);
  // /stop → faqat chatni uzish → /royxat: o'sha hisob qayta ulanadi, ikkinchi hisob ochilmaydi
  await w.say(504, '/stop');
  await w.press(504, 'delete:no');
  await w.register(504);
  assert.match(w.last(), /qayta ulandi/);
  assert.equal((await w.rows('select * from hm_owners')).length, 1);
});

test('Telegram: /kabinet havolasi bir marta ishlaydi; /kalit eski kalitni bekor qiladi', async () => {
  const w = await world();
  const firstKey = (await w.pair(w.codeIn(await w.register(505)))).kalitlar[0];

  await w.say(505, '/kabinet');
  const code = new URL(w.last().match(/https:\S+/)[0]).hash.replace('#kod=', '');
  const ok = await w.call({ action: 'codeLogin', code });
  assert.equal(ok.status, 200);
  assert.ok(ok.token);
  assert.equal((await w.call({ action: 'me' }, ok.token)).login, 'tg505');
  assert.equal((await w.call({ action: 'codeLogin', code })).status, 401, 'kod ikkinchi marta ishlamaydi');
  assert.equal((await w.call({ action: 'codeLogin', code: 'tasodifiy' })).status, 401);

  await w.say(505, '/kalit');
  const newKey = w.keyIn(w.last());
  assert.ok(newKey && newKey !== firstKey);
  const send = (key) => handleIngest(post('/api/ingest', [{ ts: new Date().toISOString(), p_w: 100 }], { authorization: `Bearer ${key}` }), w.deps);
  assert.equal((await send(firstKey)).status, 401);
  assert.equal((await send(newKey)).status, 200);
});

test('Telegram: ulanmagan chatda /kabinet va /kalit ishlamaydi', async () => {
  const w = await world();
  await w.say(506, '/kabinet');
  assert.match(w.last(), /ulanmagan/);
  await w.say(506, '/kalit');
  assert.match(w.last(), /ulanmagan/);
});

test('Ulash: kod bir marta ishlaydi, eskiradi, yangisi eskisini bekor qiladi', async () => {
  const w = await world();
  const first = w.codeIn(await w.register(507));
  await w.say(507, '/hisoblagich');
  const second = w.codeIn(w.last());
  assert.ok(second && second !== first);
  assert.equal((await w.pair(first)).status, 401, 'eski kod bekor');
  assert.equal((await w.pair(second)).status, 200);
  assert.equal((await w.pair(second)).status, 401, 'kod ikkinchi marta ishlamaydi');
  assert.equal((await w.pair('12345')).status, 400);
  assert.equal((await w.pair('123456', 'yomon id!')).status, 400);

  await w.say(507, '/hisoblagich');
  const late = w.codeIn(w.last());
  await w.exec('update hm_pair_codes set expires_ms = 1');
  assert.equal((await w.pair(late)).status, 401, 'muddati o‘tgan');
});

test('Ulash: o‘sha ESP32 qayta sozlansa yangi hisoblagich ochilmaydi, eski kalit bekor', async () => {
  const w = await world();
  const one = await w.pair(w.codeIn(await w.register(508)));
  await w.say(508, '/hisoblagich');
  const again = await w.pair(w.codeIn(w.last()));
  assert.equal(again.status, 200);
  assert.equal((await w.rows('select * from hm_meters')).length, 1);
  assert.equal(again.hisoblagichlar[0].id, one.hisoblagichlar[0].id);
  assert.match(w.last(), /qayta ulandi/);
  const send = (key) => handleIngest(post('/api/ingest', [{ ts: new Date().toISOString(), p_w: 100 }], { authorization: `Bearer ${key}` }), w.deps);
  assert.equal((await send(one.kalitlar[0])).status, 401);
  assert.equal((await send(again.kalitlar[0])).status, 200);
});

test('Ulash: bir nechta kanal — har biri alohida hisoblagich, 3 faza belgisi', async () => {
  const w = await world({ maxPerOwner: 4 });
  const res = await w.pair(w.codeIn(await w.register(509)), 'ABCDEF012345',
    [{ nomi: 'Kirish', faza: 3 }, { nomi: 'Kompressor', faza: 1 }]);
  assert.equal(res.status, 200);
  assert.equal(res.kalitlar.length, 2);
  assert.notEqual(res.kalitlar[0], res.kalitlar[1]);
  assert.deepEqual(res.hisoblagichlar.map((m) => m.nomi), ['Kirish · 2345 · 3 faza', 'Kompressor · 2345']);
});

test('Ulash: bitta IP dan ko‘p urinish cheklanadi', async () => {
  const w = await world();
  await w.register(510);
  let status;
  for (let i = 0; i < 11; i += 1) status = (await w.pair('000000', 'ABCD', undefined, '10.9.9.9')).status;
  assert.equal(status, 429);
});
