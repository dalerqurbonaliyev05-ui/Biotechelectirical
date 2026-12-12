// 3-bosqich: Telegram orqali ro'yxatdan o'tish, /kabinet havolasi va /kalit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBase, fakeTelegram, CONFIG, post } from './_baza.mjs';
import { handleAccount } from '../../hisoblagich-worker/src/hm/account.mjs';
import { handleIngest } from '../../hisoblagich-worker/src/hm/ingest.mjs';
import { handleUpdate } from '../../hisoblagich-worker/src/hm/bot.mjs';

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
  async function register(chat = 501, phone = '998901112233') {
    await say(chat, '/royxat');
    await press(chat, 'reg:consent');
    await contact(chat, phone);
    return last();
  }
  return { ...base, tg, deps, say, press, contact, call, last, keyIn, register };
}

test('Telegram: /royxat → rozilik → raqam → hisob, hisoblagich va API kalit', async () => {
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
  const key = w.keyIn(reply);
  assert.ok(key, 'kalit xabarda bo‘lishi kerak');

  const [owner] = await w.rows('select login, display_name, phone_e164, telegram_chat_id, consent_ms from hm_owners');
  assert.equal(owner.login, 'tg501');
  assert.equal(owner.display_name, 'Aziz Karimov');
  assert.equal(owner.phone_e164, '+998901112233');
  assert.equal(owner.telegram_chat_id, 501);
  assert.ok(owner.consent_ms > 0);
  // bazada kalitning o'zi emas, faqat xeshi
  assert.equal((await w.rows('select 1 from hm_meters where api_key_hash = $1', [key])).length, 0);

  // Kalit haqiqatan ishlaydi
  const response = await handleIngest(post('/api/ingest', [{ ts: new Date().toISOString(), p_w: 300, v_v: 221 }], { authorization: `Bearer ${key}` }), w.deps);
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
  assert.equal((await w.rows('select * from hm_meters')).length, 1);
});

test('Telegram: /kabinet havolasi bir marta ishlaydi; /kalit eski kalitni bekor qiladi', async () => {
  const w = await world();
  const firstKey = w.keyIn(await w.register(505));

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
