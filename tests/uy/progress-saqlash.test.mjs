// QA-002 regressiya: saqlash muvaffaqiyatsiz bo‘lsa (xotira to‘la / taqiqlangan) — holat bir marta bildiriladi,
// progress to‘xtamaydi, qayta urinish saqlashni tiklaydi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgressStore, LocalStorageAdapter, PROGRESS_KALIT } from '../../uy/src/progress.js';

const xato = (nom) => { const e = new Error(nom); e.name = nom; return e; };
function xotira() {
  const m = new Map();
  const o = {
    holat: 'yaxshi', // 'yaxshi' | 'toldi' | 'taqiqlangan'
    getItem: (k) => { if (o.holat === 'taqiqlangan') throw xato('SecurityError'); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (o.holat === 'taqiqlangan') throw xato('SecurityError'); if (o.holat === 'toldi') throw xato('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, _m: m,
  };
  return o;
}

test('kuzat(): saqlash buzilganda bir marta, tiklanganda bir marta xabar beriladi (har yozishda emas)', () => {
  const st = xotira();
  const p = new ProgressStore(new LocalStorageAdapter(st));
  const h = [];
  p.kuzat((x) => h.push(x));
  st.holat = 'toldi';
  p.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  p.faoliyatQosh(5);
  p.faoliyatQosh(5);
  assert.deepEqual(h, [{ doimiy: false, sabab: 'toldi' }], 'bitta xabar');
  st.holat = 'yaxshi';
  p.faoliyatQosh(5);
  assert.deepEqual(h.at(-1), { doimiy: true, sabab: null });
  assert.equal(h.length, 2);
});

test('progress to‘xtamaydi: yozuv muvaffaqiyatsiz bo‘lsa ham holat xotirada o‘sib boradi', () => {
  const st = xotira(); st.holat = 'toldi';
  const p = new ProgressStore(new LocalStorageAdapter(st));
  p.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  p.xonaTugadi('lab-2', { ball: 80, vaqt: 20, xato: 1 });
  assert.deepEqual(Object.keys(p.get().xonalar), ['lab-1', 'lab-2']);
  assert.equal(st._m.size, 0, 'diskka hali tushmagan');
});

test('qaytaYoz(): xotira hamon to‘la — false (yiqilmaydi); joy bo‘shagach — true va diskka tushadi; sog‘lom holatda — hech narsa qilmaydi', () => {
  const st = xotira();
  const p = new ProgressStore(new LocalStorageAdapter(st));
  assert.equal(p.qaytaYoz(), false, 'saqlash sog‘lom — qayta urinish kerak emas');
  st.holat = 'toldi';
  p.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
  assert.equal(p.qaytaYoz(), false);
  assert.equal(p.saqlash().sabab, 'toldi');
  st.holat = 'yaxshi';
  assert.equal(p.qaytaYoz(), true);
  assert.deepEqual(p.saqlash(), { doimiy: true, sabab: null });
  assert.equal(JSON.parse(st._m.get(PROGRESS_KALIT)).xonalar['lab-1'].tugadi, true, 'to‘planib qolgan progress diskka tushdi');
});

test('taqiqlangan xotira: kuzat() «taqiqlangan» sababini beradi; progress ishlayveradi', () => {
  const st = xotira(); st.holat = 'taqiqlangan';
  const p = new ProgressStore(new LocalStorageAdapter(st));
  const h = [];
  p.kuzat((x) => h.push(x));
  p.xonaTugadi('lab-1', { ball: 1, vaqt: 1, xato: 0 });
  assert.equal(p.get().xonalar['lab-1'].tugadi, true);
  assert.equal(p.saqlash().sabab, 'taqiqlangan');
  assert.ok(h.length <= 1);
});

test('maxsus adapter (kuzat/qaytaYoz yo‘q): metodlar yiqilmaydi', () => {
  let m = null;
  const p = new ProgressStore({ oqi: () => m, yoz: (x) => { m = x; return true; }, ochir() { m = null; } });
  assert.doesNotThrow(() => { p.kuzat(() => {}); p.qaytaYoz(); });
});
