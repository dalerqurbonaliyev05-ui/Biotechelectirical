// Do'kon: mahsulotlar, buyurtma (Google Sheets + D1 zaxira), admin panel huquqlari, rasm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../hisoblagich-worker/src/index.js';
import { createBase } from './_baza.mjs';

const SITE = 'https://energyvibe.uz';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function setup(vars = {}, sheets = { ok: true }) {
  const base = await createBase();
  const sent = [];
  const fetchFn = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    if (sheets.throw) throw new TypeError('tarmoq');
    return Response.json(sheets.ok ? { ok: true } : { ok: false }, { status: sheets.status ?? 200 });
  };
  const env = {
    DB: base.d1, HM_ALLOWED_ORIGINS: SITE, HM_REGISTRATION: 'open', HM_ADMINS: 'daler',
    SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/X/exec', SHEETS_SECRET: 'sheets-sir', ...vars,
  };
  const overrides = { auth: base.auth, fetchFn, log: () => {} };
  const call = (path, { body, headers = {}, method = 'POST' } = {}) => worker.fetch(new Request(`https://api.test${path}`, {
    method, headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9', origin: SITE, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, {}, overrides);
  const shop = (body, token) => call('/api/dokon', { body, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { ...base, sent, call, shop };
}

async function loginAs(w, login) {
  await w.call('/api/hm', { body: { action: 'register', login, password: 'parol-12345', name: 'Admin', phone: '901234567', consent: true } });
  const r = await w.call('/api/hm', { body: { action: 'login', login, password: 'parol-12345' } });
  return (await r.json()).token;
}

const ORDER = { action: 'order', product: 1, name: 'Ali Valiyev', phone: '90 123 45 67', telegram: '@ali_v', email: '', qty: 2 };

test('do‘kon: sinov mahsulotlari ochiq ro‘yxatda, ichki maydonlarsiz', async () => {
  const w = await setup();
  const r = await w.shop({ action: 'list' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), SITE);
  const { products } = await r.json();
  assert.equal(products.length, 3);
  assert.ok(products.every((p) => p.test && p.name && Array.isArray(p.specs) && !('active' in p)));
});

test('do‘kon: buyurtma Sheets’ga sir bilan yuboriladi va bazada saqlanadi', async () => {
  const w = await setup();
  const r = await w.shop(ORDER);
  assert.equal(r.status, 200);
  assert.equal(w.sent.length, 1);
  assert.equal(w.sent[0].body.secret, 'sheets-sir');
  const o = w.sent[0].body.order;
  assert.equal(o.telefon, '+998901234567');
  assert.equal(o.telegram, '@ali_v');
  assert.equal(o.soni, 2);
  assert.match(o.mahsulot, /Uy to‘plami/);
  const [row] = await w.rows('SELECT * FROM hm_orders');
  assert.equal(row.sheets_ok, 1);
  assert.equal(row.phone, '+998901234567');
});

test('do‘kon: Sheets ishlamasa ham buyurtma yo‘qolmaydi', async () => {
  const w = await setup({}, { throw: true });
  assert.equal((await w.shop(ORDER)).status, 200);
  const [row] = await w.rows('SELECT * FROM hm_orders');
  assert.equal(row.sheets_ok, 0);
  assert.match(row.sheets_error, /Sheets/);

  const off = await setup({ SHEETS_WEBHOOK_URL: '' });
  assert.equal((await off.shop(ORDER)).status, 200);
  assert.equal(off.sent.length, 0);
});

test('do‘kon: buyurtma tekshiruvi — telefon, email, telegram, son, bot tuzog‘i', async () => {
  const w = await setup();
  const bad = async (extra) => (await w.shop({ ...ORDER, ...extra })).status;
  assert.equal(await bad({ phone: '123' }), 400);
  assert.equal(await bad({ name: ' ' }), 400);
  assert.equal(await bad({ email: 'yomon' }), 400);
  assert.equal(await bad({ telegram: 'a b' }), 400);
  assert.equal(await bad({ qty: 0 }), 400);
  assert.equal(await bad({ website: 'http://spam' }), 400);
  assert.equal(await bad({ product: 999 }), 404);
  assert.equal(w.sent.length, 0);
  assert.equal((await w.rows('SELECT * FROM hm_orders')).length, 0);
});

test('do‘kon: bitta IP dan soatiga 5 tadan ortiq buyurtma yo‘q', async () => {
  const w = await setup();
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await w.shop(ORDER)).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
});

test('do‘kon: admin amallari — kirmagan 401, admin bo‘lmagan 403', async () => {
  const w = await setup();
  assert.equal((await w.shop({ action: 'orders' })).status, 401);
  const user = await loginAs(w, 'oddiy');
  assert.equal((await w.shop({ action: 'orders' }, user)).status, 403);
  assert.equal((await w.shop({ action: 'productSave', name: 'X', specs: [] }, user)).status, 403);
  const admin = await loginAs(w, 'daler');
  assert.equal((await w.shop({ action: 'orders' }, admin)).status, 200);
});

test('do‘kon: admin mahsulotni tahrirlaydi, rasm qo‘yadi, yashiradi va o‘chiradi', async () => {
  const w = await setup();
  const admin = await loginAs(w, 'daler');
  const save = await w.shop({
    action: 'productSave', id: 1, name: 'Uy to‘plami', price: 950000, summary: 'Haqiqiy mahsulot',
    specs: [['Kuchlanish', '220 V'], ['', 'bo‘sh']], photo: { type: 'image/png', data: PNG },
  }, admin);
  assert.equal(save.status, 200);
  const { products } = await (await w.shop({ action: 'list' })).json();
  const p = products.find((x) => x.id === 1);
  assert.equal(p.price, 950000);
  assert.equal(p.test, false);
  assert.deepEqual(p.specs, [['Kuchlanish', '220 V']]);
  assert.match(p.photo, /^\/api\/dokon\/rasm\/1\?v=\d+$/);

  // <img> so'rovi origin sarlavhasisiz keladi.
  const img = await worker.fetch(new Request(`https://api.test${p.photo}`), { DB: w.d1 }, {});
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.match(img.headers.get('cache-control'), /immutable/);
  assert.equal(new Uint8Array(await img.arrayBuffer())[1], 0x50); // "PNG"

  assert.equal((await w.shop({ action: 'productSave', id: 2, name: 'Korxona', specs: [], active: false }, admin)).status, 200);
  const after = (await (await w.shop({ action: 'list' })).json()).products;
  assert.ok(!after.some((x) => x.id === 2), 'yashirin mahsulot ko‘rinmaydi');
  assert.equal((await w.shop({ ...ORDER, product: 2 })).status, 404);
  assert.equal((await (await w.shop({ action: 'adminList' }, admin)).json()).products.length, 3);

  assert.equal((await w.shop({ action: 'productDelete', id: 3 }, admin)).status, 200);
  assert.equal((await w.shop({ action: 'productDelete', id: 3 }, admin)).status, 404);

  const bad = await w.shop({ action: 'productSave', name: 'Y', specs: [], photo: { type: 'image/svg+xml', data: PNG } }, admin);
  assert.equal(bad.status, 400, 'SVG rasm qabul qilinmaydi');
});

test('do‘kon: Cron eski buyurtmalarni (180 kundan ortiq) o‘chiradi', async () => {
  const w = await setup();
  await w.shop(ORDER);
  await w.exec('UPDATE hm_orders SET created_ms = ?', [Date.now() - 200 * 86400000]);
  await worker.scheduled({}, { DB: w.d1 });
  assert.equal((await w.rows('SELECT * FROM hm_orders')).length, 0);
});
