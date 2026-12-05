// QA §3: ProgressStore — buzuq JSON, eski/yangi versiya, to‘lgan xotira, taqiqlangan xotira (Safari private), ikki tab,
// takroriy tugatish, NaN/undefined ball, idKochir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgressStore, LocalStorageAdapter, PROGRESS_KALIT, tahlil, boshHolat } from '../../uy/src/progress.js';
import { Sozlamalar } from '../../uy/src/sozlamalar.js';
import { umumiyProgress } from '../../uy/src/uy-reja.js';
import { uyReja, xotira } from './_yordam.mjs';

const dokon = (xom, opt) => { const s = xotira(opt); if (xom != null) s._m.set(PROGRESS_KALIT, xom); return s; };
const store = (s) => new ProgressStore(new LocalStorageAdapter(s));
const hammasiNaN = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? '«NaN»' : v)).includes('«NaN»');

test('buzuq JSON / noto‘g‘ri shakl — boshlang‘ich holat, istisno yo‘q, tiklandi=true', () => {
  for (const xom of ['{bad', '[]', 'null', '5', '"x"', '{"v":1}', '{"v":1,"xonalar":[]}', '{"v":1,"xonalar":null}']) {
    const p = store(dokon(xom));
    assert.deepEqual(p.get().xonalar, {}, xom);
    assert.equal(p.tiklandi, true, xom);
  }
});

test('xotira bo‘sh — tiklandi=false va hech narsa yozilmaydi', () => {
  const s = dokon(null); const p = store(s);
  assert.equal(p.tiklandi, false); assert.equal(s._m.size, 0);
});

test('prototip ifloslanishi: "__proto__" kalitli xona yozuvi Object.prototype ga tegmaydi', () => {
  const xom = '{"v":1,"xonalar":{"__proto__":{"tugadi":true,"polluted":1},"lab-1":{"tugadi":true}}}';
  const p = store(dokon(xom));
  assert.equal({}.polluted, undefined);
  assert.equal(p.get().xonalar['lab-1'].tugadi, true);
});

test('NaN/Infinity/matn ball — sonlar toza (null), umumiy ball NaN bo‘lmaydi', () => {
  const xom = JSON.stringify({ v: 1, xonalar: { 'lab-1': { tugadi: true, ball: 'x', engYaxshiBall: null, xato: 'a' }, 'lab-2': { tugadi: true, ball: 5 } } });
  const h = store(dokon(xom)).get();
  assert.equal(hammasiNaN(h), false);
  assert.ok(Number.isFinite(umumiyProgress(uyReja(), h).ball));
});

test('takroriy tugatish: ball ikki marta qo‘shilmaydi, eng yaxshi ball/vaqt saqlanadi, urinish sanaladi', () => {
  const p = store(dokon(null));
  p.xonaTugadi('lab-1', { ball: 80, vaqt: 100, xato: 1 });
  p.xonaTugadi('lab-1', { ball: 60, vaqt: 120, xato: 0 });
  p.xonaTugadi('lab-1', { ball: 95, vaqt: 90, xato: 0 });
  const x = p.get().xonalar['lab-1'];
  assert.equal(x.engYaxshiBall, 95); assert.equal(x.engYaxshiVaqt, 90); assert.equal(x.urinish, 3);
  assert.equal(umumiyProgress(uyReja(), p.get()).ball, 95);
  assert.equal(umumiyProgress(uyReja(), p.get()).tugagan, 1);
});

test('QA-013: takroriy tugatish «bugungi tugatilgan» sonini oshirmasligi kerak (faoliyat.n faqat yangi xonalar uchun)', () => {
  const p = store(dokon(null));
  for (let i = 0; i < 3; i++) p.xonaTugadi('lab-1', { ball: 80, vaqt: 100, xato: 0 }, '2026-12-05');
  assert.equal(p.get().faoliyat['2026-12-05'].n, 1, 'bitta xona 3 marta tugatildi — «n» 3 bo‘lib qoladi (natijalar grafigida 3 sxema ko‘rinadi)');
});

test('ball undefined/NaN bilan tugatish — NaN saqlanmaydi (null), sahifa yiqilmaydi', () => {
  const p = store(dokon(null));
  p.xonaTugadi('lab-1', { ball: undefined, vaqt: NaN, xato: undefined });
  const h = p.get();
  assert.equal(hammasiNaN(h), false);
  assert.doesNotThrow(() => umumiyProgress(uyReja(), h));
});

test('QA-014: ball aniqlanmagan (undefined/NaN) bo‘lsa — xona «tugadi» deb belgilanmasligi yoki ball 0 bo‘lishi kerak (hozir tugadi:true, ball:null)', () => {
  const p = store(dokon(null));
  p.xonaTugadi('lab-1', { ball: NaN, vaqt: 10, xato: 0 });
  const x = p.get().xonalar['lab-1'];
  assert.ok(!x.tugadi || Number.isFinite(x.ball), `tugadi=${x.tugadi}, ball=${x.ball} — keyingi xona ochiladi, lekin natijada «—»/null ball`);
});

test('to‘lgan xotira (QuotaExceededError): ProgressStore yiqilmaydi, holat xotirada davom etadi', () => {
  const p = store(xotira({ quota: true }));
  assert.doesNotThrow(() => p.xonaTugadi('lab-1', { ball: 5, vaqt: 5, xato: 0 }));
  assert.equal(p.get().xonalar['lab-1'].tugadi, true);
});

test('taqiqlangan xotira (Safari private / cookie bloklangan): getItem/setItem SecurityError — jim, yiqilmaydi', () => {
  const p = store(xotira({ taqiqlangan: true }));
  assert.doesNotThrow(() => p.xonaTugadi('lab-1', { ball: 5, vaqt: 5, xato: 0 }));
  assert.doesNotThrow(() => p.reset());
});

test('QA-003: «localStorage» global nomiga murojaatning o‘zi SecurityError tashlasa — ProgressStore va Sozlamalar yaratilishi yiqilmasligi kerak', () => {
  const eski = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { const e = new Error('access denied'); e.name = 'SecurityError'; throw e; } });
  try {
    assert.doesNotThrow(() => new ProgressStore(), 'new ProgressStore(): default parametr «typeof localStorage» tryga o‘ralmagan (progress.js:190)');
    assert.doesNotThrow(() => new Sozlamalar(), 'new Sozlamalar(): xotira() tryga o‘ralmagan (sozlamalar.js:201)');
  } finally { if (eski) Object.defineProperty(globalThis, 'localStorage', eski); else delete globalThis.localStorage; }
});

test('QA-001: ikki tab — B tab eski xotira nusxasi bilan yozsa, A tabdagi tugatilgan xona yo‘qolmasligi kerak', () => {
  const s = xotira();
  const A = store(s), B = store(s); // ikkalasi bo‘sh holatdan ochilgan
  A.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  B.faoliyatQosh(5); // main.js:496 — har 5 s har ochiq tab butun holatni yozadi
  const saqlangan = JSON.parse(s.getItem(PROGRESS_KALIT));
  assert.equal(saqlangan.xonalar['lab-1']?.tugadi, true, 'A tabda tugatilgan lab-1 B tab yozuvi bilan o‘chib ketdi');
});

test('QA-001b: ikki tab — B tab o‘z xonasini tugatsa, A tab xonasi saqlanib qolishi kerak (ikkalasi ham)', () => {
  const s = xotira();
  const A = store(s), B = store(s);
  A.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  B.xonaTugadi('lab-2', { ball: 70, vaqt: 40, xato: 1 });
  const h = JSON.parse(s.getItem(PROGRESS_KALIT)).xonalar;
  assert.ok(h['lab-1']?.tugadi && h['lab-2']?.tugadi, `saqlangan xonalar: ${Object.keys(h)}`);
});

test('QA-004: kelajak versiyali (v:2) yozuv — konstruktor uni zaxirasiz bo‘sh holat bilan ustiga yozmasligi kerak', () => {
  const xom = JSON.stringify({ v: 2, xonalar: { 'lab-1': { tugadi: true, ball: 99 } } });
  const s = dokon(xom);
  store(s);
  const hozir = s.getItem(PROGRESS_KALIT);
  assert.ok(hozir === xom || [...s._m.keys()].some((k) => k !== PROGRESS_KALIT && s._m.get(k) === xom), 'v:2 yozuv darhol {v:1,xonalar:{}} bilan almashtirildi, nusxa saqlanmadi (progress.js:202)');
});

test('QA-004b: buzuq (o‘qib bo‘lmaydigan) yozuv ham — tiklashdan oldin zaxira kaliti ostida saqlanishi kerak', () => {
  const xom = '{"v":1,"xonalar":{"lab-1":{"tugadi":true,"ball":9';
  const s = dokon(xom);
  store(s);
  assert.ok([...s._m.values()].includes(xom), 'buzilgan matn qayta tiklashda yo‘qoladi — qo‘lda tuzatib bo‘lmaydi');
});

test('QA-005: idKochir sessiya.xona ni ham ko‘chirishi kerak («Davom ettirish» eski id ga olib bormasin)', () => {
  const xom = JSON.stringify({ v: 1, xonalar: { 'yoritish-01': { tugadi: true, ball: 5 } }, oxirgi: 'yoritish-01', sessiya: { xona: 'yoritish-01', stansiya: null, vaqt: Date.now(), boshlandi: 1, tugadi: false } });
  const p = store(dokon(xom));
  p.idKochir({ 'yoritish-01': 'lab-1' });
  const h = p.get();
  assert.equal(h.oxirgi, 'lab-1'); assert.ok(h.xonalar['lab-1']);
  assert.equal(h.sessiya.xona, 'lab-1', `sessiya.xona = «${h.sessiya.xona}» — house.json da bunday xona yo‘q`);
});

test('reset() — hammasi o‘chadi, kalit olib tashlanadi', () => {
  const s = xotira(); const p = store(s);
  p.xonaTugadi('lab-1', { ball: 1, vaqt: 1, xato: 0 }); p.reset();
  assert.deepEqual(p.get(), boshHolat()); assert.equal(s.getItem(PROGRESS_KALIT), null);
});

test('tahlil: sessiya/faoliyat maydonlari buzuq bo‘lsa — rad etiladi, qolgani saqlanadi', () => {
  const t = tahlil(JSON.stringify({ v: 1, xonalar: { 'lab-1': { tugadi: true, ball: 3 } }, faoliyat: { 'x': { s: 1 }, '2026-12-01': { s: 'a', n: 2 } }, sessiya: { xona: 5 } }));
  assert.deepEqual(Object.keys(t.holat.faoliyat), ['2026-12-01']);
  assert.equal(t.holat.sessiya, undefined);
  assert.equal(t.holat.xonalar['lab-1'].tugadi, true);
});
