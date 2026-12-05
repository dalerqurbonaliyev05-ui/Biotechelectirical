// QA-003 regressiya: brauzer xotirasi yopiq (Safari private: SecurityError) yoki to‘la (QuotaExceededError) —
// sahifa yiqilmaydi, qiymat xotirada saqlanadi, holat bildiriladi; saqlash qaytib kelsa — tiklanadi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { XavfsizXotira, mahalliyXotira, seansXotira, xotiraTiklash, xatoSababi } from '../../uy/src/xotira.js';
import { ProgressStore, LocalStorageAdapter, PROGRESS_KALIT } from '../../uy/src/progress.js';
import { Sozlamalar, SOZLAMA_KALIT } from '../../uy/src/sozlamalar.js';

const xato = (nom) => { const e = new Error(nom); e.name = nom; return e; };
/** Xotira: taqiqlangan (har amalda SecurityError) yoki sig‘im cheklangan (QuotaExceededError). */
function soxta({ taqiqlangan = false, quota = false } = {}) {
  const m = new Map();
  const o = {
    quota, taqiqlangan,
    getItem: (k) => { if (o.taqiqlangan) throw xato('SecurityError'); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (o.taqiqlangan) throw xato('SecurityError'); if (o.quota) throw xato('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: (k) => { if (o.taqiqlangan) throw xato('SecurityError'); m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; }, _m: m,
  };
  return o;
}
const globalniBuz = (fn) => {
  const eski = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const eskiS = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const getter = { configurable: true, get() { throw xato('SecurityError'); } };
  Object.defineProperty(globalThis, 'localStorage', getter);
  Object.defineProperty(globalThis, 'sessionStorage', getter);
  xotiraTiklash();
  try { return fn(); } finally {
    for (const [k, d] of [['localStorage', eski], ['sessionStorage', eskiS]]) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
    xotiraTiklash();
  }
};

test('xatoSababi: QuotaExceededError → «toldi», SecurityError va boshqalar → «taqiqlangan»', () => {
  assert.equal(xatoSababi(xato('QuotaExceededError')), 'toldi');
  assert.equal(xatoSababi({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), 'toldi');
  assert.equal(xatoSababi({ code: 22 }), 'toldi');
  assert.equal(xatoSababi(xato('SecurityError')), 'taqiqlangan');
  assert.equal(xatoSababi(null), 'taqiqlangan');
});

test('Safari private: `localStorage` nomiga murojaatning o‘zi SecurityError — o‘ram istisno tashlamaydi, qiymat xotirada qoladi', () => {
  globalniBuz(() => {
    const l = mahalliyXotira(), s = seansXotira();
    assert.doesNotThrow(() => l.getItem('a'));
    assert.equal(l.getItem('a'), null);
    assert.equal(l.setItem('a', '1'), false, 'diskka yozilmadi');
    assert.equal(l.getItem('a'), '1', 'lekin shu seansda o‘qiladi');
    assert.doesNotThrow(() => { l.removeItem('a'); s.setItem('x', '2'); });
    assert.equal(l.getItem('a'), null);
    assert.equal(s.getItem('x'), '2');
    assert.deepEqual({ doimiy: l.doimiy, sabab: l.sabab }, { doimiy: false, sabab: 'taqiqlangan' });
    assert.deepEqual(l.sinov(), { doimiy: false, sabab: 'taqiqlangan' });
    assert.deepEqual(l.kalitlar(), []);
  });
});

test('Safari private: ProgressStore va Sozlamalar yaratiladi va ishlaydi (progress shu seansda saqlanadi), holat «yopiq»', () => {
  globalniBuz(() => {
    const p = new ProgressStore();
    p.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 });
    assert.equal(p.get().xonalar['lab-1'].tugadi, true);
    assert.deepEqual(p.saqlash(), { doimiy: false, sabab: 'taqiqlangan' });
    assert.deepEqual(p.saqlashSinovi(), { doimiy: false, sabab: 'taqiqlangan' });
    // xuddi shu seansda yangi ProgressStore (masalan, sahifa ichidagi qayta yaratish) yozilganini ko‘radi
    assert.equal(new ProgressStore().get().xonalar['lab-1']?.tugadi, true);
    const z = new Sozlamalar();
    assert.equal(z.set('vinyetka', false).vinyetka, false);
  });
});

test('Safari private: xotira obyekti bor, lekin getItem/setItem SecurityError tashlaydi — o‘qish null, yozish xotirada', () => {
  const st = soxta({ taqiqlangan: true });
  const a = new LocalStorageAdapter(st);
  assert.equal(a.oqi(), null);
  assert.equal(a.yoz('{"v":1}'), false);
  assert.equal(a.oqi(), '{"v":1}');
  assert.equal(a.holat().sabab, 'taqiqlangan');
  assert.equal(a.holat().doimiy, false);
});

test('QuotaExceededError: yozish diskka tushmaydi, qiymat xotirada; holat «toldi»; joy bo‘shagach keyingi yozish diskka tushadi va holat tiklanadi', () => {
  const st = soxta({ quota: true });
  const a = new LocalStorageAdapter(st);
  const hodisa = [];
  a.kuzat((h) => hodisa.push(h));
  assert.equal(a.yoz('A'), false);
  assert.equal(a.oqi(), 'A', 'xotiradagi qiymat o‘qiladi');
  assert.equal(st._m.size, 0, 'diskka yozilmagan');
  assert.deepEqual(a.holat(), { doimiy: false, sabab: 'toldi' });
  assert.equal(a.yoz('B'), false);
  assert.equal(hodisa.length, 1, 'holat o‘zgarmaguncha qayta xabar berilmaydi (spam yo‘q)');
  st.quota = false; // foydalanuvchi joy bo‘shatdi
  assert.equal(a.yoz('C'), true);
  assert.equal(st._m.get(PROGRESS_KALIT), 'C');
  assert.deepEqual(a.holat(), { doimiy: true, sabab: null });
  assert.deepEqual(hodisa.map((h) => h.doimiy), [false, true]);
});

test('QuotaExceededError: ProgressStore yiqilmaydi; sinov() «toldi»ni aytadi; joy bo‘shagach saqlash qaytadi', () => {
  const st = soxta({ quota: true });
  const p = new ProgressStore(new LocalStorageAdapter(st));
  p.xonaTugadi('lab-1', { ball: 80, vaqt: 10, xato: 1 });
  assert.equal(p.get().xonalar['lab-1'].tugadi, true);
  assert.deepEqual(p.saqlash(), { doimiy: false, sabab: 'toldi' });
  st.quota = false;
  p.faoliyatQosh(5);
  assert.deepEqual(p.saqlash(), { doimiy: true, sabab: null });
  assert.equal(JSON.parse(st._m.get(PROGRESS_KALIT)).xonalar['lab-1'].tugadi, true, 'xotiradagi holat diskka tushdi');
});

test('sog‘lom xotira: sinov() — doimiy, iz qoldirmaydi', () => {
  const st = soxta();
  const x = new XavfsizXotira(() => st);
  assert.deepEqual(x.sinov(), { doimiy: true, sabab: null });
  assert.equal(st._m.size, 0);
});

test('Sozlamalar: xotira taqiqlangan/to‘la bo‘lsa — set() yiqilmaydi, qiymat shu seansda saqlanadi', () => {
  for (const o of [{ taqiqlangan: true }, { quota: true }]) {
    const z = new Sozlamalar(soxta(o));
    assert.doesNotThrow(() => z.set('dwell', 1.5));
    assert.equal(z.get().dwell, 1.5);
  }
  assert.ok(SOZLAMA_KALIT);
});
