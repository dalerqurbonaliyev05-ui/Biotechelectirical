// QA §3 (ochilish mantiqi, sxema↔xona, klemma radiusi) va §8 (sessiya, ruxsatlar — soxta ob’yektlar bilan).
import { test, mock, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { uyReja, sxemaIdlar, oqiJson, ILDIZ, xotira } from './_yordam.mjs';
import { eshikHolati, ochiqmi, keyingiXona, umumiyProgress, xonaOl } from '../../uy/src/uy-reja.js';
import { ProgressStore, LocalStorageAdapter } from '../../uy/src/progress.js';
import { SessionManager, ruxsatlarSora, seansNatija, AUTOSAVE_MS, TANAFFUS_MS, SANOQ_S } from '../../uy/src/sessiya/SessionManager.js';
import { register } from 'node:module';
register('../uy/_three-hook.mjs', import.meta.url); // 'three' → vendor nusxa (tests/uy dagi kabi)
const { klemmaRadius } = await import('../../uy/src/rooms/sahna.js');
import { snapRadiuslari, SNAP_MM } from '../../uy/vendor/lab-v1/engine/vr-konfig.js';

// ketma-ket ochilish mantig‘i tekshiriladi — test rejimi (unlockAll) o‘chirilgan; unlockAll: tests/uy/unlockall.test.mjs
const uy = { ...uyReja(), unlockAll: false };
const bosh = () => new ProgressStore(new LocalStorageAdapter(xotira()));

// ── ochilish mantiqi ─────────────────────────────────────────────────────
test('sxema ↔ xona: 21 ta sxema xonasi, har birining sxema fayli va royxat.json yozuvi bor, takror yo‘q', () => {
  const xonalar = uy.rooms.filter((r) => r.scheme);
  assert.equal(xonalar.length, 21);
  const royxat = sxemaIdlar();
  assert.equal(new Set(xonalar.map((r) => r.scheme)).size, 21, 'bitta sxema ikki xonada');
  for (const r of xonalar) {
    assert.ok(royxat.includes(r.scheme), `${r.id}: royxat.json da yo‘q`);
    assert.doesNotThrow(() => oqiJson(`uy/schemes/${r.scheme}.json`), `${r.id}: uy/schemes/${r.scheme}.json yo‘q`);
  }
  const ortiqcha = readdirSync(join(ILDIZ, 'uy/schemes')).filter((f) => f.endsWith('.json') && f !== 'royxat.json' && !xonalar.some((r) => `${r.scheme}.json` === f));
  assert.deepEqual(ortiqcha, [], 'xonasi yo‘q sxema fayllari');
});

test('ochilish: boshida faqat start (zal) va birinchi xona ochiq; tugatgan sari ketma-ket ochiladi; hammasi tugagach hamma ochiq', () => {
  const p = bosh(); const h = () => p.get();
  assert.equal(eshikHolati(uy, uy.start, h()).holat, 'ochiq');
  const yopiq0 = uy.rooms.filter((r) => r.scheme && eshikHolati(uy, r.id, h()).holat === 'yopiq');
  assert.ok(yopiq0.length >= 15, `boshida ${yopiq0.length} xona yopiq`);
  // tartib bo‘yicha tugatish — har bir qadamda kamida bitta yangi xona ochilishi kerak (qotib qolmaslik)
  const tartib = uy.rooms.filter((r) => r.scheme);
  let tugagan = 0;
  for (let i = 0; i < 25; i++) {
    const ochiq = tartib.find((r) => eshikHolati(uy, r.id, h()).holat === 'ochiq');
    if (!ochiq) break;
    p.xonaTugadi(ochiq.id, { ball: 50, vaqt: 10, xato: 0 }); tugagan++;
  }
  assert.equal(tugagan, 21, `ketma-ket faqat ${tugagan} ta xona ochildi — progress qotib qoldi`);
  assert.equal(umumiyProgress(uy, h()).tugagan, 21);
});

test('yopiq xona uchun «kerak» ro‘yxati faqat tugatilmagan shartlarni qaytaradi; noma’lum id — yopiq', () => {
  const p = bosh();
  const yopiq = uy.rooms.find((r) => r.scheme && (r.unlock || []).length);
  const e = eshikHolati(uy, yopiq.id, p.get());
  assert.equal(e.holat, 'yopiq'); assert.deepEqual(e.kerak, yopiq.unlock);
  assert.equal(eshikHolati(uy, 'yoq-xona', p.get()).holat, 'yopiq');
  assert.equal(xonaOl(uy, 'yoq-xona'), null);
});

test('keyingiXona: oxirgi xonada null; zal «keyingi» emas; noma’lum id — null', () => {
  assert.equal(keyingiXona(uy, 'yoq'), null);
  const oxirgi = [...uy.rooms].reverse().find((r) => r.scheme);
  const k = keyingiXona(uy, oxirgi.id);
  assert.ok(k == null || xonaOl(uy, k)?.scheme, `oxirgi xona (${oxirgi.id}) keyingisi: ${k}`);
});

test('klemma radiusi: standart 11 mm, ?klemma_r=9..13 qabul, tashqari qiymat — standart (9/13 chegara ichida)', () => {
  assert.equal(klemmaRadius(''), 0.011);
  for (const [qs, kutilgan] of [['?klemma_r=9', 0.009], ['?klemma_r=13', 0.013], ['?klemma_r=8.99', 0.011], ['?klemma_r=13.01', 0.011], ['?klemma_r=abc', 0.011], ['?klemma_r=', 0.011]]) assert.equal(klemmaRadius(qs), kutilgan, qs);
});

test('snap radiusi: har qanday zichlikda [9, 13] mm; ×1.6 masshtab mantiqni (qaysi terminal qaysi) o‘zgartirmaydi', () => {
  const nuq = (k) => [['A', [0, 0, 0]], ['B', [0.004 * k, 0, 0]], ['C', [0.05 * k, 0, 0]], ['D', [0.5 * k, 0, 0]]];
  for (const k of [1, 1.6, 0.1, 10]) for (const [id, r] of snapRadiuslari(nuq(k))) assert.ok(r >= SNAP_MM.min / 1000 - 1e-12 && r <= SNAP_MM.max / 1000 + 1e-12, `k=${k} ${id}: ${r}`);
  // eng yaqin terminalning qo‘shni radiusidan kichikligi (ikki terminalni bitta radiusga tushirmaslik) — ×1 va ×1.6 da bir xil tartib
  const a = snapRadiuslari(nuq(1)), b = snapRadiuslari(nuq(1.6));
  assert.deepEqual([...a.keys()], [...b.keys()]);
  assert.ok(a.get('B') <= a.get('C') && b.get('B') <= b.get('C'));
  assert.equal(snapRadiuslari([['X', [0, 0, 0]]]).get('X'), SNAP_MM.max / 1000, 'yolg‘iz terminal');
});

// ── sessiya (soxta muhit) ────────────────────────────────────────────────
function muhit() {
  const hodisalar = new Map();
  const doc = { hidden: false, fullscreenElement: null, addEventListener: (n, f) => hodisalar.set(n, f), removeEventListener: (n) => hodisalar.delete(n), exitFullscreen: async () => {} };
  const win = { addEventListener: (n, f) => hodisalar.set('w:' + n, f), removeEventListener: (n) => hodisalar.delete('w:' + n) };
  Object.assign(globalThis, { document: doc, window: win, history: { pushState() {} } });
  return { hodisalar, doc };
}
const yaratilgan = [];
after(() => { for (const x of yaratilgan) clearInterval(x._t); });
function sessiyaYarat(extra = {}) {
  const m = muhit(); const p = bosh(); const qayd = { korinsin: [], davom: 0, tanaffus: 0, natija: [], vrChiq: 0, vrKir: 0 };
  const joriy = { id: 'lab-1', v: { korinsin: (x) => qayd.korinsin.push(x) }, vr: { kir: async () => { qayd.vrKir++; }, chiq: () => { qayd.vrChiq++; } }, yur: { joriy: 'S2' } };
  const s = new SessionManager({ progress: p, joriy: () => joriy, yukla: async () => {}, davomSora: () => { qayd.davom++; }, tanaffus: () => { qayd.tanaffus++; }, onChiqdi: (n) => qayd.natija.push(n), sozlama: { get: () => ({}) }, ovoz: { ijro() {} }, sanoqS: 0, ruxsatOpsiya: { window: {}, document: {}, uygoqYarat: () => ({ yoq() {}, ochir() {} }) }, ...extra });
  yaratilgan.push(s);
  return { s, p, qayd, m, joriy };
}

test('sessiya: avto-saqlash har tikda holatni yozadi (xona + stansiya), chiqishda tugadi:true', async () => {
  const { s, p } = sessiyaYarat();
  await s.vrBoshla();
  const a = p.get().sessiya;
  assert.equal(a.xona, 'lab-1'); assert.equal(a.stansiya, 'S2'); assert.equal(a.tugadi, false);
  assert.ok(s.davomMumkin(), 'tugamagan sessiya — «Davom ettirish» taklif qilinishi kerak');
  await s.chiq();
  assert.equal(p.get().sessiya.tugadi, true); assert.equal(s.davomMumkin(), null);
});

test('sessiya: chiq() ikki marta — natija bir marta, ikkinchisi null', async () => {
  const { s, qayd } = sessiyaYarat();
  await s.vrBoshla(); const n1 = await s.chiq(); const n2 = await s.chiq();
  assert.ok(n1); assert.equal(n2, null); assert.equal(qayd.natija.length, 1); assert.equal(qayd.vrChiq, 1);
});

test('sessiya: sahifa yashirilsa pauza + saqlash; qaytganda «Davom etish» so‘raladi (bir marta)', async () => {
  const { s, qayd, m } = sessiyaYarat();
  await s.vrBoshla();
  m.doc.hidden = true; s.visibility();
  assert.equal(s.pauzada, true); assert.deepEqual(qayd.korinsin, [false]);
  m.doc.hidden = false; s.visibility(); s.visibility(); // ikki marta chaqirilsa ham «Davom etish» bir marta
  assert.equal(qayd.davom, 1); assert.deepEqual(qayd.korinsin, [false, true]);
  await s.chiq();
});

test('sessiya: VR boshlanmagan bo‘lsa visibility/orqaga hech narsa qilmaydi', () => {
  const { s, qayd, m } = sessiyaYarat();
  m.doc.hidden = true; s.visibility(); s.orqaga();
  assert.equal(s.pauzada, undefined); assert.deepEqual(qayd.korinsin, []);
});

test('tanaffus eslatmasi: 15 daqiqadan keyin bir marta, so‘ng yana 15 daqiqa; sozlamada o‘chirilsa — yo‘q', async () => {
  const t0 = Date.now(); mock.timers.enable({ apis: ['Date'], now: t0 });
  try {
    const { s, qayd } = sessiyaYarat(); await s.vrBoshla();
    mock.timers.tick(TANAFFUS_MS - 1000); s.tik(); assert.equal(qayd.tanaffus, 0);
    mock.timers.tick(2000); s.tik(); assert.equal(qayd.tanaffus, 1);
    s.tik(); assert.equal(qayd.tanaffus, 1, 'darhol qayta eslatmaydi');
    await s.chiq();
    const k = sessiyaYarat({ sozlama: { get: () => ({ tanaffus: false }) } }); await k.s.vrBoshla();
    mock.timers.tick(TANAFFUS_MS + 1000); k.s.tik(); assert.equal(k.qayd.tanaffus, 0); await k.s.chiq();
  } finally { mock.timers.reset(); }
});

test('davomMumkin: 24 soatdan eski, tugagan yoki xonasiz sessiya taklif qilinmaydi', () => {
  const { s, p } = sessiyaYarat();
  p.sessiyaYoz({ xona: 'lab-1', stansiya: null, vaqt: Date.now() - 25 * 3600 * 1000, boshlandi: 1, tugadi: false }); assert.equal(s.davomMumkin(), null);
  p.sessiyaYoz({ xona: 'lab-1', vaqt: Date.now(), boshlandi: 1, tugadi: true }); assert.equal(s.davomMumkin(), null);
  p.sessiyaYoz({ xona: 'lab-1', vaqt: Date.now(), boshlandi: 1, tugadi: false }); assert.ok(s.davomMumkin());
});

test('QA-061: «Davom ettirish» mavjud bo‘lmagan xonaga (house.json dan o‘chirilgan id) taklif qilinmasligi kerak', () => {
  // tuzatishdan keyin: SessionManager xonaning mavjudligini o.xonaBor orqali biladi (main.js shuni beradi) — test ham shuni beradi
  const { s, p } = sessiyaYarat({ xonaBor: (id) => !!xonaOl(uy, id) });
  p.sessiyaYoz({ xona: 'yoritish-01', stansiya: null, vaqt: Date.now(), boshlandi: 1, tugadi: false });
  const d = s.davomMumkin();
  assert.ok(!d || xonaOl(uy, d.xona), `davomMumkin() «${d?.xona}» ni qaytardi — house.json da bunday xona yo‘q → yuklash xatosi (QA-005 bilan bog‘liq)`);
});

test('seansNatija: bo‘sh/buzuq seans — NaN yo‘q', () => {
  for (const x of [{}, { boshlandi: 0, tugatilgan: [{}, { xato: 2 }] }, { boshlandi: NaN, tugatilgan: null }]) {
    const n = seansNatija(x); for (const v of Object.values(n)) assert.ok(Number.isFinite(v), JSON.stringify([x, n]));
  }
  assert.equal(SANOQ_S, 8); assert.equal(AUTOSAVE_MS, 5000);
});

// ── ruxsatlar (soxta) ────────────────────────────────────────────────────
const E = (natija) => ({ requestPermission: async () => natija });
test('ruxsatlar: iOS ruxsati rad etilsa — «rad», yiqilmaydi; fullscreen/orientation rad etilsa — jim', async () => {
  const w = { DeviceOrientationEvent: E('denied'), DeviceMotionEvent: E('denied'), screen: { orientation: { lock: async () => { throw new Error('NotSupported'); } } } };
  const d = { documentElement: { requestFullscreen: async () => { throw new Error('denied'); } } };
  const n = await ruxsatlarSora({ window: w, document: d, uygoqYarat: () => ({ yoq() {} }) });
  assert.equal(n.orientatsiya, 'rad'); assert.equal(n.harakat, 'rad'); assert.equal(n.fullscreen, false); assert.equal(n.qulf, false);
});

test('ruxsatlar: requestPermission istisno tashlasa — «rad»; sensor API yo‘q — «yoq»; uyg‘oqlik yaratilmasa — null', async () => {
  const n = await ruxsatlarSora({ window: { DeviceOrientationEvent: { requestPermission: async () => { throw new Error('x'); } } }, document: {}, uygoqYarat: () => { throw new Error('video'); } });
  assert.equal(n.orientatsiya, 'rad'); assert.equal(n.harakat, 'yoq'); assert.equal(n.uygoq, null);
});

test('QA-062: iOS — ikkinchi requestPermission (DeviceMotion) birinchisini kutgandan KEYIN chaqiriladi (bosish ichida bo‘lmasligi mumkin)', async () => {
  const tartib = [];
  const w = { DeviceOrientationEvent: { requestPermission: () => { tartib.push('O:boshlandi'); return new Promise((ok) => setTimeout(() => { tartib.push('O:tugadi'); ok('granted'); }, 20)); } }, DeviceMotionEvent: { requestPermission: async () => { tartib.push('M:boshlandi'); return 'granted'; } } };
  await ruxsatlarSora({ window: w, document: {}, uygoqYarat: () => ({ yoq() {} }) });
  assert.deepEqual(tartib.slice(0, 2).sort(), ['M:boshlandi', 'O:boshlandi'], `tartib: ${tartib.join(' → ')} — ikkalasi bosish bilan bir vaqtda so‘ralishi kerak (Promise.all); iOS da QURILMADA tekshiriladi`);
});

// ── PWA / SW ─────────────────────────────────────────────────────────────
test('sw.js: faqat /uy/ scope va faqat o‘z origin’ini ushlaydi (bosh sayt keshlanmaydi)', () => {
  const sw = readFileSync(join(ILDIZ, 'uy/sw.js'), 'utf8');
  assert.match(sw, /url\.origin !== self\.location\.origin/);
  assert.match(sw, /registration\.scope/);
  assert.ok(!/['"`]\/(index\.html|script\.js|style\.css)['"`]/.test(sw), 'SW bosh sayt fayllariga ishora qiladi');
  const main = readFileSync(join(ILDIZ, 'uy/src/main.js'), 'utf8');
  assert.match(main, /register\('sw\.js', \{ scope: '\.\/' \}\)/);
});
