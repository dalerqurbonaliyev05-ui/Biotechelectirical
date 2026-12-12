// Test rejimi: house.json `unlockAll` — hamma sxema xonasi/eshigi ochiq. Ketma-ket ochilish (unlockAll: false) testlari
// uy-reja.test.mjs / markaz.test.mjs da (ular bayroqni o‘chirib sinaydi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uyXatolari, ochiqmi, eshikHolati, umumiyProgress, keyingiXona, xonaOl } from '../../uy/src/uy-reja.js';
import { XONA_TURLARI } from '../../uy/src/xona-turlari.js';
import { kartalar, tavsiya } from '../../uy/src/markaz/kartalar.js';
import { oldSpec } from '../../uy/src/markaz/spec.js';
import { panelTekshir } from '../../uy/src/ui/vidjetlar.js';
import { eshiklar } from '../../uy/src/zal.js';
import { ProgressStore, LocalStorageAdapter } from '../../uy/src/progress.js';

const yol = (f) => new URL(`../../uy/${f}`, import.meta.url);
const HOUSE = JSON.parse(readFileSync(yol('house.json')));
const SX = JSON.parse(readFileSync(yol('schemes/royxat.json'))).sxemalar;
const ctx = { sxemaIdlar: SX };
const nusxa = (o = HOUSE) => JSON.parse(JSON.stringify(o));
const yoqilgan = () => ({ ...nusxa(), unlockAll: true });
const ochirilgan = () => ({ ...nusxa(), unlockAll: false });
const tx = (v) => (typeof v === 'string' ? v : v?.uz);
const t = (k, p) => (p ? `${k} ${JSON.stringify(p)}` : k);
const P0 = { v: 1, xonalar: {}, oxirgi: null };
const SXEMA_XONALAR = HOUSE.rooms.filter((r) => r.type === 'scheme');

test('unlockAll: house.json da hozircha true (boolean), unlock maydonlari o‘zgarmagan', () => {
  assert.equal(HOUSE.unlockAll, true);
  assert.deepEqual(uyXatolari(HOUSE, ctx), []);
  const bilan = SXEMA_XONALAR.filter((r) => (r.unlock || []).length);
  assert.equal(bilan.length, 20, 'lab-2…lab-21 unlock maydoni saqlangan');
});

// (a) toza progress — har bir sxema xonasiga kirish mumkin (21 ta, parametrli)
for (const r of SXEMA_XONALAR) {
  test(`(a) unlockAll yoqiq: toza progress bilan «${r.id}» ochiq (eshik, karta, kirish)`, () => {
    const uy = yoqilgan();
    assert.equal(ochiqmi(uy, r.id, P0), true);
    assert.deepEqual(eshikHolati(uy, r.id, P0), { holat: 'ochiq', kerak: [] });
    assert.equal(kartalar(uy, P0, { tx }).find((k) => k.id === r.id).holat, 'open');
    const e = eshiklar(uy, 'hall', P0, { t, tx }).find((x) => x.to === r.id);
    assert.equal(e.holat, 'ochiq');
    assert.ok(e.izoh.endsWith('uy.e.ochiq') && !e.izoh.includes('uy.e.kerak'), `qulf/«kerak» izohi yo‘q (${e.izoh})`);
    assert.deepEqual(e.kerak, []);
  });
}

test('(a) yoqiq: zaldagi hech bir eshik «yopiq» (qulf) emas; kartalarda «yopiq» holat yo‘q; tavsiya — birinchi xona', () => {
  const uy = yoqilgan();
  assert.deepEqual(eshiklar(uy, 'hall', P0, { t, tx }).filter((e) => e.holat === 'yopiq'), []);
  assert.deepEqual(kartalar(uy, P0, { tx }).filter((k) => k.holat === 'yopiq'), []);
  assert.equal(tavsiya(uy, P0), 'lab-1');
});

// (b) o‘chiq — ketma-ket ochilish qaytadi (unlock maydonlari saqlanganini ham isbotlaydi)
test('(b) unlockAll: false — avvalgi ketma-ket xulq; yo‘q bo‘lsa ham (undefined) ketma-ket', () => {
  for (const uy of [ochirilgan(), (() => { const u = nusxa(); delete u.unlockAll; return u; })()]) {
    assert.equal(ochiqmi(uy, 'lab-1', P0), true);
    assert.equal(ochiqmi(uy, 'lab-2', P0), false);
    assert.deepEqual(eshikHolati(uy, 'lab-2', P0), { holat: 'yopiq', kerak: ['lab-1'] });
    assert.equal(kartalar(uy, P0, { tx }).find((k) => k.id === 'lab-2').holat, 'yopiq');
    const p1 = { ...P0, xonalar: { 'lab-1': { tugadi: true, ball: 90 } } };
    assert.equal(ochiqmi(uy, 'lab-2', p1), true);
  }
});

test('(b) ?ochiq=0 / ?ochiq=1 — bayroqni vaqtincha almashtirish xuddi house.json maydonini o‘zgartirgandek ishlaydi', () => {
  const uy = yoqilgan();
  assert.equal(ochiqmi(uy, 'lab-9', P0), true);
  uy.unlockAll = false; // ?ochiq=0
  assert.equal(ochiqmi(uy, 'lab-9', P0), false);
  uy.unlockAll = true; // ?ochiq=1
  assert.equal(ochiqmi(uy, 'lab-9', P0), true);
});

// (c) «soon» karta hech qachon ochilmaydi
test('(c) «soon» karta bayroq yoqiq bo‘lsa ham ochilmaydi (kirilmaydi, karta holati «soon», xonasi yo‘q, qulf belgisi yo‘q)', () => {
  const uy = yoqilgan();
  const soonlar = HOUSE.rooms.filter((r) => r.type === 'soon');
  assert.ok(soonlar.length >= 1);
  for (const s of soonlar) {
    assert.equal(XONA_TURLARI[s.type].kirilmaydi, true);
    assert.equal(eshikHolati(uy, s.id, P0).holat === 'yopiq', false, `${s.id}: qulf belgisi chiqmasin`);
    const k = kartalar(uy, P0, { tx }).find((x) => x.id === s.id);
    assert.equal(k.holat, 'soon');
    assert.equal(k.xona, null);
  }
});

test('(c) bayroq yoqiq: noma’lum id ochiq emas', () => {
  assert.equal(ochiqmi(yoqilgan(), 'yoq-xona', P0), false);
});

// (d) validatsiya bayroqqa bog‘liq emas
test('(d) validatsiya: siklik unlock, yetim eshik, noto‘g‘ri start — unlockAll true/false/yo‘q hammasida topiladi', () => {
  const holatlar = [true, false, undefined];
  for (const h of holatlar) {
    const mk = () => { const u = nusxa(); if (h === undefined) delete u.unlockAll; else u.unlockAll = h; return u; };
    const sikl = mk(); xonaOl(sikl, 'lab-1').unlock = ['lab-2'];
    assert.ok(uyXatolari(sikl, ctx).some((e) => /siklik ochilish shart/.test(e)), `sikl topilmadi (unlockAll=${h})`);
    const yetim = mk(); xonaOl(yetim, 'lab-1').doors.push({ to: 'yoq-xona' });
    assert.ok(uyXatolari(yetim, ctx).some((e) => /yoq-xona/.test(e)), `yetim eshik topilmadi (unlockAll=${h})`);
    const start = mk(); xonaOl(start, start.start).unlock = ['lab-1'];
    assert.ok(uyXatolari(start, ctx).some((e) => /start/.test(e)), `yopiq start topilmadi (unlockAll=${h})`);
  }
});

test('(d) validatsiya: unlockAll boolean bo‘lishi shart; boshqa noma’lum ildiz maydon hamon rad etiladi', () => {
  const u = nusxa(); u.unlockAll = 'ha';
  assert.ok(uyXatolari(u, ctx).some((e) => /unlockAll/.test(e)));
  const v = nusxa(); v.boshqa = 1;
  assert.ok(uyXatolari(v, ctx).some((e) => /noma’lum maydon: boshqa/.test(e)));
});

// (e) tugatgandan keyin zalga qaytish / keyingi xona; progress ikki marta sanalmaydi
test('(e) yoqiq: xona tugatilgach progress oldingidek (tugagan 1/21, ball), keyingi xona ketma-ketlikka bog‘liq emas', () => {
  const uy = yoqilgan();
  const p = new ProgressStore(new LocalStorageAdapter({ getItem: () => null, setItem() {}, removeItem() {} }));
  // ketma-ketlikni buzib to‘g‘ridan-to‘g‘ri lab-5 ni tugatish
  p.xonaTugadi('lab-5', { ball: 88, vaqt: 100, xato: 1 });
  let u = umumiyProgress(uy, p.get());
  assert.equal(u.tugagan, 1);
  assert.equal(u.jami, 21);
  assert.equal(u.ball, 88);
  assert.equal(eshikHolati(uy, 'lab-5', p.get()).holat, 'tugadi');
  assert.equal(keyingiXona(uy, 'lab-5'), 'lab-6');
  assert.equal(ochiqmi(uy, 'lab-6', p.get()), true);
  // qayta tugatish: tugagan soni ortmaydi, ball — eng yaxshisi
  p.xonaTugadi('lab-5', { ball: 70, vaqt: 90, xato: 2 });
  u = umumiyProgress(uy, p.get());
  assert.equal(u.tugagan, 1, 'ikki marta sanalmadi');
  assert.equal(u.ball, 88);
  assert.equal(p.get().xonalar['lab-5'].urinish, 2);
  // oxirgi xona tiklanishi
  p.oxirgiXona('lab-5');
  assert.equal(p.get().oxirgi, 'lab-5');
});

test('(e) unlock bo‘yicha tugagan xonaga qaytish: tugatilgan xona «tugadi» (haqiqiy bajarilish asosida), tugatilmagani «ochiq»', () => {
  const uy = yoqilgan();
  const p = { v: 1, oxirgi: 'lab-3', xonalar: { 'lab-3': { tugadi: true, ball: 90, engYaxshiBall: 90 } } };
  assert.equal(eshikHolati(uy, 'lab-3', p).holat, 'tugadi');
  assert.equal(eshikHolati(uy, 'lab-4', p).holat, 'ochiq');
  assert.equal(umumiyProgress(uy, p).tugagan, 1, 'ochiq bo‘lgani «tugagan» degani emas');
});

// nishon (badge): VR old panelida faqat bayroq yoqiq bo‘lganda; o‘lcham qoidalariga mos
test('nishon: VR old panelida «Test rejimi» matni faqat testRejim yoqiq bo‘lganda; panel o‘lcham qoidalaridan o‘tadi', () => {
  const d = { kartalar: kartalar(yoqilgan(), P0, { tx }), guruhlar: [], natija: {}, sozlama: {}, umumiy: { tugagan: 0, jami: 21 }, tavsiyaNom: 'X' };
  const yoq = oldSpec(t, 'bosh', { ...d, testRejim: true });
  const och = oldSpec(t, 'bosh', { ...d, testRejim: false });
  const w = yoq.vidjetlar.find((x) => x.id === 'test');
  assert.ok(w, 'nishon bor');
  assert.equal(w.matn, 'uy.test_rejim');
  assert.equal(w.bosiladi, undefined, 'bosilmaydi (to‘smaydi)');
  assert.equal(och.vidjetlar.find((x) => x.id === 'test'), undefined);
  assert.deepEqual(panelTekshir(yoq), []);
});

test('nishon matni uz/ru/en da bor; uz — «Test rejimi: hamma xona ochiq»', async () => {
  const m = readFileSync(yol('src/matnlar.js'), 'utf8');
  assert.equal((m.match(/'uy\.test_rejim'/g) || []).length, 3);
  assert.match(m, /'uy\.test_rejim': 'Test rejimi: hamma xona ochiq'/);
  assert.match(readFileSync(yol('index.html'), 'utf8'), /id="uy-test"[^>]*hidden/);
});
