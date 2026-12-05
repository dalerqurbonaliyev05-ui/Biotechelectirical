// QA-001 regressiya: ikki tab bir xotirada — progress bir-birining ustiga yozilmaydi (birlashtirish), «storage» hodisasi bilan
// yangilanadi, «Qaytadan boshlash» boshqa tabga yetadi va eski nusxa uni tiriltirmaydi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgressStore, LocalStorageAdapter, PROGRESS_KALIT, birlashtir, boshHolat } from '../../uy/src/progress.js';

class Soxta {
  constructor() { this.d = {}; }
  getItem(k) { return k in this.d ? this.d[k] : null; }
  setItem(k, v) { this.d[k] = String(v); }
  removeItem(k) { delete this.d[k]; }
}
/** Ikki «tab»: bitta xotira, har birining o‘z ProgressStore'i va o‘z soati (umumiy t). */
function tablar() {
  const st = new Soxta();
  const vaqt = { t: 1000 };
  const soat = () => vaqt.t;
  const tab = () => new ProgressStore(new LocalStorageAdapter(st), { soat });
  return { st, vaqt, tab };
}
const saqlangan = (st) => JSON.parse(st.getItem(PROGRESS_KALIT) || 'null');

test('birlashtir: xonalar birlashmasi; tugadi = YOKI; ball = max, vaqt = min, urinish = max', () => {
  const a = { ...boshHolat(), xonalar: { 'lab-1': { tugadi: true, ball: 90, engYaxshiBall: 90, engYaxshiVaqt: 50, urinish: 2, xato: 0 }, 'lab-3': { tugadi: true, ball: 10, engYaxshiBall: 10, engYaxshiVaqt: 5, urinish: 1 } } };
  const b = { ...boshHolat(), xonalar: { 'lab-1': { tugadi: true, ball: 70, engYaxshiBall: 70, engYaxshiVaqt: 30, urinish: 1, xato: 3 }, 'lab-2': { tugadi: false, urinish: 0 } } };
  const m = birlashtir(a, b);
  assert.deepEqual(Object.keys(m.xonalar).sort(), ['lab-1', 'lab-2', 'lab-3']);
  assert.equal(m.xonalar['lab-1'].engYaxshiBall, 90);
  assert.equal(m.xonalar['lab-1'].engYaxshiVaqt, 30);
  assert.equal(m.xonalar['lab-1'].urinish, 2);
  assert.equal(m.xonalar['lab-1'].ball, 90, 'ko‘p urinishli yozuvning ball/xatosi');
  assert.equal(m.xonalar['lab-2'].tugadi, false);
  const teskari = birlashtir({ ...boshHolat(), xonalar: { x: { tugadi: false, urinish: 0 } } }, { ...boshHolat(), xonalar: { x: { tugadi: true, urinish: 1, ball: 5, engYaxshiBall: 5 } } });
  assert.equal(teskari.xonalar.x.tugadi, true, 'tugagan xona boshqa tabdagi tugamagan nusxa bilan «tugamagan»ga aylanmaydi');
});

test('birlashtir: oxirgi xona — oxirgiT yangi bo‘lgani; faoliyat — kun bo‘yicha max; sessiya — vaqti yangi', () => {
  const a = { ...boshHolat(), oxirgi: 'lab-2', oxirgiT: 200, faoliyat: { '2026-01-01': { s: 50, n: 1 } }, sessiya: { xona: 'lab-2', stansiya: null, vaqt: 200, boshlandi: 1, tugadi: false } };
  const b = { ...boshHolat(), oxirgi: 'lab-1', oxirgiT: 100, faoliyat: { '2026-01-01': { s: 80, n: 0 }, '2026-01-02': { s: 5, n: 0 } }, sessiya: { xona: 'lab-1', stansiya: null, vaqt: 100, boshlandi: 1, tugadi: false } };
  const m = birlashtir(a, b);
  assert.equal(m.oxirgi, 'lab-2');
  assert.deepEqual(m.faoliyat, { '2026-01-01': { s: 80, n: 1 }, '2026-01-02': { s: 5, n: 0 } });
  assert.equal(m.sessiya.xona, 'lab-2');
  assert.equal(birlashtir(b, a).oxirgi, 'lab-2', 'tartibga bog‘liq emas');
});

test('QA-001: B tab eski nusxa bilan yozsa (faoliyat), A tabdagi tugatilgan xona yo‘qolmaydi', () => {
  const { st, tab } = tablar();
  const A = tab(), B = tab();
  A.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  B.faoliyatQosh(5);
  assert.equal(saqlangan(st).xonalar['lab-1']?.tugadi, true);
  assert.equal(B.get().xonalar['lab-1']?.tugadi, true, 'B ning o‘z nusxasi ham yangilandi');
});

test('QA-001b: ikki tab har biri o‘z xonasini tugatadi — ikkalasi saqlanadi; ball/vaqt eng yaxshisi', () => {
  const { st, tab } = tablar();
  const A = tab(), B = tab();
  A.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  B.xonaTugadi('lab-2', { ball: 70, vaqt: 40, xato: 1 });
  B.xonaTugadi('lab-1', { ball: 60, vaqt: 20, xato: 4 }); // B ham lab-1 ni (boshqacha natija bilan) tugatdi
  const h = saqlangan(st).xonalar;
  assert.ok(h['lab-1'].tugadi && h['lab-2'].tugadi);
  assert.equal(h['lab-1'].engYaxshiBall, 90);
  assert.equal(h['lab-1'].engYaxshiVaqt, 20);
});

test('sinxron(): «storage» hodisasida B tab A ning o‘zgarishini oladi; o‘zgarish bo‘lmasa false; o‘z yozuvida false', () => {
  const { tab } = tablar();
  const A = tab(), B = tab();
  assert.equal(B.sinxron(), false, 'hech narsa o‘zgarmagan');
  A.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  assert.equal(B.get().xonalar['lab-1'], undefined, 'hodisagacha B bilmaydi');
  assert.equal(B.sinxron(), true);
  assert.equal(B.get().xonalar['lab-1'].tugadi, true);
  assert.equal(B.sinxron(), false, 'ikkinchi chaqiruv — o‘zgarish yo‘q');
  B.faoliyatQosh(5);
  assert.equal(B.sinxron(), false, 'o‘z yozuvi o‘zgarish emas');
});

test('oxirgi xona: yangiroq belgilagan tab yutadi (eski nusxa uni qaytarmaydi)', () => {
  const { st, vaqt, tab } = tablar();
  const A = tab(), B = tab();
  vaqt.t = 2000; A.oxirgiXona('lab-1');
  vaqt.t = 3000; B.oxirgiXona('lab-2');
  vaqt.t = 4000; A.faoliyatQosh(5); // A hali lab-1 ni biladi, lekin saqlangan oxirgi — lab-2 (yangiroq)
  assert.equal(saqlangan(st).oxirgi, 'lab-2');
});

test('reset: A «Qaytadan boshlash» — kalit o‘chadi; B hodisadan keyin bo‘sh; B ning eski nusxasi progressni tiriltirmaydi', () => {
  const { st, vaqt, tab } = tablar();
  const A = tab(), B = tab();
  A.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  B.sinxron();
  vaqt.t = 5000;
  A.reset();
  assert.equal(st.getItem(PROGRESS_KALIT), null, 'asosiy kalit o‘chdi');
  assert.equal(B.sinxron(), true);
  assert.deepEqual(B.get().xonalar, {}, 'B ham bo‘sh');
  // hodisa kelmagan holat: B ning eski nusxasi yozishga uringanda ham progress qaytmaydi
  const { st: st2, vaqt: v2, tab: tab2 } = tablar();
  const A2 = tab2(), B2 = tab2();
  A2.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  B2.sinxron();
  v2.t = 5000; A2.reset();
  B2.faoliyatQosh(5); // sinxron() chaqirilmagan — eski nusxa
  assert.deepEqual(saqlangan(st2)?.xonalar ?? {}, {}, 'reset dan keyin eski nusxa progressni tiriltirdi');
});

test('reset dan keyin yangi progress oddiy saqlanadi; ikkinchi reset ham ishlaydi', () => {
  const { st, vaqt, tab } = tablar();
  const A = tab(), B = tab();
  vaqt.t = 2000; A.reset();
  B.sinxron();
  vaqt.t = 3000; B.xonaTugadi('lab-2', { ball: 50, vaqt: 9, xato: 0 });
  assert.equal(saqlangan(st).xonalar['lab-2'].tugadi, true);
  A.sinxron();
  assert.equal(A.get().xonalar['lab-2'].tugadi, true, 'reset dan keyingi yangi ma’lumot A ga yetdi');
  vaqt.t = 4000; B.reset();
  A.sinxron();
  assert.deepEqual(A.get().xonalar, {});
});

test('bitta tab: oldingi xulq o‘zgarmagan — idKochir eski id ni qaytarmaydi; reset tozalaydi; set() ro‘yxatni almashtiradi', () => {
  const { st, tab } = tablar();
  const A = tab();
  A.xonaTugadi('yoritish-01', { ball: 5, vaqt: 1, xato: 0 });
  A.oxirgiXona('yoritish-01');
  A.idKochir({ 'yoritish-01': 'lab-1' });
  assert.deepEqual(Object.keys(saqlangan(st).xonalar), ['lab-1']);
  assert.equal(saqlangan(st).oxirgi, 'lab-1');
  A.reset();
  assert.equal(st.getItem(PROGRESS_KALIT), null);
});

test('xotira yozishni rad etganda (to‘la) ikki tab ham yiqilmaydi', () => {
  const st = new Soxta();
  st.setItem = () => { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; };
  const A = new ProgressStore(new LocalStorageAdapter(st)), B = new ProgressStore(new LocalStorageAdapter(st));
  assert.doesNotThrow(() => { A.xonaTugadi('lab-1', { ball: 1, vaqt: 1, xato: 0 }); B.faoliyatQosh(5); B.sinxron(); });
  assert.equal(A.get().xonalar['lab-1'].tugadi, true);
});
