// V3 SessionManager: ruxsatlar (mock — hech biri majburiy emas), seans natijasi, «Davom ettirish», autosave, orqaga, pauza.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruxsatlarSora, seansNatija, SessionManager } from '../../uy/src/sessiya/SessionManager.js';
import { ProgressStore, LocalStorageAdapter } from '../../uy/src/progress.js';

const xotira = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('ruxsatlar: iOS (requestPermission), fullscreen, orientatsiya qulfi, uyg‘oqlik — barchasi so‘raladi', async () => {
  const chaqir = [];
  const w = {
    DeviceOrientationEvent: { requestPermission: async () => { chaqir.push('ori'); return 'granted'; } },
    DeviceMotionEvent: { requestPermission: async () => { chaqir.push('mot'); return 'denied'; } },
    screen: { orientation: { lock: async (o) => { chaqir.push(`lock:${o}`); } } },
  };
  const d = { documentElement: { requestFullscreen: async () => { chaqir.push('fs'); } } };
  const n = await ruxsatlarSora({ window: w, document: d, uygoqYarat: () => ({ yoq: () => chaqir.push('uygoq') }) });
  assert.deepEqual(chaqir, ['uygoq', 'ori', 'mot', 'fs', 'lock:landscape']);
  assert.equal(n.orientatsiya, 'bor'); assert.equal(n.harakat, 'rad'); assert.equal(n.fullscreen, true); assert.equal(n.qulf, true);
});

test('ruxsatlar: hech biri qo‘llab-quvvatlanmasa / xato bersa — jim o‘tadi', async () => {
  const w = { screen: { orientation: { lock: async () => { throw new Error('NotSupported'); } } } };
  const d = { documentElement: { requestFullscreen: async () => { throw new Error('no'); } } };
  const n = await ruxsatlarSora({ window: w, document: d, uygoqYarat: () => { throw new Error('yo‘q'); } });
  assert.deepEqual(n, { orientatsiya: 'yoq', harakat: 'yoq', fullscreen: false, qulf: false, uygoq: null });
  const n2 = await ruxsatlarSora({ window: { DeviceOrientationEvent: {} }, document: {}, uygoqYarat: () => ({}) });
  assert.equal(n2.orientatsiya, 'bor', 'Android: requestPermission yo‘q — ruxsat kerak emas');
});

test('seans natijasi: vaqt, tugatilgan sxemalar, xatolar, yulduzlar (faqat shu seans)', () => {
  const n = seansNatija({ boshlandi: 1000, tugatilgan: [{ xato: 2, yulduz: 2 }, { xato: 0, yulduz: 3 }] }, 1000 + 125000);
  assert.deepEqual(n, { vaqtS: 125, sxemalar: 2, xatolar: 2, yulduz: 5 });
  assert.deepEqual(seansNatija({ boshlandi: 0, tugatilgan: [] }, 5), { vaqtS: 0, sxemalar: 0, xatolar: 0, yulduz: 0 });
});

test('autosave va «Davom ettirish»: holat ProgressStore da; tugagan yoki eski (24 soat) sessiya taklif qilinmaydi', () => {
  const progress = new ProgressStore(new LocalStorageAdapter(xotira()));
  const j = { id: 'lab-3', yur: { joriy: 'S3' }, v: { korinsin() {} }, vr: {} };
  const s = new SessionManager({ progress, joriy: () => j });
  assert.equal(s.davomMumkin(), null);
  s.seans.boshlandi = Date.now();
  s.saqla();
  const d = s.davomMumkin();
  assert.equal(d.xona, 'lab-3'); assert.equal(d.stansiya, 'S3'); assert.equal(d.tugadi, false);
  s.saqla({ tugadi: true });
  assert.equal(s.davomMumkin(), null);
  progress.sessiyaYoz({ tugadi: false, vaqt: Date.now() - 25 * 3600 * 1000 });
  assert.equal(s.davomMumkin(), null);
  // xona tugadi — seansga qo‘shiladi
  s.xonaTugadi({ id: 'lab-3', xato: 1, yulduz: 2 });
  assert.equal(s.seans.tugatilgan.length, 1);
});

test('orqaga (Android) — chiqish tasdig‘i; tanaffus 15 daqiqada (o‘chirilsa — yo‘q)', () => {
  const progress = new ProgressStore(new LocalStorageAdapter(xotira()));
  let sora = 0, tan = 0, sz = { tanaffus: true };
  globalThis.history = { pushState() {} };
  const s = new SessionManager({ progress, joriy: () => ({ id: 'hall', v: { korinsin() {} } }), chiqishSora: () => sora++, tanaffus: () => tan++, sozlama: { get: () => sz }, tanaffusMs: 100 });
  s.orqaga();
  assert.equal(sora, 0, 'sessiya faol emas');
  s.faol = true;
  s.orqaga();
  assert.equal(sora, 1);
  s._oxTanaffus = Date.now() - 200;
  s.tik();
  assert.equal(tan, 1);
  sz = { tanaffus: false };
  s._oxTanaffus = Date.now() - 200;
  s.tik();
  assert.equal(tan, 1);
});

test('progress v3 maydonlari: sessiya, faoliyat, yo‘nalish, maslahat, imtihon — saqlanadi va buzuqlari tashlanadi', () => {
  const st = xotira();
  const p = new ProgressStore(new LocalStorageAdapter(st));
  p.xonaTugadi('lab-1', { ball: 90, vaqt: 60, xato: 0, yonalish: 'yoritish', maslahat: 1, rejim: 'imtihon' }, '2026-12-01');
  p.faoliyatQosh(120, '2026-12-01');
  const h = new ProgressStore(new LocalStorageAdapter(st)).get();
  assert.equal(h.xonalar['lab-1'].yonalish, 'yoritish');
  assert.equal(h.xonalar['lab-1'].maslahat, 1);
  assert.deepEqual(h.xonalar['lab-1'].imtihon, { ball: 90, vaqt: 60, xato: 0 });
  assert.deepEqual(h.faoliyat['2026-12-01'], { s: 120, n: 1 });
  st.setItem('uy:progress:v1', JSON.stringify({ v: 1, xonalar: {}, faoliyat: { yomon: { s: 1 }, '2026-12-02': { s: 'x' } }, sessiya: { xona: 5 } }));
  const b = new ProgressStore(new LocalStorageAdapter(st)).get();
  assert.deepEqual(b.faoliyat, { '2026-12-02': { s: 0, n: 0 } });
  assert.equal(b.sessiya, undefined);
});
