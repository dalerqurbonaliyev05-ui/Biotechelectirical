// VR ko‘zoynak geometriyasi (engine/vr-geometriya.js): ekran mm, linza o‘qi, principal point siljishi, disparitet,
// avtomatik stereo kuchi, linza buzilishi, frustum, URL parametrlari (A/B/C/D havolalari).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LINZA, VR_STANDART, DIAGONALLAR, diagonalTop, ekranMm, ppmCss, linzaOqlari, ndcShift, disparitetMm, disparitetFoiz, sAuto,
  gBuzilish, buzilishTeskari, rtYarim, rtOlcham, kozFrustum, frustumMarkazNdc, vrParametrlar, yostiqChegaralar, yostiqRt, yostiqIchida, YOSTIQ,
} from '../../laboratoriya/engine/vr-geometriya.js';

const yaqin = (a, b, eps, m) => assert.ok(Math.abs(a - b) <= eps, `${m || ''} ${a} ≈ ${b} (±${eps})`);
const IP7 = ekranMm(4.7, 375, 667); // iPhone 7 (portret CSS o‘lchami ham ishlaydi)

test('ekran: iPhone 7 4.7″ → Wmm ≈ 104.06, Hmm ≈ 58.5; ppm ≈ 6.41 CSS px/mm', () => {
  yaqin(IP7.Wmm, 104.06, 0.01, 'Wmm');
  yaqin(IP7.Hmm, 58.51, 0.01, 'Hmm');
  assert.equal(IP7.L, 667); assert.equal(IP7.S, 375);
  yaqin(ppmCss(667, IP7.Wmm), 6.41, 0.005);
  assert.deepEqual(ekranMm(4.7, 667, 375), IP7); // landshaft ham bir xil
});

test('diagonal jadvali: iPhone 7/8/SE2/SE3 = 4.7″, Plus = 5.5″, X/XS/11 Pro = 5.8″; noma’lum — null', () => {
  assert.equal(diagonalTop(375, 667, 2), 4.7);
  assert.equal(diagonalTop(667, 375, 2), 4.7);
  assert.equal(diagonalTop(414, 736, 3), 5.5);
  assert.equal(diagonalTop(375, 812, 3), 5.8);
  assert.equal(diagonalTop(360, 740, 4), null);
  assert.ok(DIAGONALLAR.every((x) => x.d > 3.5 && x.d < 8 && x.w < x.h));
});

test('linza o‘qlari va ndcShift: IPD 64.5 → ±0.240, 58.5 → ±0.124, 70.5 → ±0.355 (chap ko‘z manfiy — tashqariga)', () => {
  for (const [ipd, kut] of [[64.5, 0.240], [58.5, 0.124], [70.5, 0.355]]) {
    const n = ndcShift(IP7.Wmm, ipd);
    yaqin(n.chap, -kut, 0.0015, `IPD ${ipd} chap`);
    yaqin(n.ong, kut, 0.0015, `IPD ${ipd} o‘ng`);
  }
  const o = linzaOqlari(IP7.Wmm, 64.5);
  yaqin(o.ong - o.chap, 64.5, 1e-9); // o‘qlar orasi = IPD
  yaqin((o.chap + o.ong) / 2, IP7.Wmm / 2, 1e-9); // ekran markaziga simmetrik
  // yarim ekran markazlari orasi ≈ 52 mm — linza o‘qlari (≥ 58.5) dan tor: rasm markazi tashqariga surilishi kerak
  yaqin(IP7.Wmm / 2, 52.03, 0.01);
});

test('disparitet: f · s · IPD / Z (mm) va yarim kenglikka nisbati', () => {
  yaqin(disparitetMm(45, 1, 0.0645, 1), 2.9025, 1e-9);
  yaqin(disparitetMm(45, 0.5, 0.0645, 2), 0.7256, 1e-4);
  assert.equal(disparitetMm(45, 0, 0.0645, 0.5), 0);
  yaqin(disparitetFoiz(0.78045, IP7.Wmm), 1.5, 0.001);
});

test('avtomatik stereo kuchi: Zmin dagi disparitet = yarim kenglikning 1.5%; [0.1, 0.5] oralig‘ida', () => {
  const s = sAuto(IP7.Wmm, 1.0, 45, 0.0645);
  yaqin(s, 0.269, 0.001);
  yaqin(disparitetFoiz(disparitetMm(45, s, 0.0645, 1.0), IP7.Wmm), 1.5, 1e-9);
  assert.equal(sAuto(IP7.Wmm, 0.1, 45, 0.0645), LINZA.sMin);
  assert.equal(sAuto(IP7.Wmm, 5, 45, 0.0645), LINZA.sMax);
  // Zmin ≥ ~0.37 m dan boshlab (s pastki chegarasi 0.1 dan yuqori) disparitet doim ≤ 1.5%; undan yaqinda s = 0.1 da qoladi
  assert.ok(disparitetFoiz(disparitetMm(45, sAuto(IP7.Wmm, 0.3, 45, 0.0645), 0.0645, 0.3), IP7.Wmm) > 1.5);
  for (const z of [0.38, 0.6, 1, 1.5, 3]) assert.ok(disparitetFoiz(disparitetMm(45, sAuto(IP7.Wmm, z, 45, 0.0645), 0.0645, z), IP7.Wmm) <= 1.5 + 1e-9, String(z));
});

test('buzilish: g(0) = 1, monoton o‘sadi; teskari funksiya aniq; k2 = 1.62·k1', () => {
  assert.equal(gBuzilish(0, 0.34), 1);
  let oldin = 1;
  for (let r = 0.05; r <= 1; r += 0.05) { const g = gBuzilish(r, 0.34); assert.ok(g > oldin, `r ${r}`); oldin = g; }
  yaqin(gBuzilish(0.5, 0.34), 1 + 0.34 * 0.25 + 0.34 * 1.62 * 0.0625, 1e-12);
  for (const d of [0, 1, 5, 10, 15, 20, 25]) {
    const u = d * gBuzilish(d / 45, 0.34);
    yaqin(buzilishTeskari(u, 45, 0.34), d, 1e-6, `d ${d}`);
  }
  assert.equal(buzilishTeskari(7, 45, 0), 7); // buzilishsiz — o‘zi
});

test('RT: S = R·g(R/f)·1.04 (iPhone 7: ≈ 22.6 mm, FOV ≈ 53°); o‘lcham [128, 1024], past darajada 0.75', () => {
  const S = rtYarim(20, 45, 0.34);
  yaqin(S, 22.64, 0.01);
  yaqin((2 * Math.atan(S / 45) * 180) / Math.PI, 53.4, 0.1);
  assert.equal(rtOlcham(S, 6.41, 2), Math.round(2 * S * 6.41 * 2));
  assert.equal(rtOlcham(S, 6.41, 2, 0.75), Math.round(2 * S * 6.41 * 2 * 0.75));
  assert.equal(rtOlcham(S, 20, 3), 1024);
  assert.equal(rtOlcham(1, 1, 1), 128);
});

test('ko‘z frustumi: principal point NDC = ndcShift (linza o‘qi); mm / tan = f', () => {
  const hw = 333, vh = 375, ppm = ppmCss(667, IP7.Wmm);
  const n = ndcShift(IP7.Wmm, 64.5);
  for (const ndc of [n.chap, n.ong, 0]) {
    const f = kozFrustum(hw, vh, ndc, ppm, 45);
    yaqin(frustumMarkazNdc(f), ndc, 1e-9);
    yaqin((f.ong - f.chap) * ppm * 45, hw, 1e-9); // eni: px → tan → px
    yaqin(f.tepa, -f.past, 1e-12);
  }
  // linza rejimida vertikal FOV fizik: viewport balandligi / f (iPhone 7 da ≈ 66°)
  const f0 = kozFrustum(hw, vh, 0, ppm, 45);
  yaqin((2 * Math.atan(f0.tepa) * 180) / Math.PI, 66.1, 0.1);
});

test('URL parametrlari: standart (D), A/B/C/D havolalari, qo‘lda saqlangan stereo kuchi', () => {
  assert.deepEqual({ ...vrParametrlar('') }, { ...VR_STANDART, res: null, fpsNazorat: true });
  const A = vrParametrlar('?vr_center=half&vr_stereo=1&vr_k1=0&vr_mask=0&vr_dark=0');
  assert.deepEqual([A.center, A.stereo, A.k1, A.mask, A.dark], ['half', 1, 0, false, false]);
  const B = vrParametrlar('?vr_center=half&vr_stereo=0&vr_k1=0&vr_mask=0&vr_dark=0');
  assert.deepEqual([B.center, B.stereo], ['half', 0]);
  const C = vrParametrlar('?vr_center=lens&vr_stereo=0&vr_k1=0&vr_mask=0&vr_dark=0');
  assert.deepEqual([C.center, C.stereo, C.k1, C.mask, C.dark], ['lens', 0, 0, false, false]);
  const D = vrParametrlar('?vr_center=lens&vr_stereo=auto&vr_k1=0.34&vr_mask=1&vr_dark=1');
  assert.deepEqual([D.center, D.stereo, D.k1, D.mask, D.dark], ['lens', 'auto', 0.34, true, true]);
  assert.equal(vrParametrlar('?vr_f=50&vr_r=18&vr_ca=0.5').f, 50);
  assert.equal(vrParametrlar('?vr_k1=9').k1, LINZA.k1); // chegaradan tashqari — standart
  assert.equal(vrParametrlar('', { stereo: '0.3' }).stereo, 0.3);
  assert.equal(vrParametrlar('?vr_stereo=auto', { stereo: '0.3' }).stereo, 'auto'); // URL ustun
  assert.equal(vrParametrlar('?vr_fps=0').fpsNazorat, false);
});

test('vr-test.html asosiy ilova bilan bir xil geometriya modulini ishlatadi va A/B/C/D havolalari bor', () => {
  const h = readFileSync(new URL('../../vr-test.html', import.meta.url), 'utf8');
  assert.match(h, /\/laboratoriya\/engine\/vr-geometriya\.js/);
  for (const q of ['vr_center=half&vr_stereo=1&vr_k1=0&vr_mask=0&vr_dark=0', 'vr_center=half&vr_stereo=0&vr_k1=0&vr_mask=0&vr_dark=0',
    'vr_center=lens&vr_stereo=0&vr_k1=0&vr_mask=0&vr_dark=0', 'vr_center=lens&vr_stereo=auto&vr_k1=0.34&vr_mask=1&vr_dark=1']) {
    assert.ok(h.includes(q.replace(/&/g, '&amp;')) || h.includes(q), q);
  }
});

test('vr.js: nishon va nazar — linza o‘qida; raycast kamera «oldinga» yo‘nalishi (NDC 0,0) bo‘ylab; FPS < 30 — buzilish o‘chadi', () => {
  const v = readFileSync(new URL('../../laboratoriya/engine/vr.js', import.meta.url), 'utf8');
  assert.match(v, /this\.v\.tanlaNdc\(0, 0\)/);          // nazar nuri — bosh kamerasi markazi (oldinga)
  assert.match(v, /linza rejimida — linza o‘qi \(principal point\)/);
  assert.match(v, /f\.ort > 1000 \/ 30/);
  assert.match(v, /this\.buzilishAvtoOchiq = true/);
  assert.doesNotMatch(v, /class="vr-chiq"/);              // o‘rta chiziqdagi «×» yo‘q
});

// ---------- yostiq (pillow) shakli ----------
const YQ = (o = {}) => yostiqChegaralar({ yarimEn: IP7.Wmm / 2, balandlik: IP7.Hmm, axisMm: IP7.Wmm / 2 - 64.5 / 2, f: 45, k1: 0.34, ...o });

test('yostiq: iPhone 7 (IPD 64.5) — Vv, Vo, Vi va manba chegaralari S = V·g(V/f)', () => {
  const c = YQ();
  yaqin(c.Vv, 0.95 * IP7.Hmm / 2, 1e-9, 'Vv = fill·Hmm/2');
  yaqin(c.Vo, 19.78, 0.01, 'Vo — o‘qdan tashqi chetgacha');
  yaqin(c.Vi, IP7.Wmm / 2 - c.Vo - 0.4, 1e-9, 'Vi — o‘qdan o‘rta chiziqgacha − 0.4 mm');
  for (const [V, S] of [[c.Vv, c.Sy], [c.Vo, c.So], [c.Vi, c.Si]]) yaqin(S, V * gBuzilish(V / 45, 0.34), 1e-9);
  yaqin(c.Sy, 33.62, 0.01); yaqin(c.So, 21.49, 0.01); yaqin(c.Si, 41.68, 0.01);
  assert.equal(YOSTIQ.fill, 0.95);
});

test('yostiq: markaz nuqtasida g = 1; k1 = 0 da S = V; simmetrik holatda So = Si', () => {
  assert.equal(gBuzilish(0, 0.34), 1);
  const c0 = YQ({ k1: 0 });
  assert.deepEqual([c0.Sy, c0.So, c0.Si], [c0.Vv, c0.Vo, c0.Vi]);
  const sim = yostiqChegaralar({ yarimEn: 50, balandlik: 60, axisMm: 25, f: 45, k1: 0.34, ichkiChet: 0 }); // o‘q yarim markazida
  yaqin(sim.So, sim.Si, 1e-12);
  yaqin(sim.Vo, sim.Vi, 1e-12);
  // tashqi tomon (Vo < Vi) — linza o‘qi yarim markazidan tashqariga surilgan (ndcShift < 0 bilan mos)
  const c = YQ();
  assert.ok(c.Vo < c.Vi && c.So < c.Si);
  yaqin(c.Vo / (IP7.Wmm / 4) - 1, ndcShift(IP7.Wmm, 64.5).chap, 0.02, 'o‘q joyi ndcShift bilan mos');
});

test('yostiq: RT o‘lchami (So+Si) × 2Sy · ppm · dpr (iPhone 7: ≈ 810 × 863), fill va vr_res bilan kichrayadi', () => {
  const rt = yostiqRt(YQ(), 6.41, 2);
  assert.deepEqual(rt, { w: Math.ceil((YQ().So + YQ().Si) * 12.82), h: Math.ceil(2 * YQ().Sy * 12.82) });
  assert.ok(Math.abs(rt.w - 810) <= 2 && Math.abs(rt.h - 863) <= 2, JSON.stringify(rt));
  const kichik = yostiqRt(YQ({ fill: 0.9 }), 6.41, 2, 0.75);
  assert.ok(kichik.w < rt.w && kichik.h < rt.h);
  assert.equal(yostiqRt(YQ(), 20, 3).w, 2048); // chegara
});

test('yostiq: pass mantig‘i — o‘q va chetlar o‘rtasi ko‘rinadi, burchaklar qora, ichkariga egilgan', () => {
  const c = YQ();
  assert.ok(yostiqIchida(0, 0, c, 45, 0.34));                     // markaz
  assert.ok(yostiqIchida(0, c.Vv * 0.999, c, 45, 0.34));          // tepa chetning o‘rtasi
  assert.ok(yostiqIchida(-c.Vo * 0.999, 0, c, 45, 0.34));         // tashqi chet o‘rtasi (chap ko‘z)
  assert.ok(yostiqIchida(c.Vi * 0.999, 0, c, 45, 0.34));          // o‘rta chiziq tomoni
  assert.ok(!yostiqIchida(-c.Vo * 0.98, c.Vv * 0.98, c, 45, 0.34)); // burchak — qora
  assert.ok(!yostiqIchida(c.Vi * 0.98, -c.Vv * 0.98, c, 45, 0.34));
  assert.ok(!yostiqIchida(0, c.Vv * 1.01, c, 45, 0.34));          // fill dan tashqari
  // o‘ng ko‘z — ko‘zgu: tashqi tomon +x
  assert.ok(yostiqIchida(c.Vo * 0.999, 0, c, 45, 0.34, undefined, false));
  assert.ok(!yostiqIchida(c.Vi * 1.01, 0, c, 45, 0.34, undefined, false));
  // chetlar ichkariga egilgan: tepa chet balandligi markazda Vv, chetga yaqinlashganda kamayadi
  const tepa = (dx) => { let a = 0, b = c.Vv * 1.2; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (yostiqIchida(dx, m, c, 45, 0.34)) a = m; else b = m; } return a; };
  assert.ok(tepa(0) > tepa(c.Vi * 0.5) && tepa(c.Vi * 0.5) > tepa(c.Vi * 0.85));
});

test('URL: ?vr_shape=pillow|circle (standart pillow), ?vr_fill=0.70..1.00 (standart 0.95)', () => {
  assert.equal(vrParametrlar('').shape, 'pillow');
  assert.equal(vrParametrlar('?vr_shape=circle').shape, 'circle');
  assert.equal(vrParametrlar('?vr_shape=xyz').shape, 'pillow');
  assert.equal(vrParametrlar('').fill, 0.95);
  assert.equal(vrParametrlar('?vr_fill=0.8').fill, 0.8);
  assert.equal(vrParametrlar('?vr_fill=0.5').fill, 0.95);
});
