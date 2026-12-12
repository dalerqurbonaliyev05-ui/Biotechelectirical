// VR tiniqligi (feat/vr-tiniqlik): moslashuvchan pixelRatio, stereo viewport, statik soya bayrog‘i, yozuv teksturasi,
// stansiya masofasi, rangli (vertex color) birlashtirish, sifat darajalari.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../../laboratoriya/vendor/three/three.module.min.js';
import {
  MoslashuvchanPR, stereoViewportlar, soyaQadam, soyaBirMarta, yozuvTeksturasi, kanvasMasshtab, pikselGradus, obyektPiksel, stansiyaMasofasi,
} from '../../laboratoriya/engine/render-sozlama.js';
import { statikBirlashtir, rangliMumkin } from '../../laboratoriya/engine/birlash.js';
import { sifatAniqla, SIFAT } from '../../laboratoriya/engine/sifat.js';

/** Kadr vaqtlari ketma-ketligini moslashuvchiga beradi; pr o‘zgarishlarini qaytaradi. */
function yugur(m, kadrMs, ms, t0 = 0) {
  const ozgarish = [];
  let t = t0;
  while (t < t0 + ms) { t += kadrMs; const y = m.qadam(kadrMs, t); if (y != null) ozgarish.push([Math.round(t), y]); }
  return { ozgarish, t };
}

test('moslashuvchan pr: sekin kadrlar (> 22 ms) — 0.25 qadam bilan pasayadi, pastki chegara 1.0', () => {
  const m = new MoslashuvchanPR({ boshlangich: 2, min: 1, max: 2, boshKutish: 0 });
  const { ozgarish } = yugur(m, 40, 30000);
  assert.deepEqual(ozgarish.map((x) => x[1]), [1.75, 1.5, 1.25, 1]);
  assert.equal(m.pr, 1);
  // har o‘zgarish orasida ≥ oyna + kutish (2 + 2 s) — tebranmaydi
  for (let i = 1; i < ozgarish.length; i++) assert.ok(ozgarish[i][0] - ozgarish[i - 1][0] >= 4000 - 40, `${ozgarish[i][0] - ozgarish[i - 1][0]} ms`);
});

test('moslashuvchan pr: tez (60 Hz, 16.7 ms) — sekin oshadi (2 ta yaxshi oyna), yuqori chegara max', () => {
  const m = new MoslashuvchanPR({ boshlangich: 1.5, min: 1, max: 2, boshKutish: 0 });
  const { ozgarish } = yugur(m, 16.7, 30000);
  assert.deepEqual(ozgarish.map((x) => x[1]), [1.75, 2]);
  assert.ok(ozgarish[0][0] >= 4000, 'birinchi oshish kamida 2 oynadan keyin');
});

test('moslashuvchan pr: oraliq zona (18–22 ms) — o‘zgarmaydi; boshlang‘ich kutish va uzilishlar hisobga olinmaydi', () => {
  const m = new MoslashuvchanPR({ boshlangich: 1.5, min: 1, max: 2 });
  assert.equal(yugur(m, 20, 20000).ozgarish.length, 0);
  const m2 = new MoslashuvchanPR({ boshlangich: 1.5, boshKutish: 2500 });
  assert.equal(yugur(m2, 50, 2400).ozgarish.length, 0, 'yuklanish silkinishi (boshKutish) — e’tiborsiz');
  const m3 = new MoslashuvchanPR({ boshlangich: 1.5, boshKutish: 0 });
  assert.equal(m3.qadam(5000, 100), null, 'fon tabdan qaytish (> 1 s kadr) — e’tiborsiz');
});

test('moslashuvchan pr: gisterezis — sekin↔tez almashinuvda pr har oynada tebranmaydi', () => {
  const m = new MoslashuvchanPR({ boshlangich: 1.5, min: 1, max: 2, boshKutish: 0 });
  let t = 0; const oz = [];
  for (let i = 0; i < 10; i++) { const r = yugur(m, i % 2 ? 16.7 : 30, 2100, t); oz.push(...r.ozgarish); t = r.t; }
  // sekin oynalar pasaytiradi, bitta tez oyna oshirmaydi (2 ta ketma-ket kerak)
  assert.ok(oz.every(([, p]) => p <= 1.5));
});

test('stereo viewport: pixelRatio dan qat’i nazar CSS px da simmetrik; aspect = (W/2)/H', () => {
  for (const [w, h] of [[667, 375], [667, 260], [844, 390]]) {
    const v = stereoViewportlar(w, h);
    assert.equal(v.chap[2], Math.floor(w / 2));
    assert.equal(v.ong[0] + v.ong[2], w);
    assert.equal(v.chap[0], 0);
    assert.equal(v.ong[0] - (v.chap[0] + v.chap[2]), w % 2); // toq kenglik — o‘rtada 1 px
    assert.equal(v.aspect, Math.floor(w / 2) / h);
  }
  // three: setViewport CSS px × pixelRatio — pr 1.5 va 2 da fizik viewport ham simmetrik
  for (const pr of [1, 1.25, 1.5, 2]) {
    const v = stereoViewportlar(667, 375);
    const chapF = Math.floor(v.chap[2] * pr), ongBosh = Math.floor(v.ong[0] * pr);
    assert.ok(Math.abs(ongBosh + chapF - Math.floor(667 * pr)) <= 1, `pr ${pr}`);
  }
});

test('statik soya: faqat sahna o‘zgarganda needsUpdate; autoUpdate bo‘lsa tegmaydi; VR — bir kadrda bir marta', () => {
  const sm = { enabled: true, autoUpdate: false, needsUpdate: false };
  assert.equal(soyaQadam(sm, true), false);
  assert.equal(sm.needsUpdate, true);
  sm.needsUpdate = false; // three render'dan keyin o‘zi tushiradi
  assert.equal(soyaQadam(sm, false), false);
  assert.equal(sm.needsUpdate, false, 'o‘zgarish yo‘q — qayta chizilmaydi');
  const dyn = { enabled: true, autoUpdate: true, needsUpdate: false };
  assert.equal(soyaQadam(dyn, true), true); // dinamik (yuqori) — bayroq kerak emas
  // soyaBirMarta: autoUpdate vaqtincha o‘chadi, bitta needsUpdate; tiklanadi
  const tikla = soyaBirMarta(dyn);
  assert.equal(dyn.autoUpdate, false); assert.equal(dyn.needsUpdate, true);
  tikla();
  assert.equal(dyn.autoUpdate, true);
  const off = { enabled: false, autoUpdate: true, needsUpdate: false };
  soyaBirMarta(off)();
  assert.equal(off.needsUpdate, false);
});

test('yozuv teksturasi: mipmap, trilinear, anisotropy ≤ 8, sRGB; kanvas 2× (≤ 1024)', () => {
  const t = yozuvTeksturasi(new THREE.Texture(), THREE, 16);
  assert.equal(t.colorSpace, THREE.SRGBColorSpace);
  assert.equal(t.generateMipmaps, true);
  assert.equal(t.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(t.anisotropy, 8);
  assert.equal(yozuvTeksturasi(new THREE.Texture(), THREE, 4).anisotropy, 4);
  assert.equal(yozuvTeksturasi(new THREE.Texture(), THREE, 0).anisotropy, 1);
  assert.equal(kanvasMasshtab(232, 592), 1.72); // avtomat old yuzi: 592 × 1.72 ≤ 1024
  assert.equal(kanvasMasshtab(128, 112), 2);
  assert.equal(kanvasMasshtab(2048, 2048), 1);
});

test('piksel/gradus va stansiya masofasi (iPhone 7: har ko‘z 750 fizik px)', () => {
  assert.equal(+pikselGradus(80, 750).toFixed(2), 9.38);
  assert.equal(+pikselGradus(75, 750).toFixed(2), 10);
  // 10 mm klemma: 1 m dan ~5 px, 0.5 m dan ~10 px (75° da)
  assert.ok(Math.abs(obyektPiksel(0.01, 1, 75, 750) - 4.9) < 0.2);
  assert.ok(Math.abs(obyektPiksel(0.01, 0.5, 75, 750) - 9.8) < 0.3);
  // Shit korpusi 0.44 × 0.48 m, FOV 75, ko‘z aspect 333/375: ~0.65 m (0.6–0.8 oralig‘ida)
  const d = stansiyaMasofasi({ h: 0.48, w: 0.44 }, 75, 333 / 375, 0.5);
  assert.ok(d > 0.6 && d < 0.8, String(d));
  // Kichik obyekt — qulaylik chegarasidan yaqin emas
  assert.equal(stansiyaMasofasi({ h: 0.05, w: 0.05 }, 75, 1, 0.5, 0.4), 0.4);
});

test('rangli birlashtirish: turli rangli teksturasiz materiallar bitta vertexColors materialga (1 draw call), rang saqlanadi', () => {
  const sahna = new THREE.Scene();
  const ranglar = [0xff0000, 0x00ff00, 0x0000ff];
  const meshlar = ranglar.map((c, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
    m.position.x = i; sahna.add(m); return m;
  });
  const tex = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  sahna.add(tex);
  sahna.updateMatrixWorld(true);
  const r = statikBirlashtir(THREE, [...meshlar, tex], sahna, new Set(), { rangli: true });
  assert.equal(r.keyin, 1);
  const bir = sahna.children.find((o) => o.userData.birlashgan);
  assert.equal(bir.userData.birlashgan, 3);
  assert.equal(bir.material.vertexColors, true);
  const c = bir.geometry.attributes.color;
  assert.ok(c);
  const birinchi = [c.getX(0), c.getY(0), c.getZ(0)], oxirgi = [c.getX(c.count - 1), c.getY(c.count - 1), c.getZ(c.count - 1)];
  assert.deepEqual(birinchi, [1, 0, 0]);
  assert.deepEqual(oxirgi, [0, 0, 1]);
  assert.ok(sahna.children.includes(tex), 'teksturali mesh rangli yo‘ldan chetda');
});

test('rangli birlashtirish: rangi o‘zgaradigan (rangIstisno), nur chiqaradigan, shaffof va Physical — pishirilmaydi', () => {
  assert.equal(rangliMumkin(new THREE.MeshStandardMaterial({ emissive: 0xff0000 })), false);
  assert.equal(rangliMumkin(new THREE.MeshStandardMaterial({ transparent: true })), false);
  assert.equal(rangliMumkin(new THREE.MeshPhysicalMaterial()), false);
  assert.equal(rangliMumkin(new THREE.MeshStandardMaterial({ color: 0x123456 })), true);
  const sahna = new THREE.Scene();
  const a = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
  const b = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0x00ff00 }));
  sahna.add(a, b); sahna.updateMatrixWorld(true);
  const r = statikBirlashtir(THREE, [a, b], sahna, new Set(), { rangli: true, rangIstisno: new Set([a]) });
  assert.equal(r.keyin, 0, 'a — rangIstisno, b yolg‘iz — birlashmaydi');
  assert.ok(sahna.children.includes(a) && sahna.children.includes(b));
});

test('sifat darajalari: hammasida MSAA va moslashuvchan pr (1–2); past — statik 1024 PCF soya, iPhone 7 standarti', () => {
  for (const nom of ['yuqori', 'orta', 'past']) {
    const s = SIFAT[nom];
    assert.equal(s.prMin, 1); assert.equal(s.prMax, 2);
    assert.equal(s.soya, true);
  }
  assert.equal(SIFAT.past.soyaStatik, true);
  assert.equal(SIFAT.orta.soyaStatik, true);
  const q = sifatAniqla('?quality=past');
  assert.equal(q.aa, true);
  assert.equal(q.adaptiv, false, '?quality= qo‘lda — moslashuv o‘chiq');
  assert.equal(sifatAniqla('?exp=0.85').exp, 0.85);
  assert.equal(sifatAniqla('?exp=9').exp, null);
});

test('view3d/vr: postprocessing yo‘q, VR standart FOV 75, soya ikki ko‘zda bir marta, raycast cheklangan', () => {
  const v3 = readFileSync(new URL('../../laboratoriya/engine/view3d.js', import.meta.url), 'utf8');
  const vr = readFileSync(new URL('../../laboratoriya/engine/vr.js', import.meta.url), 'utf8');
  assert.doesNotMatch(v3 + vr, /EffectComposer|FXAAShader|SMAAPass|ShaderPass/);
  assert.match(vr, /get\('vrfov'\)\) \|\| 75/);
  assert.match(vr, /soyaBirMarta\(r\.shadowMap\)/);
  assert.match(vr, /sahnaMaqsadiKesh\(\)/);
  assert.match(v3, /antialias: this\.sifat\.aa/);
  assert.match(v3, /new THREE\.PerspectiveCamera\(48, 1, 0\.05,/);
});
