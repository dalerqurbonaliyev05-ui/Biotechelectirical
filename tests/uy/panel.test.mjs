// V3 PanelRenderer: UV → vidjet, o‘lcham qoidalari, egri geometriya, dirty flag (faqat o‘zgarganda chiziladi), dispose.
// three — uy/vendor nusxasidan (_three-hook.mjs), canvas — soxta 2D kontekst (chizish chaqiruvlari sanaladi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import {
  vidjetTop, panelTekshir, kanvasOlcham, egriNuqta, konturYoli, uiScaleQirq, bosiladimi, yoyJoyi, MAX_TEKSTURA,
} from '../../uy/src/ui/vidjetlar.js';

register('./_three-hook.mjs', import.meta.url);

// soxta DOM canvas
const chaqiruv = { soni: 0 };
const kontekst = () => new Proxy({ measureText: (s) => ({ width: String(s).length * 10 }) }, {
  get(o, k) { if (k in o) return o[k]; return (...a) => { chaqiruv.soni++; return a; }; },
  set() { return true; },
});
globalThis.document = { createElement: () => { const c = { width: 0, height: 0, getContext: () => (c._k ||= kontekst()) }; return c; } };
const { Panel, Panellar, panelGeometriya } = await import('../../uy/src/ui/PanelRenderer.js');

const SPEC = {
  id: 'sinov', w: 2.0, h: 1.0, R: 2.0, ppm: 512,
  vidjetlar: [
    { id: 'sarlavha', tur: 'Text', x: 0.1, y: 0.05, w: 1.8, h: 0.12, matn: 'Salom' },
    { id: 'a', tur: 'Button', x: 0.1, y: 0.3, w: 0.8, h: 0.2, matn: 'A' },
    { id: 'b', tur: 'Button', x: 1.0, y: 0.3, w: 0.8, h: 0.2, matn: 'B', ochiq: false },
    { id: 'k', tur: 'Card', x: 0.1, y: 0.6, w: 0.8, h: 0.35, sarlavha: 'Karta', bosiladi: true },
    { id: 'st', tur: 'Stat', x: 1.0, y: 0.6, w: 0.8, h: 0.35, qiymat: 3, nom: 'xona' },
  ],
};

test('UV → vidjet: bosiladigan vidjet, o‘chirilgan / matn / bo‘sh joy — null', () => {
  // u — chapdan, v — pastdan; 'a' markazi (0.5 m, 0.4 m) → u = 0.25, v = 1 − 0.4 = 0.6
  assert.equal(vidjetTop(SPEC, 0.25, 0.6), 'a');
  assert.equal(vidjetTop(SPEC, 0.7, 0.6), null, 'b o‘chirilgan');
  assert.equal(vidjetTop(SPEC, 0.5, 0.9), null, 'matn bosilmaydi');
  assert.equal(vidjetTop(SPEC, 0.25, 0.2), 'k', 'karta bosiladi: true');
  assert.equal(vidjetTop(SPEC, 0.7, 0.2), null, 'Stat bosilmaydi');
  assert.equal(vidjetTop(SPEC, 0.99, 0.99), null);
  assert.equal(vidjetTop(SPEC, null, 0.5), null);
  assert.equal(bosiladimi({ tur: 'Toggle' }), true);
  assert.equal(bosiladimi({ tur: 'Card' }), false);
});

test('o‘lcham qoidalari (2 m): matn ≥ 0.06 m, tugma ≥ 0.18 m, oraliq ≥ 0.05 m, chegara', () => {
  assert.deepEqual(panelTekshir(SPEC), []);
  const yomon = { ...SPEC, vidjetlar: [
    { id: 'm', tur: 'Text', x: 0, y: 0, w: 1, h: 0.1, olcham: 0.04, matn: 'kichik' },
    { id: 't', tur: 'Button', x: 0, y: 0.2, w: 0.5, h: 0.12, matn: 'past' },
    { id: 'u', tur: 'Button', x: 0.52, y: 0.2, w: 0.5, h: 0.2, matn: 'yaqin' },
    { id: 'z', tur: 'Button', x: 1.9, y: 0.9, w: 0.5, h: 0.2, matn: 'chet' },
    { id: 'q', tur: 'Video', x: 0, y: 0.5, w: 0.1, h: 0.1 },
  ] };
  const x = panelTekshir(yomon).join(' | ');
  assert.match(x, /m: matn/);
  assert.match(x, /t: bosiladigan balandligi/);
  assert.match(x, /t ↔ u: oraliq/);
  assert.match(x, /z: panel chegarasidan/);
  assert.match(x, /noma’lum tur «Video»/);
  // masofa 1 m da qoidalar yumshoqroq (proporsional)
  assert.ok(!panelTekshir({ ...yomon, vidjetlar: yomon.vidjetlar.slice(0, 1) }, 1).length);
  assert.equal(uiScaleQirq(3), 1.4); assert.equal(uiScaleQirq(0.1), 0.8); assert.equal(uiScaleQirq('x'), 1);
});

test('tekstura ≤ 2048 px; egri nuqta va yoy joyi', () => {
  const o = kanvasOlcham({ w: 4, h: 1.5, ppm: 1024 });
  assert.ok(o.w <= MAX_TEKSTURA && o.h <= MAX_TEKSTURA);
  assert.equal(o.w, 2048);
  assert.deepEqual(egriNuqta(0, 0.5, 2), [0, 0.5, 0]);
  const [x, , z] = egriNuqta(2 * Math.PI / 4, 0, 2); // chorak yoy: chetlari ko‘ruvchiga yaqin
  assert.ok(Math.abs(x - 2 * Math.sin(Math.PI / 4)) < 1e-9 && z > 0);
  assert.deepEqual(egriNuqta(0.3, 0.1, 0, 0.01), [0.3, 0.1, 0.01]);
  const j = yoyJoyi({ x: 0, z: 0 }, 0, 2, 1.6);
  assert.deepEqual([j.x + 0, j.y, j.z], [0, 1.6, -2]);
  const yo = konturYoli(SPEC, SPEC.vidjetlar[1]);
  assert.deepEqual(yo[0], yo.at(-1), 'kontur yopiq');
});

test('egri panel geometriyasi: UV saqlanadi, chetlari ko‘ruvchiga (+z) egilgan', () => {
  const g = panelGeometriya(SPEC);
  const p = g.attributes.position, uv = g.attributes.uv;
  let maxZ = -Infinity, minZ = Infinity;
  for (let i = 0; i < p.count; i++) { maxZ = Math.max(maxZ, p.getZ(i)); minZ = Math.min(minZ, p.getZ(i)); }
  assert.ok(minZ >= 0 && minZ < 0.01 && maxZ > 0.2);
  assert.equal(uv.count, p.count);
  g.dispose();
});

test('dirty flag: faqat yangila() dan keyin bir marta qayta chiziladi; dispose', () => {
  const p = new Panel(SPEC);
  assert.equal(p.chizildi, 1);
  const n0 = chaqiruv.soni;
  for (let i = 0; i < 5; i++) assert.equal(p.chiz(), false);
  assert.equal(chaqiruv.soni, n0, 'o‘zgarishsiz — kanvasga chizilmaydi');
  p.yangila({ vidjetlar: SPEC.vidjetlar.map((w) => (w.id === 'st' ? { ...w, qiymat: 4 } : w)) });
  assert.equal(p.chiz(), true);
  assert.equal(p.chiz(), false);
  assert.equal(p.chizildi, 2);
  // userData: vidjet UV dan; yashirin panel — nishon emas
  assert.equal(p.mesh.userData.vidjet({ x: 0.25, y: 0.6 }), 'a');
  p.korinsin(false);
  assert.equal(p.mesh.userData.vidjet({ x: 0.25, y: 0.6 }), null);
  assert.equal(p.mesh.layers.mask, 1 << 2);
  // hover konturi — drawRange, vidjet almashganda geometriya
  p.korinsin(true);
  p.hover('a', 0.5);
  assert.ok(p.kontur.visible && p.kontur.geometry.drawRange.count > 0);
  let tozalandi = 0;
  p.mesh.geometry.addEventListener('dispose', () => tozalandi++);
  p.tx.addEventListener('dispose', () => tozalandi++);
  p.mesh.material.addEventListener('dispose', () => tozalandi++);
  p.yoqot();
  assert.equal(tozalandi, 3);
  assert.equal(p.c.width, 0);
});

test('Panellar: VR maqsadi (bitta Dwell) → hover; bosish — panel/vidjet id; dwell vaqti vidjetdan', () => {
  const scene = { add() {} }, bos = [], bosildi = [];
  const vr = { faol: true, maqsad: { kalit: 'uy:panel:sinov:a' }, dwell: { t: 0.6, vaqt: 1.2 } };
  const P = new Panellar(scene, bos, { vrOl: () => vr, bosildi: (p, w) => bosildi.push(`${p}/${w}`) });
  const p = P.qosh({ ...SPEC, vidjetlar: SPEC.vidjetlar.map((w) => (w.id === 'a' ? { ...w, dwellS: 2 } : w)) });
  assert.equal(bos.length, 1);
  P.kadr();
  assert.equal(p.konturId, 'a');
  assert.ok(Math.abs(p.p.v - 0.5) < 1e-9);
  assert.equal(P.uyBosildi({ ...p.mesh.userData, uv: { x: 0.25, y: 0.6 } }), true);
  assert.deepEqual(bosildi, ['sinov/a']);
  assert.equal(p.mesh.userData.dwellS({ x: 0.25, y: 0.6 }), 2);
  assert.equal(P.uyBosildi({ tur: 'uy', id: 'halqa:S1' }), false);
  P.yoqot();
});

test('modal spetsifikatsiyalari (1.5 m) o‘lcham qoidalariga mos; «Ha, chiqish» — 2 s dwell', async () => {
  const m = await import('../../uy/src/sessiya/modallar.js');
  const t = (k) => k;
  const specs = [m.markazlashSpec(t), m.chiqishSpec(t), m.natijaSpec(t, { vaqtS: 125, sxemalar: 2, xatolar: 1, yulduz: 5 }), m.davomSpec(t), m.tanaffusSpec(t),
    ...[0, 1, 2].map((q) => m.ustaSpec(t, q, { glide: 'oddiy', uiScale: 1 }))];
  for (const s of specs) assert.deepEqual(panelTekshir(s, m.MODAL_R), [], JSON.stringify(s.vidjetlar.map((v) => v.id)));
  assert.equal(m.chiqishSpec(t).vidjetlar.find((v) => v.id === 'ha').dwellS, 2);
  assert.ok(m.chiqishSpec(t).w / m.MODAL_R < 0.9, 'kenglik linzaga sig‘adi (< ~52°)');
});
