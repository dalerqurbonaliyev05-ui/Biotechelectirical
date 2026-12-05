// QA §5 (qurilma o‘lchamlari, sof geometriya) va §6 (nazar/dwell). Ko‘pchiligi o‘tishi kutiladi (regressiya tarmog‘i);
// yiqilganlari hisobotda ID bilan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ILDIZ } from './_yordam.mjs';
const E = '../../uy/vendor/lab-v1/engine/';
const { Dwell, DWELL, dwellQirq } = await import(E + 'nazar.js');
const G = await import(E + 'vr-geometriya.js');
const { IPD, ipdQirq } = await import(E + 'vr-matematika.js');

// ── §6 Dwell ───────────────────────────────────────────────────────────────
test('dwell: 1.2 s dan oldin bajarilmaydi, 1.2 s da aniq bir marta bajariladi', () => {
  const d = new Dwell(DWELL.boshlangich);
  let n = 0;
  for (let i = 0; i < 11; i++) n += d.qadam('a', 0.1).bajar ? 1 : 0;
  assert.equal(n, 0, '1.1 s da bajarildi');
  n += d.qadam('a', 0.1).bajar ? 1 : 0;
  assert.equal(n, 1);
  for (let i = 0; i < 40; i++) n += d.qadam('a', 0.1).bajar ? 1 : 0;
  assert.equal(n, 1, 'qulf: nishon chiqmaguncha qayta bosilmaydi');
});

test('dwell: qo‘shni tugmaga sakrash progressni 0 ga tushiradi (A 1.0 s → B 0.3 s bajarilmaydi)', () => {
  const d = new Dwell(1.2);
  for (let i = 0; i < 10; i++) d.qadam('a', 0.1);
  const r = d.qadam('b', 0.3);
  assert.equal(r.bajar, false); assert.ok(Math.abs(r.progress - 0.25) < 1e-9);
});

test('dwell: nishon chiqib (null) qaytsa progress 0 dan boshlanadi; bajarilgan maqsadga qaytish qayta bosadi', () => {
  const d = new Dwell(1.0);
  for (let i = 0; i < 9; i++) d.qadam('a', 0.1);
  d.qadam(null, 0.1);
  let r = d.qadam('a', 0.5);
  assert.equal(r.bajar, false);
  assert.ok(Math.abs(r.progress - 0.5) < 1e-9);
  d.qadam('a', 0.5);              // bajarildi
  d.qadam(null, 0.1);             // chiqdi
  r = d.qadam('a', 1.0);
  assert.equal(r.bajar, true, 'chiqib qaytgach qayta bajarilishi kerak');
});

test('dwell: qo‘lda bosish (qulfla) dwell ni darhol qayta bosishdan saqlaydi', () => {
  const d = new Dwell(0.6);
  d.qadam('a', 0.3); d.qulfla('a');
  let n = 0; for (let i = 0; i < 20; i++) n += d.qadam('a', 0.1).bajar ? 1 : 0;
  assert.equal(n, 0);
});

test('dwell: dt NaN / manfiy / undefined — progress buzilmaydi', () => {
  const d = new Dwell(1.0);
  for (const dt of [NaN, -5, undefined, null]) { const r = d.qadam('a', dt); assert.equal(r.bajar, false); assert.ok(Number.isFinite(r.progress) && r.progress >= 0); }
});

test('dwellQirq: chegara 0.6–2.5, 0.1 qadam, son bo‘lmasa standart', () => {
  assert.equal(dwellQirq('x'), 1.2); assert.equal(dwellQirq(''), 1.2); assert.equal(dwellQirq(0), 0.6);
  assert.equal(dwellQirq(99), 2.5); assert.equal(dwellQirq(1.234), 1.2); // null chaqiruv joyida (vr.js:103 `dw == null`) tekshiriladi
});

test('vr.js: dwell dt ~0.25 s bilan qirqilgan (fon tabdan qaytganda tasodifiy bosish yo‘q)', () => {
  const s = readFileSync(join(ILDIZ, 'uy/vendor/lab-v1/engine/vr.js'), 'utf8');
  assert.match(s, /rdt\s*=\s*this\._oldT\s*\?\s*Math\.min\(0\.25/);
  assert.ok(0.25 < DWELL.min, 'dt chegarasi eng qisqa dwell dan kichik bo‘lishi shart');
});

// ── §5 Sintetik qurilmalar ────────────────────────────────────────────────
// [nom, diagonal″, uzun CSS px, qisqa CSS px, dpr] — nisbatlar 16:9 … 21:9
const QURILMALAR = [
  ['4.7″ 16:9 (iPhone 7)', 4.7, 667, 375, 2], ['5.0″ 16:9', 5.0, 640, 360, 3], ['5.5″ 16:9 (Plus)', 5.5, 736, 414, 3],
  ['5.8″ 19.5:9', 5.8, 812, 375, 3], ['6.1″ 19.5:9', 6.1, 844, 390, 3], ['6.4″ 20:9 (Android)', 6.4, 915, 412, 2.625],
  ['6.7″ 19.5:9', 6.7, 926, 428, 3], ['6.8″ 21:9', 6.8, 1000, 428, 3], ['7.0″ 18:9 (katta)', 7.0, 960, 480, 2],
];
const IPDLAR = [58.5, 64.5, 70.5];

test('qurilmalar: diagonal 4.7–7.0″ va nisbat 16:9–21:9 — Wmm/Hmm diagonalga mos, mm → px nolsiz', () => {
  for (const [nom, d, L, S] of QURILMALAR) {
    const { Wmm, Hmm } = G.ekranMm(d, L, S);
    assert.ok(Math.abs(Math.hypot(Wmm, Hmm) - d * 25.4) < 1e-6, nom);
    assert.ok(Math.abs(Wmm / Hmm - L / S) < 1e-9, nom);
    assert.ok(G.ppmCss(L, Wmm) > 3 && G.ppmCss(L, Wmm) < 20, `${nom}: ppm ${G.ppmCss(L, Wmm)}`);
  }
});

test('linza o‘qlari: ±IPD/2 ekran markaziga simmetrik, o‘z yarmi ichida; nishon o‘z o‘qida (ndcShift ±)', () => {
  for (const [nom, d, L, S] of QURILMALAR) for (const ipd of IPDLAR) {
    const { Wmm } = G.ekranMm(d, L, S);
    const o = G.linzaOqlari(Wmm, ipd);
    assert.ok(Math.abs((o.chap + o.ong) / 2 - Wmm / 2) < 1e-9, `${nom} ${ipd}: markazdan chetlashdi`);
    assert.ok(Math.abs(o.ong - o.chap - ipd) < 1e-9);
    assert.ok(o.chap > 0 && o.chap < Wmm / 2, `${nom} ${ipd}: chap o‘q chap yarmidan tashqarida (${o.chap.toFixed(1)} mm)`);
    assert.ok(o.ong > Wmm / 2 && o.ong < Wmm);
    const n = G.ndcShift(Wmm, ipd);
    assert.ok(Math.abs(n.chap + n.ong) < 1e-12, 'ko‘zlar teskari ishorali emas');
    assert.ok(Math.abs(n.chap) < 1, `${nom} ${ipd}: principal point ko‘z yarmidan chiqib ketdi (${n.chap})`);
    // nishon o‘z o‘qida: chap ko‘zning markaziy nuqtasi = linza o‘qi (Wmm/4 + shift·Wmm/4)
    assert.ok(Math.abs(Wmm / 4 + n.chap * (Wmm / 4) - o.chap) < 1e-9, `${nom} ${ipd}: nishon o‘qdan siljigan`);
  }
});

test('stereo 0%: ko‘zlar disparitetsiz (disparitetMm = 0), 100% — musbat va IPD ga chiziqli', () => {
  for (const ipd of IPDLAR) {
    assert.equal(G.disparitetMm(G.LINZA.f, 0, ipd / 1000, 1), 0);
    const a = G.disparitetMm(G.LINZA.f, 0.5, ipd / 1000, 1), b = G.disparitetMm(G.LINZA.f, 0.5, 2 * ipd / 1000, 1);
    assert.ok(Math.abs(b - 2 * a) < 1e-12);
  }
});

test('avto stereo: eng yaqin obyekt disparitet byudjeti (1.5%) dan oshmaydi (chegara sMin/sMax ichida)', () => {
  for (const [nom, d, L, S] of QURILMALAR) for (const ipd of IPDLAR) for (const z of [0.3, 0.5, 1, 2]) {
    const { Wmm } = G.ekranMm(d, L, S);
    const s = G.sAuto(Wmm, z, G.LINZA.f, ipd / 1000);
    assert.ok(s >= G.LINZA.sMin && s <= G.LINZA.sMax, `${nom}: s=${s}`);
    const foiz = G.disparitetFoiz(G.disparitetMm(G.LINZA.f, s, ipd / 1000, z), Wmm);
    if (s > G.LINZA.sMin + 1e-9 && s < G.LINZA.sMax - 1e-9) assert.ok(Math.abs(foiz - 1.5) < 1e-6, `${nom} ${ipd} z=${z}: ${foiz}%`);
    else if (s <= G.LINZA.sMin + 1e-9) assert.ok(foiz >= 1.5 - 1e-6, 'sMin pol — byudjetdan ko‘p bo‘lishi mumkin');
  }
});

test('QA-020: sAuto sMin polida eng yaqin obyekt disparitet byudjetidan oshib ketmasligi kerak (yaqin masofa + katta IPD)', () => {
  const buzilgan = [];
  for (const [nom, d, L, S] of QURILMALAR) for (const ipd of IPDLAR) for (const z of [0.25, 0.3, 0.5]) {
    const { Wmm } = G.ekranMm(d, L, S);
    const s = G.sAuto(Wmm, z, G.LINZA.f, ipd / 1000);
    const foiz = G.disparitetFoiz(G.disparitetMm(G.LINZA.f, s, ipd / 1000, z), Wmm);
    if (foiz > 1.5 + 1e-6) buzilgan.push(`${nom} IPD ${ipd} z=${z} m → ${foiz.toFixed(2)}%`);
  }
  assert.deepEqual(buzilgan, [], `byudjet (1.5%) oshdi: ${buzilgan.length} holat — ikkilanish (diplopiya) xavfi; QURILMADA tekshiriladi`);
});

test('IPD: 58.5/64.5/70.5 qabul qilinadi, chegaradan tashqari qirqiladi, 0.5 qadam', () => {
  for (const v of [58.5, 64.5, 70.5]) assert.equal(ipdQirq(v), v);
  assert.equal(ipdQirq(10), IPD.min); assert.equal(ipdQirq(999), IPD.max); assert.equal(ipdQirq('abc'), IPD.boshlangich);
  assert.equal(ipdQirq(64.74), 64.5); assert.equal(ipdQirq(Infinity), IPD.boshlangich);
});

test('diagonal: noma’lum telefon → null (standart 4.7″ ga tushadi); ma’lum telefon dpr ga qarab', () => {
  assert.equal(G.diagonalTop(667, 375, 2), 4.7);
  assert.equal(G.diagonalTop(375, 667, 2), 4.7, 'portret/landshaft farqsiz');
  assert.equal(G.diagonalTop(915, 412, 2.625), null);
  assert.equal(G.diagonalTop(1000, 428, 3), null);
});

test('QA-021: Android/noma’lum 6–7″ telefon qo‘lda diagonal kiritilmaguncha 4.7″ deb olinadi (jadvalda faqat iPhone) — standart natijani baholash', () => {
  // Jadvalda Android o‘lchamlari yo‘q: 915×412@2.625 (6.4″), 960×480@2 (7.0″) → diagonalTop null → DIAG_STANDART=4.7
  const noma = QURILMALAR.filter(([, , L, S, dpr]) => G.diagonalTop(L, S, dpr) == null);
  assert.ok(noma.length >= 4, 'jadvalda yo‘q qurilmalar soni');
  // 6.4″ telefonda 4.7″ deb hisoblasa, fizik o‘lcham ~27% kichik hisoblanadi → linza o‘qlari/ndcShift noto‘g‘ri.
  // Tuzatishdan keyin: vr.js standart diagonalni G.diagonalOl() dan oladi (ilgari — G.DIAG_STANDART doimiysi), sinov shuni tekshiradi.
  const standart = G.diagonalOl ? G.diagonalOl(915, 412, 2.625) : G.DIAG_STANDART;
  const haqiqiy = G.ekranMm(6.4, 915, 412).Wmm, xato = G.ekranMm(standart, 915, 412).Wmm;
  assert.ok(Math.abs(haqiqiy - xato) / haqiqiy < 0.05, `Wmm ${xato.toFixed(1)} (${standart}″) vs ${haqiqiy.toFixed(1)} (6.4″): farq ${(100 * (1 - xato / haqiqiy)).toFixed(0)}% — foydalanuvchi diagonalni qo‘lda kiritmasa VR noto‘g‘ri (QURILMADA tekshiriladi)`);
});

test('vrParametrlar: noto‘g‘ri URL qiymatlari standartga qaytadi (NaN, chegaradan tashqari)', () => {
  const p = G.vrParametrlar('?vr_k1=abc&vr_f=999&vr_r=-1&vr_fill=2&vr_stereo=7&vr_shape=x');
  assert.equal(p.k1, G.LINZA.k1); assert.equal(p.f, G.LINZA.f); assert.equal(p.r, G.LINZA.R); assert.equal(p.fill, 0.95);
  assert.equal(p.stereo, 'auto'); assert.equal(p.shape, 'pillow');
});

test('qurilma nomi shartlari: vr.js / vr-geometriya.js da telefon nomi bo‘yicha shoxlanish yo‘q (faqat iOS aniqlash vr-ekran.js da)', () => {
  const dir = join(ILDIZ, 'uy/vendor/lab-v1/engine');
  const topilgan = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.js') || statSync(join(dir, f)).isDirectory()) continue;
    const kod = readFileSync(join(dir, f), 'utf8').split('\n');
    kod.forEach((q0, i) => { const q = q0.replace(/\/\/.*$/, ''); if (/(iPhone ?\d|SM-[A-Z]\d|Pixel ?\d|Galaxy)/.test(q) && /(===|==|\.test\(|includes\(|indexOf\()/.test(q) && !/^\s*\/\//.test(q)) topilgan.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(topilgan, []);
});
