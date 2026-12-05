// V3 Markaz: kartalar (house.json ui), guruhlar, tavsiya, natijalar (faqat haqiqiy ma’lumot), panel spetsifikatsiyalari (o‘lcham qoidalari).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kartalar, guruhlar, tavsiya, sahifa, GURUHLAR } from '../../uy/src/markaz/kartalar.js';
import { natijalar, yulduz, oxirgiKunlar } from '../../uy/src/markaz/natijalar.js';
import { oldSpec, menyuSpec, natijaPanelSpec, orqaSpec, kirishSpec, BOLIMLAR, OLD, MENYU, NATIJA, KIRISH } from '../../uy/src/markaz/spec.js';
import { panelTekshir, vidjetTop } from '../../uy/src/ui/vidjetlar.js';

// ketma-ket ochilish mantig‘i sinaladi — test rejimi (unlockAll) o‘chirilgan; unlockAll bo‘yicha: tests/uy/unlockall.test.mjs
const UY = { ...JSON.parse(readFileSync(new URL('../../uy/house.json', import.meta.url))), unlockAll: false };
const tx = (v) => (typeof v === 'string' ? v : v?.uz);
const t = (k, p) => (p ? `${k} ${JSON.stringify(p)}` : k);
const P0 = { xonalar: {} };

test('kartalar: barcha sxema xonalari va «soon»; holat ochilish grafidan; sarlavha — sxema nomi', () => {
  const k = kartalar(UY, P0, { tx });
  const sx = k.filter((x) => x.xona);
  assert.equal(sx.length, 21);
  assert.equal(k.find((x) => x.id === 'lab-1').holat, 'open');
  assert.equal(k.find((x) => x.id === 'lab-2').holat, 'yopiq');
  for (const x of k.filter((y) => y.holat === 'soon')) assert.equal(x.xona, null);
  const p1 = { xonalar: { 'lab-1': { tugadi: true, ball: 95, engYaxshiBall: 95 } } };
  const k1 = kartalar(UY, p1, { tx });
  assert.equal(k1.find((x) => x.id === 'lab-1').holat, 'tugadi');
  assert.equal(k1.find((x) => x.id === 'lab-1').ball, 95);
  assert.equal(tavsiya(UY, P0), 'lab-1');
  assert.equal(tavsiya(UY, p1), 'lab-2');
});

test('guruhlar: 4 ta (Montaj, Motor, Rele, Energiya); kirish xonasi — birinchi ochiq; sxemasiz guruh — kirib bo‘lmaydi', () => {
  const g = guruhlar(UY, P0, { tx });
  assert.deepEqual(g.map((x) => x.id), GURUHLAR.map((x) => x.id));
  const by = Object.fromEntries(g.map((x) => [x.id, x]));
  assert.equal(by.montaj.kirish, 'lab-1');
  assert.ok(by.motor.jami > 0);
  assert.equal(by.energiya.jami, 0);
  assert.equal(by.energiya.kirish, null);
  assert.deepEqual(sahifa([1, 2, 3, 4, 5, 6, 7], 1, 6), { kartalar: [7], sahifa: 1, jami: 2 });
  assert.equal(sahifa([1], 9, 6).sahifa, 0);
});

test('natijalar: faqat ProgressStore dan (tugagan, vaqt, xato, maslahat, yulduz, 7 kun, yo‘nalish, yutuqlar)', () => {
  const bugun = new Date(2026, 11, 2);
  const p = {
    xonalar: {
      'lab-1': { tugadi: true, ball: 95, engYaxshiBall: 95, xato: 0, maslahat: 1, yonalish: 'yoritish' },
      'lab-4': { tugadi: true, ball: 60, xato: 3, maslahat: 2, yonalish: 'motorlar', imtihon: { ball: 60 } },
      'lab-2': { tugadi: false, ball: null },
    },
    faoliyat: { '2026-12-02': { s: 600, n: 1 }, '2026-11-30': { s: 120, n: 1 }, '2026-10-01': { s: 999, n: 0 } },
  };
  const n = natijalar(p, 21, { bugun });
  assert.equal(n.tugagan, 2); assert.equal(n.jami, 21);
  assert.equal(n.xatolar, 3); assert.equal(n.maslahatlar, 3);
  assert.equal(n.yulduzlar, 3 + 1);
  assert.equal(n.vaqtS, 600 + 120 + 999);
  assert.deepEqual(n.faoliyat7, [0, 0, 0, 0, 2, 0, 10]);
  assert.deepEqual(oxirgiKunlar(7, bugun).at(-1), '2026-12-02');
  assert.deepEqual(n.yonalishlar.map((y) => [y.nom, y.qiymat]), [['yoritish', 1], ['motorlar', 1]]);
  assert.deepEqual(n.yutuqlar.map((y) => y.tayyor), [true, true, false]);
  assert.equal(n.imtihon, 1);
  assert.equal(yulduz(null), 0); assert.equal(yulduz(70), 2);
  // bo‘sh progress — hech narsa to‘qilmaydi
  const b = natijalar({ xonalar: {} }, 21, { bugun });
  assert.deepEqual([b.tugagan, b.vaqtS, b.xatolar, b.yulduzlar], [0, 0, 0, 0]);
  assert.ok(b.faoliyat7.every((x) => x === 0));
});

test('markaz panellari o‘lcham qoidalariga mos (2 m: matn ≥ 0.06, tugma ≥ 0.18, oraliq ≥ 0.05; kirish paneli 1.4 m)', () => {
  const d = {
    kartalar: kartalar(UY, P0, { tx }), guruhlar: guruhlar(UY, P0, { tx }), natija: natijalar(P0, 21), sozlama: { glide: 'oddiy', uiScale: 1, dwell: 1.2, rejim: 'mashq', vinyetka: true, tanaffus: true },
    ovoz: true, tavsiyaNom: 'Yoritish 2', umumiy: { tugagan: 0, jami: 21 }, nazariya: { sarlavha: 'S', maruza: 'M', savollar: [{ savol: 'Q', javoblar: ['A', 'B', 'C'], togri: 0 }, { savol: 'Q2', javoblar: ['A', 'B'], togri: 1 }] },
  };
  for (const b of BOLIMLAR) {
    for (const extra of [{}, { tab: 'motor', sahifa: 1 }, { ntab: 'test' }, { ntab: 'natijalar' }]) assert.deepEqual(panelTekshir(oldSpec(t, b, { ...d, ...extra })), [], `old:${b}:${JSON.stringify(extra)}`);
    assert.deepEqual(panelTekshir(menyuSpec(t, b)), [], `menyu:${b}`);
  }
  assert.deepEqual(panelTekshir(natijaPanelSpec(t, d.natija)), []);
  assert.deepEqual(panelTekshir(orqaSpec(t)), []);
  for (const g of [null, ...d.guruhlar]) assert.deepEqual(panelTekshir(kirishSpec(t, g), KIRISH.R), [], `kirish:${g?.id}`);
  // panellar bir-birini qoplamaydi (old ±51.6°, yon panellar tashqarida)
  const yarim = (w, R) => (w / R) * (90 / Math.PI);
  assert.ok(Math.abs(MENYU.yaw) - yarim(MENYU.w, MENYU.R) > yarim(OLD.w, OLD.R));
  assert.ok(Math.abs(NATIJA.yaw) - yarim(NATIJA.w, NATIJA.R) > yarim(OLD.w, OLD.R));
  // «soon» karta bosilmaydi; ochiq karta — bosiladi
  const s = oldSpec(t, 'lab', { ...d, tab: 'energiya' });
  const soon = s.vidjetlar.find((v) => v.id.startsWith('karta:'));
  assert.ok(!soon || soon.ochiq === false);
  const bosh = oldSpec(t, 'bosh', d);
  const k1 = bosh.vidjetlar.find((v) => v.id === 'karta:lab-1');
  assert.equal(vidjetTop(bosh, (k1.x + 0.1) / bosh.w, 1 - (k1.y + 0.1) / bosh.h), 'karta:lab-1');
});

test('house.json ui bloklari: sxema JSON dan (nom to‘qilmagan), «soon» — sxemasiz; validatsiya xatolari', async () => {
  const { uiBlok, SOON } = await import('../../scripts/house-ui.mjs');
  const { uyXatolari } = await import('../../uy/src/uy-reja.js');
  for (const r of UY.rooms.filter((x) => x.type === 'scheme')) {
    const s = JSON.parse(readFileSync(new URL(`../../uy/schemes/${r.scheme}.json`, import.meta.url)));
    assert.deepEqual(r.ui, uiBlok(s), r.id);
    assert.deepEqual(r.ui.card.title, s.nomi, `${r.id}: karta nomi — sxema nomi`);
  }
  const soon = UY.rooms.filter((x) => x.type === 'soon');
  assert.deepEqual(soon.map((x) => x.id), SOON.map((x) => x.id));
  for (const x of soon) { assert.equal(x.ui.status, 'soon'); assert.equal(x.scheme, undefined); }
  const SX = JSON.parse(readFileSync(new URL('../../uy/schemes/royxat.json', import.meta.url))).sxemalar;
  const xat = (f) => { const u = JSON.parse(JSON.stringify(UY)); f(u); return uyXatolari(u, { sxemaIdlar: SX }).join(' | '); };
  assert.equal(xat(() => {}), '');
  assert.match(xat((u) => { u.rooms[1].ui.status = 'x'; }), /ui\.status/);
  assert.match(xat((u) => { u.rooms[1].ui.category = 'oshxona'; }), /ui\.category/);
  assert.match(xat((u) => { delete u.rooms[1].ui.card.title; }), /ui\.card\.title/);
  assert.match(xat((u) => { u.rooms.at(-1).ui.status = 'open'; }), /«soon» xonasi/);
  assert.match(xat((u) => { u.rooms.at(-1).scheme = 'motor-01'; }), /«soon» turida "scheme"/);
});

test('xona «Vazifa» paneli: 3 bosqich (javob oshkor emas), Holat, imtihonda taymer va maslahatsiz; o‘lcham qoidalari', async () => {
  const { vazifaSpec } = await import('../../uy/src/rooms/qadamlar.js');
  const d = { t, w: 1.0, sarlavha: 'Lampani ulang', qadam: 1, qadamlar: ['o‘qish', 'simlar 2/5', 'tekshirish'], holat: 'tayyor', rejim: 'mashq', qolgan: null };
  for (const w of [0.95, 1.05, 1.45]) {
    assert.deepEqual(panelTekshir(vazifaSpec({ ...d, w }), 2.0), [], `mashq ${w}`);
    assert.deepEqual(panelTekshir(vazifaSpec({ ...d, w, rejim: 'imtihon', qolgan: 125 }), 2.0), [], `imtihon ${w}`);
  }
  const m = vazifaSpec(d), i = vazifaSpec({ ...d, rejim: 'imtihon', qolgan: 45, holat: 'xato' });
  assert.ok(m.vidjetlar.some((v) => v.id === 'maslahat'));
  assert.ok(!i.vidjetlar.some((v) => v.id === 'maslahat'));
  assert.equal(i.vidjetlar.find((v) => v.id === 'taymer').matn, '⏱ 0:45');
  assert.equal(i.chegara, '#FF5A5F');
  assert.match(m.vidjetlar.find((v) => v.id === 'holat').matn, /uy\.v\.tayyor/);
  assert.deepEqual(m.vidjetlar.find((v) => v.id === 'royxat').bandlar.map((b) => [b.tayyor, !!b.faol]), [[true, false], [false, true], [false, false]]);
});
