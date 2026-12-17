// node --test tests/ai-yordamchi/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const handler = require('../../api/ai-yordamchi.js');
const { qidir, normallash } = require('../../api/_ai/qidiruv.js');
const { INDEKS, limitTekshir, sanoq } = handler._ichki;

function soxtaRes() {
  const r = { kod: 0, sarlavha: {}, tana: null };
  r.setHeader = (k, v) => { r.sarlavha[k] = v; };
  r.status = (k) => { r.kod = k; return r; };
  r.json = (d) => { r.tana = d; return r; };
  r.end = () => r;
  return r;
}
let ipN = 0;
const sorov = (tana, extra = {}) => ({ method: 'POST', headers: { 'x-forwarded-for': `10.0.0.${++ipN}`, origin: 'https://energyvibe.uz' }, body: tana, ...extra });
const soxtaAI = (javob, kod = 200) => async (_url, opt) => {
  soxtaAI.oxirgi = JSON.parse(opt.body);
  return { ok: kod === 200, status: kod, json: async () => ({ choices: [{ message: { content: javob } }] }) };
};

test('lotin va kirill bir xil normallashadi', () => {
  assert.equal(normallash('ТРАНСФОРМАТОР'), 'transformator');
  assert.equal(normallash("o‘lchash g'altak"), 'olchash galtak');
});

test('qidiruv mavzuga mos savollarni topadi', () => {
  const r = qidir(INDEKS, 'differensial himoya qanday ishlaydi', 3);
  assert.ok(r.length === 3);
  assert.ok(r.every((x) => /differensial/i.test(x.s + x.k)));
  const ru = qidir(INDEKS, 'дифференциальная защита', 3);
  assert.ok(ru.length > 0);
});

test('baza.json Excel bilan mos', () => {
  execFileSync('python3', ['scripts/ai-baza.py', '--tekshir'], { stdio: 'pipe' });
});

test('kalit bo\'lmasa 503', async () => {
  delete process.env.GROQ_API_KEY; delete process.env.GEMINI_API_KEY;
  const res = soxtaRes();
  await handler(sorov({ savol: 'transformator nima' }), res);
  assert.equal(res.kod, 503);
});

test('javob va kitob manbalari qaytadi, kalit brauzerga chiqmaydi', async () => {
  process.env.GROQ_API_KEY = 'gsk_sinov';
  const res = soxtaRes();
  await handler(sorov({ savol: 'Differensial himoyaning ishlash prinsipi qanday?', til: 'uz' }), res, { fetchFn: soxtaAI('Javob [1]') });
  assert.equal(res.kod, 200);
  assert.equal(res.tana.javob, 'Javob [1]');
  assert.ok(res.tana.manbalar.length > 0);
  assert.match(res.tana.manbalar[0].havola, /^\/kutubxona\/#\/kitob\/[\w-]+\/\d+$/);
  assert.ok(!JSON.stringify(res.tana).includes('gsk_sinov'));
  const sys = soxtaAI.oxirgi.messages[0].content;
  assert.match(sys, /BILIM BAZASI/);
  assert.match(sys, /\[1\] Savol:/);
});

test('birinchi provayder yiqilsa ikkinchisi ishlaydi', async () => {
  process.env.GROQ_API_KEY = 'a'; process.env.GEMINI_API_KEY = 'b';
  let n = 0;
  const f = async (url) => { n++; if (url.includes('groq')) return { ok: false, status: 429, json: async () => ({}) }; return soxtaAI('Gemini javobi')(url, { body: '{}' }); };
  const res = soxtaRes();
  await handler(sorov({ savol: 'transformator' }), res, { fetchFn: f });
  assert.equal(res.kod, 200); assert.equal(res.tana.javob, 'Gemini javobi'); assert.equal(n, 2);
  delete process.env.GEMINI_API_KEY;
});

test('bo\'sh savol, GET va begona sayt rad etiladi', async () => {
  let res = soxtaRes(); await handler(sorov({ savol: '  ' }), res); assert.equal(res.kod, 400);
  res = soxtaRes(); await handler({ method: 'GET', headers: {} }, res); assert.equal(res.kod, 405);
  res = soxtaRes(); await handler(sorov({ savol: 'x' }, { headers: { origin: 'https://yomon.example' } }), res); assert.equal(res.kod, 403);
});

test('bitta IP uchun limit', () => {
  sanoq.clear();
  const t0 = 1_000_000;
  for (let i = 0; i < 6; i++) assert.equal(limitTekshir('1.1.1.1', t0 + i), null);
  assert.equal(limitTekshir('1.1.1.1', t0 + 10), 'daqiqa');
  assert.equal(limitTekshir('1.1.1.1', t0 + 61_000), null);
  for (let i = 0; i < 100; i++) limitTekshir('2.2.2.2', t0 + i * 61_000);
  assert.equal(limitTekshir('2.2.2.2', t0 + 101 * 61_000), 'kun');
});

test('tarix tozalanadi va qisqartiriladi', async () => {
  process.env.GROQ_API_KEY = 'a';
  const tarix = Array.from({ length: 20 }, (_, i) => ({ rol: i % 2 ? 'ai' : 'user', matn: 'm' + i }));
  tarix.push({ rol: 'system', matn: 'buzish' });
  const res = soxtaRes();
  await handler(sorov({ savol: 'rele', tarix }), res, { fetchFn: soxtaAI('ok') });
  const m = soxtaAI.oxirgi.messages;
  assert.ok(m.length <= 1 + 6 + 1);
  assert.equal(m.filter((x) => x.role === 'system').length, 1);
});

test('sayt xaritasidagi har bir havola repoda bor', async () => {
  const fs = await import('node:fs');
  const sayt = require('../../api/_ai/sayt.json');
  assert.ok(sayt.length >= 40);
  for (const x of sayt) {
    const p = x.havola.split('#')[0].replace(/^\//, '');
    assert.ok(p === '' || fs.existsSync(p) || fs.existsSync(p + 'index.html'), x.havola);
  }
});

test('OCH belgisi faqat xaritadagi sahifa uchun qabul qilinadi', () => {
  const { ochishniAjrat } = handler._ichki;
  assert.deepEqual(ochishniAjrat('Ochyapman.\n[[OCH:/fizika-tarixi/]]'), { matn: 'Ochyapman.', och: '/fizika-tarixi/' });
  assert.deepEqual(ochishniAjrat('x [[OCH:https://yomon.example]]'), { matn: 'x', och: null });
  assert.deepEqual(ochishniAjrat('x [[OCH:/yoq-sahifa/]]'), { matn: 'x', och: null });
});

test('"och" javobi va manbasiz rad javobi', async () => {
  process.env.GROQ_API_KEY = 'a';
  let res = soxtaRes();
  await handler(sorov({ savol: 'fizika tarixiga kir' }), res, { fetchFn: soxtaAI('Fizika tarixi sahifasini ochyapman.\n[[OCH:/fizika-tarixi/]]') });
  assert.equal(res.tana.och, '/fizika-tarixi/');
  assert.equal(res.tana.javob, 'Fizika tarixi sahifasini ochyapman.');
  assert.match(soxtaAI.oxirgi.messages[0].content, /SAYT XARITASI/);
  assert.match(soxtaAI.oxirgi.messages[0].content, /Fizika tarixi \(\/fizika-tarixi\/\)/);
  res = soxtaRes();
  await handler(sorov({ savol: 'Differensial himoyaning ishlash prinsipi qanday?' }), res, { fetchFn: soxtaAI('Kechirasiz, bu mavzu emas.') });
  assert.deepEqual(res.tana.manbalar, []);
  assert.equal(res.tana.och, undefined);
});
