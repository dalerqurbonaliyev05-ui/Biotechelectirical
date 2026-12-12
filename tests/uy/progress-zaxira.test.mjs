// QA-004 regressiya: o‘qib bo‘lmaydigan / boshqa versiyali progress bo‘sh holat bilan almashtirilishidan oldin
// «uy:progress:v1:bak:<vaqt>» ostida zaxiralanadi (eng ko‘pi 3 ta, eskilari almashtiriladi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgressStore, LocalStorageAdapter, PROGRESS_KALIT, ZAXIRA_SONI } from '../../uy/src/progress.js';

class Soxta {
  constructor(d = {}) { this.d = { ...d }; }
  getItem(k) { return k in this.d ? this.d[k] : null; }
  setItem(k, v) { this.d[k] = String(v); }
  removeItem(k) { delete this.d[k]; }
  get length() { return Object.keys(this.d).length; }
  key(i) { return Object.keys(this.d)[i] ?? null; }
}
const bak = (st) => Object.keys(st.d).filter((k) => k.startsWith(`${PROGRESS_KALIT}:bak:`)).sort();
const yangi = (st, t = 1000) => new ProgressStore(new LocalStorageAdapter(st), { soat: () => t });

test('zaxira soni — 3', () => assert.equal(ZAXIRA_SONI, 3));

test('buzuq JSON: tiklashdan oldin zaxiraga olinadi; asosiy kalit toza holat bilan almashtiriladi', () => {
  const xom = '{"v":1,"xonalar":{"lab-1":{"tugadi":true,"ball":9';
  const st = new Soxta({ [PROGRESS_KALIT]: xom });
  const p = yangi(st, 5000);
  assert.equal(p.tiklandi, true);
  assert.deepEqual(bak(st), [`${PROGRESS_KALIT}:bak:5000`]);
  assert.equal(st.d[`${PROGRESS_KALIT}:bak:5000`], xom, 'matn bayt-bayt saqlangan');
  assert.deepEqual(JSON.parse(st.d[PROGRESS_KALIT]), { v: 1, xonalar: {}, oxirgi: null });
});

test('kelajak versiyasi (v:2): yo‘qolmaydi — zaxirada; progress boshlang‘ich holatda ishlaydi', () => {
  const xom = JSON.stringify({ v: 2, xonalar: { 'lab-1': { tugadi: true, ball: 99 } } });
  const st = new Soxta({ [PROGRESS_KALIT]: xom });
  const p = yangi(st);
  assert.equal(bak(st).length, 1);
  assert.equal(st.d[bak(st)[0]], xom);
  assert.deepEqual(p.get().xonalar, {});
});

test('sog‘lom, bo‘sh yoki yo‘q yozuv — zaxira yaratilmaydi', () => {
  for (const d of [{}, { [PROGRESS_KALIT]: '' }, { [PROGRESS_KALIT]: JSON.stringify({ v: 1, xonalar: {}, oxirgi: null }) }]) {
    const st = new Soxta(d);
    yangi(st);
    assert.deepEqual(bak(st), []);
  }
});

test('eng ko‘pi 3 ta zaxira: eskisi almashtiriladi, eng yangi 3 tasi qoladi', () => {
  const st = new Soxta();
  for (let i = 1; i <= 5; i++) {
    st.d[PROGRESS_KALIT] = `buzuq-${i}`;
    yangi(st, i * 1000);
  }
  const k = bak(st);
  assert.equal(k.length, 3);
  assert.deepEqual(k.map((x) => st.d[x]), ['buzuq-3', 'buzuq-4', 'buzuq-5']);
});

test('bir xil buzuq matn takror zaxiralanmaydi; bir xil millisekundda to‘qnashuv yo‘q', () => {
  const st = new Soxta({ [PROGRESS_KALIT]: 'buzuq' });
  yangi(st, 7);
  st.d[PROGRESS_KALIT] = 'buzuq';
  yangi(st, 8);
  assert.equal(bak(st).length, 1, 'xuddi shu matn qayta saqlanmadi');
  st.d[PROGRESS_KALIT] = 'boshqa-buzuq';
  yangi(st, 8);
  assert.equal(bak(st).length, 2);
});

test('ikki tab: boshqa tab buzuq matn yozsa, birlashtirishdan oldin u ham zaxiraga olinadi', () => {
  const st = new Soxta();
  const A = yangi(st, 100);
  A.xonaTugadi('lab-1', { ball: 5, vaqt: 1, xato: 0 });
  st.d[PROGRESS_KALIT] = '{buzuq'; // boshqa tab (yoki boshqa dastur) buzuq matn qoldirdi
  A.faoliyatQosh(5);
  assert.ok(bak(st).some((k) => st.d[k] === '{buzuq'), 'buzuq matn yo‘qolmadi');
  assert.equal(JSON.parse(st.d[PROGRESS_KALIT]).xonalar['lab-1'].tugadi, true, 'A ning ma’lumoti saqlandi');
});

test('xotira to‘la (zaxira yozilmaydi) — yiqilmaydi, progress ishlaydi', () => {
  const st = new Soxta({ [PROGRESS_KALIT]: 'buzuq' });
  st.setItem = () => { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; };
  assert.doesNotThrow(() => yangi(st).xonaTugadi('lab-1', { ball: 1, vaqt: 1, xato: 0 }));
});

test('adapter zaxira bermasa (maxsus adapter) — oddiy tiklanadi', () => {
  let m = 'buzuq';
  const a = { oqi: () => m, yoz: (x) => { m = x; return true; }, ochir() { m = null; } };
  const p = new ProgressStore(a);
  assert.equal(p.tiklandi, true);
  assert.deepEqual(p.get().xonalar, {});
});
