// house.json: tuzilma va semantik validatsiya, ochilish mantig‘i, xona turlari reestri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uyXatolari, ochiqmi, eshikHolati, umumiyProgress, keyingiXona, xonaOl } from '../../uy/src/uy-reja.js';
import { XONA_TURLARI } from '../../uy/src/xona-turlari.js';
import { uyniTekshir } from '../../scripts/validate-house.mjs';

const yol = (f) => new URL(`../../uy/${f}`, import.meta.url);
const UY = JSON.parse(readFileSync(yol('house.json')));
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
  assert.equal(xonaOl(UY, 'hall').doors.length, SX.length);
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
  assert.equal(ochiqmi(UY, 'yoritish-01', p0), true);
  assert.equal(ochiqmi(UY, 'yoritish-02', p0), false);
  assert.deepEqual(eshikHolati(UY, 'yoritish-02', p0), { holat: 'yopiq', kerak: ['yoritish-01'] });
  const p1 = { xonalar: { 'yoritish-01': { tugadi: true, ball: 90 } } };
  assert.equal(eshikHolati(UY, 'yoritish-01', p1).holat, 'tugadi');
  assert.equal(eshikHolati(UY, 'yoritish-02', p1).holat, 'ochiq');
  assert.deepEqual(umumiyProgress(UY, p1), { tugagan: 1, jami: 21, ball: 90 });
  assert.equal(keyingiXona(UY, 'yoritish-01'), 'yoritish-02');
  assert.equal(keyingiXona(UY, 'avtomatika-01'), null);
  assert.equal(keyingiXona(UY, 'hall'), 'yoritish-01');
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
