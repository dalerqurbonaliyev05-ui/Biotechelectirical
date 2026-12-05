// QA §3: house.json validatsiyasi — sun’iy buzuq nusxalar bilan. Har biri aniq, tushunarli xato bilan to‘xtashi kerak (jim o‘tmasin).
//   cd uy/tools && npm run qa
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uyXatolari } from '../../uy/src/uy-reja.js';
import { vrBlokXatolari } from '../../uy/vendor/lab-v1/engine/vr-konfig.js';
import { uyReja, sxemaIdlar, nusxa } from './_yordam.mjs';

const ctx = () => ({ sxemaIdlar: sxemaIdlar(), vrTekshir: (vr) => vrBlokXatolari(vr) });
const buz = (f) => { const h = nusxa(uyReja()); f(h); return uyXatolari(h, ctx()); };
const xona = (h, id) => h.rooms.find((r) => r.id === id);

test('QA-ASOS: haqiqiy house.json xatosiz', () => {
  assert.deepEqual(uyXatolari(uyReja(), ctx()), []);
});

const holatlar = [
  ['mavjud bo‘lmagan sxema id', (h) => { xona(h, 'lab-3').scheme = 'yoq-sxema'; }, /mavjud bo‘lmagan sxema «yoq-sxema»/],
  ['siklik unlock (lab-1 ↔ lab-2)', (h) => { xona(h, 'lab-1').unlock = ['lab-2']; }, /siklik ochilish sharti: lab-1 → lab-2 → lab-1/],
  ['o‘ziga unlock', (h) => { xona(h, 'lab-2').unlock = ['lab-2']; }, /o‘zini talab qiladi/],
  ['yetim eshik (mavjud bo‘lmagan xonaga)', (h) => { xona(h, 'lab-1').doors[0].to = 'yoq-xona'; }, /yetim eshik → «yoq-xona»/],
  ['startdan yetib bo‘lmaydigan xona', (h) => { for (const r of h.rooms) r.doors = r.doors.filter((d) => d.to !== 'lab-21'); }, /lab-21: yetim xona/],
  ['takroriy xona id', (h) => { h.rooms.push({ ...xona(h, 'lab-1') }); }, /takroriy id: «lab-1»/],
  ['bo‘sh rooms', (h) => { h.rooms = []; }, /rooms: bo‘sh bo‘lmagan ro‘yxat/],
  ['start yo‘q', (h) => { delete h.start; }, /start: mavjud xona bo‘lishi kerak/],
  ['start mavjud bo‘lmagan xona', (h) => { h.start = 'yoq'; }, /start: mavjud xona/],
  ['start yopiq (unlock bor)', (h) => { xona(h, h.start).unlock = ['lab-1']; }, /start .* ochilish shartisiz/],
  ['layout havolasi buzuq', (h) => { xona(h, 'lab-2').layout = 'yoq-layout'; }, /noma’lum layout «yoq-layout»/],
  ['layout inline obyekt buzuq (olcham.x)', (h) => { xona(h, 'lab-2').layout = { olcham: { x: 99, z: 5 } }; }, /layout: olcham\.x/],
  ['ui bloki to‘liq emas (card yo‘q)', (h) => { xona(h, 'lab-2').ui = { status: 'open', category: 'motor' }; }, /ui\.card\.title/],
  ['ui.status noto‘g‘ri', (h) => { xona(h, 'lab-2').ui.status = 'ochiq'; }, /ui\.status — open \| soon/],
  ['ui.category noto‘g‘ri', (h) => { xona(h, 'lab-2').ui.category = 'yoq'; }, /ui\.category/],
  ['noma’lum tur', (h) => { xona(h, 'lab-2').type = 'nosozlik'; }, /noma’lum tur «nosozlik»/],
  ['version 2', (h) => { h.version = 2; }, /version: 1 bo‘lishi kerak/],
  ['eshiksiz xona', (h) => { xona(h, 'lab-2').doors = []; }, /eshik yo‘q/],
  ['eshik o‘ziga', (h) => { xona(h, 'lab-2').doors.push({ to: 'lab-2' }); }, /eshik o‘ziga olib boradi/],
  ['vr bloki buzuq (snap_mm 99)', (h) => { xona(h, 'lab-2').vr = { snap_mm: 99 }; }, /snap_mm/],
  ['unlock — mavjud bo‘lmagan xona', (h) => { xona(h, 'lab-2').unlock = ['yoq']; }, /noma’lum xona «yoq»/],
  ['unlock massiv emas', (h) => { xona(h, 'lab-2').unlock = 'lab-1'; }, /unlock — xona id lari ro‘yxati/],
];
for (const [nom, f, kut] of holatlar) {
  test(`house.json buzuq: ${nom} → aniq xato`, () => {
    const x = buz(f);
    assert.ok(x.length > 0, 'jim o‘tib ketdi (xato qaytmadi)');
    assert.ok(x.some((e) => kut.test(e)), `kutilgan xato topilmadi: ${kut}; qaytgan: ${JSON.stringify(x.slice(0, 3))}`);
  });
}

test('house.json: ildiz noto‘g‘ri turdagi bo‘lsa — ro‘yxat qaytadi, istisno tashlamaydi', () => {
  for (const v of [null, undefined, [], 'x', 5, true]) assert.deepEqual(uyXatolari(v, ctx()), ['house.json obyekt bo‘lishi kerak']);
});

test('QA-010: layout: "__proto__" — «noma’lum layout» xatosi bo‘lishi kerak (hozir: Object.prototype o‘tib ketadi, xabar chalg‘itadi)', () => {
  const x = buz((h) => { xona(h, 'lab-2').layout = '__proto__'; });
  assert.ok(x.some((e) => /noma’lum layout/.test(e)), `xabar chalg‘itadi: ${x[0]}`);
});

test('QA-011: doors massiv/obyekt bo‘lmasa (masalan {} yoki 5) — xato ro‘yxatda qaytishi kerak, istisno emas', () => {
  for (const v of [{}, 5, 'x']) {
    let x;
    assert.doesNotThrow(() => { x = buz((h) => { xona(h, 'lab-2').doors = v; }); }, `doors = ${JSON.stringify(v)}: validator qulaydi (BFS: «is not iterable»)`);
    assert.ok(x.some((e) => /doors|eshik/.test(e)), `xato eshiklarni ko‘rsatmaydi: ${JSON.stringify(x)}`);
  }
});

test('QA-012: layout.stansiyalar noto‘g‘ri tur (5 yoki [null]) — xato ro‘yxatda qaytishi kerak, istisno emas', () => {
  for (const v of [5, [null], 'x']) {
    assert.doesNotThrow(() => buz((h) => { xona(h, 'lab-2').layout = { stansiyalar: v }; }), `layout.stansiyalar = ${JSON.stringify(v)}: validator qulaydi`);
  }
});

test('QA-011/012 fuzz: tasodifiy buzishlarda validator hech qachon istisno tashlamaydi', () => {
  const qiymatlar = [null, undefined, 0, -1, 1e9, NaN, '', 'x', '__proto__', 'constructor', [], {}, [null], [[]], { uz: 5 }, true, false];
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const yollar = (o, p = []) => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [[...p, k], ...yollar(v, [...p, k])]) : []);
  const tushdi = [];
  for (let i = 0; i < 1500; i++) {
    const h = nusxa(uyReja());
    const ys = yollar(h);
    for (let k = 0; k < 1 + rnd(3); k++) {
      const y = ys[rnd(ys.length)];
      let o = h;
      for (const kk of y.slice(0, -1)) o = o?.[kk];
      if (o && typeof o === 'object') { if (rnd(5) === 0) delete o[y.at(-1)]; else o[y.at(-1)] = qiymatlar[rnd(qiymatlar.length)]; }
    }
    try { uyXatolari(h, ctx()); } catch (e) { tushdi.push(`${e.message}`); }
  }
  assert.deepEqual([...new Set(tushdi)].slice(0, 5), [], `validator ${tushdi.length} marta istisno tashladi`);
});
