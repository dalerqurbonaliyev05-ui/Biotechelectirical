// house.json: tuzilma va semantik validatsiya, ochilish mantig‘i, xona turlari reestri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uyXatolari, ochiqmi, eshikHolati, umumiyProgress, keyingiXona, xonaOl } from '../../uy/src/uy-reja.js';
import { XONA_TURLARI } from '../../uy/src/xona-turlari.js';
import { uyniTekshir } from '../../scripts/validate-house.mjs';

const yol = (f) => new URL(`../../uy/${f}`, import.meta.url);
// ketma-ket ochilish mantig‘i sinaladi — test rejimi (unlockAll) o‘chirilgan; unlockAll bo‘yicha: tests/uy/unlockall.test.mjs
const UY = { ...JSON.parse(readFileSync(yol('house.json'))), unlockAll: false };
const SX = JSON.parse(readFileSync(yol('schemes/royxat.json'))).sxemalar;
const ctx = { sxemaIdlar: SX };
const nusxa = () => JSON.parse(JSON.stringify(UY));
const kichik = () => ({
  version: 1, start: 'hall',
  rooms: [
    { id: 'hall', type: 'hall', doors: [{ to: 'r1' }, { to: 'r2' }] },
    { id: 'r1', type: 'scheme', scheme: 'yoritish-01', unlock: [], doors: [{ to: 'hall' }, { to: 'r2' }] },
    { id: 'r2', type: 'scheme', scheme: 'yoritish-02', unlock: ['r1'], doors: [{ to: 'hall' }] },
  ],
});

test('house.json: haqiqiy fayl to‘g‘ri (scripts/validate-house.mjs bilan bir xil)', () => {
  assert.deepEqual(uyXatolari(UY, ctx), []);
  assert.deepEqual(uyniTekshir().xatolar, []);
});

test('house.json: katalogdagi har sxema uchun bitta xona, zal start', () => {
  const sx = UY.rooms.filter((r) => r.type === 'scheme').map((r) => r.scheme).sort();
  assert.deepEqual(sx, [...SX].sort());
  assert.equal(UY.start, 'hall');
  assert.equal(xonaOl(UY, 'hall').doors.filter((d) => xonaOl(UY, d.to).type === 'scheme').length, SX.length);
  assert.equal(xonaOl(UY, 'hall').type, 'markaz');
});

test('validatsiya: mavjud bo‘lmagan sxema, takroriy id, yetim eshik, noma’lum tur', () => {
  const a = kichik(); a.rooms[1].scheme = 'yoq-01';
  assert.ok(uyXatolari(a, ctx).some((x) => /mavjud bo‘lmagan sxema «yoq-01»/.test(x)));
  const b = kichik(); b.rooms[2].id = 'r1';
  assert.ok(uyXatolari(b, ctx).some((x) => /takroriy id/.test(x)));
  const c = kichik(); c.rooms[2].doors.push({ to: 'r9' });
  assert.ok(uyXatolari(c, ctx).some((x) => /yetim eshik → «r9»/.test(x)));
  const d = kichik(); d.rooms[1].type = 'nosozlik';
  assert.ok(uyXatolari(d, ctx).some((x) => /noma’lum tur «nosozlik»/.test(x)));
});

test('validatsiya: siklik ochilish sharti, yetim xona, eshiksiz xona, yopiq start', () => {
  const a = kichik(); a.rooms[1].unlock = ['r2'];
  assert.ok(uyXatolari(a, ctx).some((x) => /siklik ochilish sharti: .*r1.*r2/.test(x)));
  const b = kichik(); b.rooms.push({ id: 'r3', type: 'scheme', scheme: 'motor-01', doors: [{ to: 'hall' }] });
  assert.ok(uyXatolari(b, ctx).some((x) => /r3: yetim xona/.test(x)));
  const c = kichik(); c.rooms[2].doors = [];
  assert.ok(uyXatolari(c, ctx).some((x) => /r2: eshik yo‘q/.test(x)));
  const d = kichik(); d.rooms[0].unlock = ['r1'];
  assert.ok(uyXatolari(d, ctx).some((x) => /start .* ochilish shartisiz/.test(x)));
  const e = nusxa(); e.version = 2;
  assert.ok(uyXatolari(e, ctx).length);
});

test('ochilish mantig‘i: oldingisi tugaganda ochiladi; eshik holati va kerakli xonalar', () => {
  const p0 = { xonalar: {} };
  assert.equal(ochiqmi(UY, 'lab-1', p0), true);
  assert.equal(ochiqmi(UY, 'lab-2', p0), false);
  assert.deepEqual(eshikHolati(UY, 'lab-2', p0), { holat: 'yopiq', kerak: ['lab-1'] });
  const p1 = { xonalar: { 'lab-1': { tugadi: true, ball: 90 } } };
  assert.equal(eshikHolati(UY, 'lab-1', p1).holat, 'tugadi');
  assert.equal(eshikHolati(UY, 'lab-2', p1).holat, 'ochiq');
  assert.deepEqual(umumiyProgress(UY, p1), { tugagan: 1, jami: 21, ball: 90 });
  assert.equal(keyingiXona(UY, 'lab-1'), 'lab-2');
  assert.equal(keyingiXona(UY, 'lab-21'), null);
  assert.equal(keyingiXona(UY, 'hall'), 'lab-1');
});

test('reestr: yangi xona turi bitta joyda qo‘shiladi — validatsiya uni taniydi', () => {
  const uy = kichik();
  uy.rooms[2] = { id: 'r2', type: 'nosozlik', unlock: ['r1'], doors: [{ to: 'hall' }] };
  assert.ok(uyXatolari(uy, ctx).some((x) => /noma’lum tur/.test(x)));
  XONA_TURLARI.nosozlik = { tekshir: () => [], sxema: () => ({}), tugash: 'tekshiruv' };
  try {
    assert.deepEqual(uyXatolari(uy, ctx), []);
    assert.equal(umumiyProgress(uy, { xonalar: {} }).jami, 2);
  } finally { delete XONA_TURLARI.nosozlik; }
});

test('xona turlari: zal soxta sxemasi (bo‘sh, eshikli xona uchun), sxema xonasi "vr" override', () => {
  const z = XONA_TURLARI.hall.sxema(xonaOl(UY, 'hall'));
  assert.equal(z.elementlar.length, 0);
  assert.ok(z.sahna3d.xona.kenglik >= 10);
  const s = { id: 'yoritish-02', vr: { snap_mm: 10 } };
  const r = XONA_TURLARI.scheme.sxema({ scheme: 'yoritish-02', vr: { boshlangich: '__shit' } }, { sxemalar: new Map([['yoritish-02', s]]) });
  assert.deepEqual(r.vr, { snap_mm: 10, boshlangich: '__shit' });
  assert.equal(s.vr.boshlangich, undefined, 'asl sxema o‘zgarmaydi');
});

test('v2: xonalar qiyinlik tartibida, lab-1 — eng oddiy (avtomat + kalit + lampa), har xonada layout', () => {
  const x = UY.rooms.filter((r) => r.type === 'scheme');
  assert.equal(x.length, 21);
  assert.deepEqual(x.map((r) => r.id), Array.from({ length: 21 }, (_, i) => `lab-${i + 1}`));
  assert.equal(xonaOl(UY, 'lab-1').scheme, 'yoritish-02');
  const daraja = x.map((r) => JSON.parse(readFileSync(yol(`schemes/${r.scheme}.json`))).daraja);
  assert.deepEqual(daraja, [...daraja].sort((a, b) => a - b), 'daraja o‘smaydi');
  assert.equal(new Set(x.map((r) => r.scheme)).size, 21, 'har sxema bitta xona');
  assert.ok(new Set(x.map((r) => r.layout)).size >= 3, 'kamida 3 xil layout');
});

test('v2: layout validatsiyasi — noma’lum preset, xonadan tashqari stansiya, zalda layout', () => {
  const u = nusxa();
  u.rooms[1].layout = 'yoq-layout';
  assert.ok(uyXatolari(u, ctx).some((e) => /noma’lum layout/.test(e)));
  u.rooms[1].layout = { asos: 'lab-standard', stansiyalar: [{ id: 'S1', nom: 'a', x: 9, z: 1 }, { id: 'S2', nom: 'b', x: 1, z: 1 }], qoshni: [['S1', 'S2']], boshlangich: 'S1' };
  assert.ok(uyXatolari(u, ctx).some((e) => /xona ichida emas/.test(e)));
  const z = nusxa();
  z.rooms[0].layout = 'lab-standard';
  assert.ok(uyXatolari(z, ctx).some((e) => /zalda layout/.test(e)));
});
