// QA-020 / QA-021 (uy nusxasi, UY-PATCH): avto stereo kuchi Zmin ≥ 0.2 m da byudjetdan oshmaydi; noma’lum telefon diagonali taxmini.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../uy/vendor/lab-v1/engine/vr-geometriya.js';

// [nom, haqiqiy diagonal, CSS katta, CSS kichik, dpr]
const QURILMALAR = [
  ['4.0″ iPhone SE', 4.0, 568, 320, 2], ['4.7″ iPhone 7', 4.7, 667, 375, 2], ['5.0″ Android', 5.0, 640, 360, 3],
  ['5.5″ Plus', 5.5, 736, 414, 3], ['6.1″', 6.1, 844, 390, 3], ['6.4″ Android', 6.4, 915, 412, 2.625],
  ['6.7″', 6.7, 926, 428, 3], ['6.8″ 21:9', 6.8, 1000, 428, 3], ['7.0″ 18:9', 7.0, 960, 480, 2],
];

test('QA-020: Zmin = vr.js poli (0.2 m) va undan uzoqda — barcha telefon/IPD da disparitet ≤ 1.5%', () => {
  const buz = [];
  for (const [nom, d, L, S] of QURILMALAR) for (const ipd of [58.5, 64.5, 70.5]) for (const z of [0.2, 0.25, 0.3, 0.5, 1, 2]) {
    const { Wmm } = G.ekranMm(d, L, S);
    const s = G.sAuto(Wmm, z, G.LINZA.f, ipd / 1000);
    const foiz = G.disparitetFoiz(G.disparitetMm(G.LINZA.f, s, ipd / 1000, z), Wmm);
    if (foiz > 1.5 + 1e-6) buz.push(`${nom} IPD ${ipd} z=${z}: ${foiz.toFixed(2)}%`);
    assert.ok(s >= G.LINZA.sMin && s <= G.LINZA.sMax, `${nom}: s=${s}`);
  }
  assert.deepEqual(buz, []);
});

test('QA-020: uzoq obyektlarda stereo kuchi o‘zgarmagan (sMax = 0.5 chegarasi)', () => {
  const { Wmm } = G.ekranMm(4.7, 667, 375);
  assert.equal(G.sAuto(Wmm, 2, G.LINZA.f, 0.0645), 0.5);
});

test('QA-021: noma’lum telefon diagonali taxmini haqiqiy qiymatdan ≤ 7% farq qiladi (dp zichligi 147–163 — tabiiy tarqoqlik; ilgari 4.7″ standart bilan ≤ 33%); ma’lum telefon — jadvaldan', () => {
  for (const [nom, d, L, S, dpr] of QURILMALAR) {
    const t = G.diagonalOl(L, S, dpr);
    assert.ok(Math.abs(t - d) / d <= 0.07, `${nom}: ${t}″ (haqiqiy ${d}″)`);
  }
  assert.equal(G.diagonalOl(667, 375, 2), 4.7, 'iPhone 7 — jadval');
  assert.equal(G.diagonalOl(375, 667, 2), 4.7, 'portret ham');
});

test('QA-021: diagonalTaxmin — buzuq kirish (0, NaN) → null; chegaralar [4, 7.5]', () => {
  assert.equal(G.diagonalTaxmin(0, 0), null);
  assert.equal(G.diagonalTaxmin(NaN, 400), null);
  assert.equal(G.diagonalTaxmin(200, 100), 4);
  assert.equal(G.diagonalTaxmin(3000, 2000), 7.5);
  assert.equal(G.diagonalOl(NaN, NaN, 2), G.DIAG_STANDART);
});
