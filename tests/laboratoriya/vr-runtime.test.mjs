// Umumiy VR qatlami (sxemadan mustaqil): avtomatik konfiguratsiya, "vr" bloki validatsiyasi, o‘zaro ta’sir turlari,
// terminalga yopishish radiusi, C maslahati (qadam ketma-ketligi) — barcha katalog sxemalarida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tayyorla } from '../../laboratoriya/engine/simulator.js';
import { togriSimlar } from '../../laboratoriya/engine/checker.js';
import { vrKonfig, vrBlokXatolari, ozaroTuri, snapRadiuslari, SNAP_MM, OZARO } from '../../laboratoriya/engine/vr-konfig.js';
import { keyingiSim, guruhlarHolati, MaslahatC } from '../../laboratoriya/engine/vr-maslahat.js';

const yol = (f) => new URL(`../../laboratoriya/schemes/${f}`, import.meta.url);
const { sxemalar } = JSON.parse(readFileSync(yol('royxat.json')));
const SX = sxemalar.map((id) => JSON.parse(readFileSync(yol(`${id}.json`))));

test('vr bloki: barcha sxemalarda (bo‘lsa) validatsiyadan o‘tadi', () => {
  for (const s of SX) assert.deepEqual(vrBlokXatolari(s.vr), [], s.id);
});

test('vr bloki: noto‘g‘ri qiymatlar aniqlanadi', () => {
  assert.deepEqual(vrBlokXatolari(undefined), []);
  assert.ok(vrBlokXatolari([]).length);
  assert.ok(vrBlokXatolari({ boshqa: 1 })[0].includes('vr.boshqa'));
  assert.ok(vrBlokXatolari({ stansiyalar: ['X9'] }, ['', 'X1']).length);
  assert.ok(vrBlokXatolari({ snap_mm: 20 }).length);
  assert.deepEqual(vrBlokXatolari({ stansiyalar: ['X1'], nomlar: { X1: { uz: 'Quti' } }, boshlangich: 'X1', snap_mm: 11 }, ['', 'X1']), []);
});

test('konfig: avto sahna — UMUMIY birinchi, shit boshlang‘ich; bir turdagi bir nechta qurilma id bilan', () => {
  const s = SX.find((x) => x.id === 'motor-08');
  const els = tayyorla(s);
  const idlar = ['', '__shit', ...els.filter((e) => e.tur.startsWith('motor')).map((e) => e.id)];
  const k = vrKonfig(s, els, { stansiyaIdlar: idlar, avto: true });
  assert.equal(k.stansiyalar[0].kalit, '3d.umumiy');
  assert.equal(k.stansiyalar[1].kalit, '3d.shit');
  assert.equal(k.boshlangich, '__shit');
  const motorlar = k.stansiyalar.filter((x) => x.kalit === 'vr.st.motor');
  assert.ok(motorlar.length >= 2 && motorlar.every((m) => m.qoshimcha === m.id), 'bir nechta motor — «Motor M1», «Motor M2»…');
});

test('konfig: katta shit zonalari — «Shit 1», «Shit 2» (butun shit — «Shit»)', () => {
  const s = SX.find((x) => x.id === 'motor-08');
  const k = vrKonfig(s, tayyorla(s), { stansiyaIdlar: ['', '__shit', '__shit:1', '__shit:2', 'M1'], avto: true });
  assert.deepEqual(k.stansiyalar.slice(1, 4).map((x) => [x.kalit, x.qoshimcha ?? null, x.el]), [['3d.shit', null, null], ['3d.shit', '1', null], ['3d.shit', '2', null]]);
});

test('konfig: qo‘lda sahna (yoritish-01) — nomlar avvalgidek (Umumiy, Shit, Quti, Kalit, Lampa), boshlang‘ich — yo‘q (3D kamerasi)', () => {
  const s = SX.find((x) => x.id === 'yoritish-01');
  const els = tayyorla(s);
  const k = vrKonfig(s, els, { stansiyaIdlar: ['', 'Q1', 'X1', 'SA1', 'HL1'], avto: false });
  assert.deepEqual(k.stansiyalar.map((x) => x.kalit), ['3d.umumiy', '3d.shit', '3d.quti', '3d.kalit', '3d.lampa']);
  assert.ok(k.stansiyalar.every((x) => !x.qoshimcha));
  assert.equal(k.boshlangich, null);
});

test('konfig: "vr" bloki avtomatikni qo‘lda tuzatadi (tartib, nom, boshlang‘ich, snap)', () => {
  const s = { ...SX.find((x) => x.id === 'yoritish-02'), vr: { stansiyalar: ['HL1', '__shit'], nomlar: { HL1: { uz: 'Chiroq' } }, boshlangich: 'HL1', snap_mm: 12 } };
  const els = tayyorla(s);
  const k = vrKonfig(s, els, { stansiyaIdlar: ['', '__shit', 'SA1', 'HL1'], avto: true });
  assert.deepEqual(k.stansiyalar.map((x) => x.id), ['', 'HL1', '__shit']);
  assert.deepEqual(k.stansiyalar[1].matn, { uz: 'Chiroq' });
  assert.equal(k.boshlangich, 'HL1');
  assert.equal(k.snapMm, 12);
  // Noto‘g‘ri blok — avtomatik saqlanadi, xato qaytariladi
  const k2 = vrKonfig({ ...s, vr: { stansiyalar: ['YOQ'] } }, els, { stansiyaIdlar: ['', '__shit'], avto: true });
  assert.deepEqual(k2.stansiyalar.map((x) => x.id), ['', '__shit']);
  assert.ok(k2.xatolar.length);
});

test('o‘zaro ta’sir: barcha sxemalardagi bosiladigan qurilmalar umumiy ro‘yxatdagi turga tushadi', () => {
  const turlar = new Set();
  for (const s of SX) for (const el of tayyorla(s)) {
    const amallar = Object.keys(el.def.tugmalar || {});
    if (el.def.tugmaRejimi && !amallar.length) amallar.push('bos');
    for (const a of [null, ...amallar]) {
      const t = ozaroTuri(el, a);
      if (t) { assert.ok(OZARO[t], `${s.id}/${el.id}: ${t}`); turlar.add(t); }
    }
  }
  for (const t of ['lahzali', 'almash', 'pozitsiya']) assert.ok(turlar.has(t), `katalogda ${t} turi bor`);
  const tugma = { def: { tugmaRejimi: (a, p) => (p.tur === 'lahzali' ? 'lahzali' : 'almash') }, param: { tur: 'lahzali' } };
  assert.equal(ozaroTuri(tugma, 'bos'), 'lahzali');
  assert.equal(OZARO.lahzali.impulsMs, 400);
  assert.equal(ozaroTuri({ def: {} }), null);
});

test('snap: radius 9–13 mm, terminallar orasidan; zich terminal — 9 mm, yakka — 13 mm; qo‘lda (snap_mm) — o‘sha', () => {
  const r = snapRadiuslari([['A.1', [0, 0, 0]], ['A.2', [0.015, 0, 0]], ['B.1', [1, 0, 0]], ['C.1', [1.026, 0, 0]]]);
  assert.equal(r.get('A.1'), SNAP_MM.min / 1000);
  assert.ok(Math.abs(r.get('B.1') - 0.0117) < 1e-6);
  const yakka = snapRadiuslari([['Z.1', [0, 0, 0]]]);
  assert.equal(yakka.get('Z.1'), SNAP_MM.max / 1000);
  for (const v of r.values()) assert.ok(v >= 0.009 && v <= 0.013);
  assert.equal(snapRadiuslari([['A.1', [0, 0, 0]], ['A.2', [0.015, 0, 0]]], 12).get('A.1'), 0.012);
});

test('C maslahati: to‘g‘ri simlar ketma-ket ulansa, keyingi sim har doim ulanmagan juftlik; oxirida null', () => {
  for (const s of SX) {
    const els = tayyorla(s), togri = togriSimlar(s);
    const jami = guruhlarHolati(s, els, []).jami;
    assert.equal(guruhlarHolati(s, els, []).tayyor, 0, `${s.id}: boshida guruh tayyor emas`);
    const simlar = [];
    let qadam = 0;
    for (;;) {
      const k = keyingiSim(s, els, simlar);
      if (!k) break;
      assert.notEqual(k.a, k.b);
      // maslahat bo‘yicha ulaymiz: guruh «orqali» bo‘lsa — to‘g‘ri javobdagi quti bloki orqali
      const yangi = togri.filter((w) => !simlar.includes(w));
      const ulash = k.orqali ? yangi.filter((w) => w.a === k.a || w.a === k.b).slice(0, 2) : [{ id: `t${qadam}`, a: k.a, b: k.b }];
      assert.ok(ulash.length, `${s.id}: maslahat bo‘yicha ulab bo‘lmadi ${k.a}→${k.b}`);
      simlar.push(...ulash);
      assert.ok(++qadam < 200, `${s.id}: cheksiz sikl`);
    }
    assert.deepEqual(guruhlarHolati(s, els, simlar), { tayyor: jami, jami }, s.id);
  }
});

test('C maslahati: pog‘onalar 1 → 2 → 3 (3 dan oshmaydi); sim ulangach — yana 1 dan', () => {
  const s = SX.find((x) => x.id === 'yoritish-02');
  const els = tayyorla(s);
  const c = new MaslahatC();
  const simlar = [];
  assert.equal(c.bos(s, els, simlar).daraja, 1);
  const r2 = c.bos(s, els, simlar);
  assert.equal(r2.daraja, 2);
  assert.equal(c.bos(s, els, simlar).daraja, 3);
  assert.equal(c.bos(s, els, simlar).daraja, 3);
  simlar.push({ id: 's1', a: r2.sim.a, b: r2.sim.b });
  const r = c.bos(s, els, simlar);
  assert.equal(r.daraja, 1);
  assert.notDeepEqual([r.sim?.a, r.sim?.b], [r2.sim.a, r2.sim.b]);
});
