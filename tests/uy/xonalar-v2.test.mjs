// «Uy» v2: layout validatsiyasi, stansiya grafi, shitni sxemadan to‘ldirish, sozlamalar, topshiriq qadamlari (sof modullar).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LAYOUTLAR, layoutOl, layoutXatolari, qoshnilar, bogliqmi, stansiyaNuqta, engYaqinStansiya, eshikJoylari, yonalishdagiQoshni, sahnaX,
} from '../../uy/src/rooms/layout.js';
import { avtoMoslash, shit2dChegara, qatorlar, dinReykalar } from '../../uy/src/rooms/shit-joylash.js';
import { Sozlamalar, sozlamaQirq, glideSoniya, GLIDE, SOZLAMA_KALIT, LAB_DWELL_KALIT } from '../../uy/src/sozlamalar.js';
import { kutilganSimlar, qadamHolati } from '../../uy/src/rooms/qadamlar.js';

const yol = (f) => new URL(`../../uy/${f}`, import.meta.url);
const nusxa = (o) => JSON.parse(JSON.stringify(o));

test('layout: barcha presetlar to‘g‘ri; lab-standard o‘lchamlari va stansiyalari topshiriqdagidek', () => {
  for (const [id, L] of Object.entries(LAYOUTLAR)) assert.deepEqual(layoutXatolari(L), [], id);
  const L = LAYOUTLAR['lab-standard'];
  assert.deepEqual(L.olcham, { x: 6.0, z: 5.0, h: 2.8 });
  assert.deepEqual([L.shit.en, L.shit.bal, L.shit.pol, L.shit.din, L.shit.vrMasshtab], [2.4, 2.0, 0.2, 3, 1.6]);
  assert.deepEqual([L.eshik.x, L.eshik.en, L.eshik.bal], [3.0, 0.9, 2.1]);
  assert.deepEqual(L.stansiyalar.map((s) => [s.id, s.x, s.z]), [['S1', 3.0, 4.3], ['S2', 3.0, 3.3], ['S3', 3.0, 1.2], ['S4', 1.1, 1.9], ['S5', 4.9, 1.9]]);
  assert.equal(L.koz, 1.6);
  for (const k of ['grafit', 'panel', 'devor', 'oq', 'metall', 'aksent', 'hud', 'togri', 'xato']) assert.match(L.palitra[k], /^#[0-9A-F]{6}$/i);
  assert.equal(L.palitra.grafit, '#14181D'); assert.equal(L.palitra.aksent, '#FFB020'); assert.equal(L.palitra.hud, '#35C6F4');
});

test('layout: variantlar farq qiladi (shit joyi / yon devorlar / aksent rangi)', () => {
  const [a, b, c] = ['lab-standard', 'lab-sharq', 'lab-ixcham'].map((k) => LAYOUTLAR[k]);
  assert.notEqual(a.shit.x, b.shit.x);
  assert.notDeepEqual(a.devorlar, b.devorlar);
  assert.notEqual(a.palitra.aksent, b.palitra.aksent);
  assert.notEqual(a.palitra.aksent, c.palitra.aksent);
  assert.notDeepEqual(a.olcham, c.olcham);
});

test('layout validatsiyasi: xatolar topiladi', () => {
  const L = nusxa(LAYOUTLAR['lab-standard']);
  const x = (f) => { const k = nusxa(L); f(k); return layoutXatolari(k).join(' | '); };
  assert.match(x((k) => { k.olcham.x = 1; }), /olcham\.x/);
  assert.match(x((k) => { k.shit.en = 9; }), /shit\.en/);
  assert.match(x((k) => { k.eshik.devor = 'shimol'; }), /janub/);
  assert.match(x((k) => { k.stansiyalar[2].x = 99; }), /xona ichida emas/);
  assert.match(x((k) => { k.stansiyalar.push({ ...k.stansiyalar[0] }); }), /takroriy/);
  assert.match(x((k) => { k.qoshni = [['S1', 'S2']]; }), /bog‘liq emas/);
  assert.match(x((k) => { k.qoshni.push(['S1', 'S9']); }), /noto‘g‘ri juftlik/);
  assert.match(x((k) => { k.boshlangich = 'S9'; }), /boshlangich/);
  assert.match(x((k) => { k.devorlar.garb = 'akvarium'; }), /noma’lum modul/);
  assert.match(x((k) => { k.palitra.aksent = 'sariq'; }), /palitra\.aksent/);
  assert.deepEqual(layoutXatolari(null), ['layout obyekt bo‘lishi kerak']);
});

test('layoutOl: preset id, inline obyekt (asos + qisman maydonlar), noma’lum id', () => {
  assert.equal(layoutOl('lab-sharq').id, 'lab-sharq');
  assert.equal(layoutOl().id, 'lab-standard');
  assert.equal(layoutOl('yoq'), null);
  const L = layoutOl({ asos: 'lab-ixcham', palitra: { aksent: '#123456' }, shit: { din: 2 } });
  assert.equal(L.olcham.x, 5.0);
  assert.equal(L.palitra.aksent, '#123456');
  assert.equal(L.palitra.hud, LAYOUTLAR['lab-ixcham'].palitra.hud);
  assert.equal(L.shit.din, 2);
  assert.equal(L.shit.en, 2.0);
  assert.deepEqual(layoutXatolari(L), []);
});

test('stansiya grafi: S1↔S2↔S3, S2↔S4, S2↔S5; bog‘liq; nuqtalar sahna koordinatasida, ko‘z 1.60 m', () => {
  const L = LAYOUTLAR['lab-standard'];
  assert.deepEqual(qoshnilar(L, 'S2').sort(), ['S1', 'S3', 'S4', 'S5']);
  assert.deepEqual(qoshnilar(L, 'S1'), ['S2']);
  assert.deepEqual(qoshnilar(L, 'S4'), ['S2']);
  assert.equal(bogliqmi(L), true);
  assert.deepEqual(stansiyaNuqta(L, 'S3'), { x: 0, y: 1.6, z: 1.2 });
  assert.deepEqual(stansiyaNuqta(L, 'S4'), { x: sahnaX(L, 1.1), y: 1.6, z: 1.9 });
  assert.equal(stansiyaNuqta(L, 'S9'), null);
  assert.equal(engYaqinStansiya(L, 0.05, 4.2), 'S1');
  assert.equal(engYaqinStansiya(L, 1.8, 2.0), 'S5');
});

test('yo‘nalishdagi qo‘shni: qarash tomoniga (< 40°), aks holda null', () => {
  const L = LAYOUTLAR['lab-standard'];
  const p = stansiyaNuqta(L, 'S2');
  assert.equal(yonalishdagiQoshni(L, 'S2', p.x, p.z, 0), 'S3'); // shimolga (−z) qaraydi
  assert.equal(yonalishdagiQoshni(L, 'S2', p.x, p.z, Math.PI), 'S1'); // janubga
  assert.equal(yonalishdagiQoshni(L, 'S2', p.x, p.z, -Math.PI / 2 + 0.6), 'S5'); // sharq-shimol
  assert.equal(yonalishdagiQoshni(L, 'S1', 0, 4.3, Math.PI), null); // orqada qo‘shni yo‘q
});

test('eshik joylari: janub devori, markazda zalga; devorga sig‘adiganlari', () => {
  const e = eshikJoylari(LAYOUTLAR['lab-standard']);
  assert.deepEqual(e.map((j) => j.x), [0, -1.5, 1.5]);
  for (const j of e) { assert.equal(j.z, 5 - 0.012); assert.equal(j.ry, Math.PI); }
  const tor = { ...LAYOUTLAR['lab-standard'], olcham: { x: 3.4, z: 5, h: 2.8 }, eshik: { ...LAYOUTLAR['lab-standard'].eshik, x: 1.7 } };
  assert.deepEqual(eshikJoylari(tor).map((j) => j.x), [0]);
});

/** Soxta lab va avto (avtoJoylash natijasi shakli) */
function soxta() {
  const els = [
    { id: 'QF1', tur: 'avtomat', pozitsiya2d: [100, 100] }, { id: 'QF2', tur: 'avtomat', pozitsiya2d: [300, 100] },
    { id: 'KM1', tur: 'kontaktor', pozitsiya2d: [100, 400] },
    { id: 'SA1', tur: 'kalit_1', pozitsiya2d: [600, 100] }, { id: 'XS1', tur: 'rozetka', pozitsiya2d: [700, 100] },
    { id: 'HL1', tur: 'lampochka', pozitsiya2d: [500, 0] }, { id: 'M1', tur: 'motor_3f', pozitsiya2d: [800, 500] },
    { id: 'M2', tur: 'motor_3f', pozitsiya2d: [900, 500] }, { id: 'M3', tur: 'motor_3f', pozitsiya2d: [950, 500] },
  ];
  const tur = { QF1: 'shit', QF2: 'shit', KM1: 'shit', SA1: 'devor', XS1: 'devor', HL1: 'shift', M1: 'pol', M2: 'pol', M3: 'pol' };
  const joy = new Map(els.map((e) => [e.id, { tur: tur[e.id], pos: [0, tur[e.id] === 'devor' ? (e.id === 'XS1' ? 0.4 : 1.0) : 0, 0.3], K: 0.0006 }]));
  return { lab: { els }, avto: { K: 0.0006, x0: 0, y0: 0, map2d: () => [0, 0], joy, shit: {}, s3: { xona: {}, kamera: {}, bezaklar: [{ tur: 'shit_korpus' }] } } };
}

test('shitni sxemadan to‘ldirish: shit ichida, ×1.6; qolgan qurilmalar shit yonidagi stendda; sxema mantiqi (id, tur) o‘zgarmaydi', () => {
  const L = LAYOUTLAR['lab-standard'];
  const { lab, avto } = soxta();
  const els0 = nusxa(lab.els);
  const a = avtoMoslash(L, avto, lab);
  assert.deepEqual(lab.els, els0, 'lab elementlari o‘zgarmadi');
  assert.equal(a.K, 0.0006 * 1.6); // kichik sxema — to‘liq 1.6×
  assert.equal(a.uyMasshtab, 1.6);
  const shX = sahnaX(L, L.shit.x), y0 = L.shit.pol, y1 = y0 + L.shit.bal;
  for (const id of ['QF1', 'QF2', 'KM1']) {
    const [x, y] = a.joy.get(id).pos;
    assert.ok(Math.abs(x - shX) < L.shit.en / 2 && y > y0 && y < y1, `${id} shit ichida (${x}, ${y})`);
    assert.equal(a.joy.get(id).K, a.K);
  }
  // Stend (egasi talabi: «hamma qurilmalar bitta doskada»): shitdan tashqaridagi hamma qurilma shit yonidagi stendda —
  // shift/pol/devor emas; sim devor bo‘ylab (tur 'devor'), model asl joy turi bo‘yicha (model)
  const st = a.uyStend;
  assert.ok(st && st.x0 > shX + L.shit.en / 2 && st.x1 <= L.olcham.x / 2 && st.y0 === y0 && st.y1 === y1, 'stend shitning o‘ng yonida, o‘sha balandlikda');
  const asl = { SA1: 'devor', XS1: 'devor', HL1: 'shift', M1: 'pol', M2: 'pol', M3: 'pol' };
  for (const [id, model] of Object.entries(asl)) {
    const j = a.joy.get(id);
    assert.equal(j.tur, 'devor', id);
    assert.equal(j.model, model, id);
    assert.ok(j.pos[0] > st.x0 && j.pos[0] < st.x1 && j.pos[1] > st.y0 && j.pos[1] < st.y1 && j.pos[2] < 0.3, `${id} stendda (${j.pos})`);
    assert.ok(j.fokus?.nishon?.length === 3 && j.fokus?.pos?.length === 3, `${id}: menyudan tanlanganda kamera ko‘rinishi`);
  }
  // tepadan pastga: yoritish, kalit/rozetka, motorlar (polkada)
  assert.ok(a.joy.get('HL1').pos[1] > a.joy.get('SA1').pos[1] && a.joy.get('SA1').pos[1] > a.joy.get('M1').pos[1]);
  for (const id of ['M1', 'M2', 'M3']) assert.ok(st.polkalar.includes(a.joy.get(id).pos[1]), `${id} polkada`);
  assert.equal(a.joy.get('HL1').aylanY, Math.PI, 'lampa klemmalari oldga qaraydi');
  assert.equal(st.kronshteynlar.length, 1);
  // bir qatordagi qurilmalar bir-birining ustiga tushmaydi
  const m = ['M1', 'M2', 'M3'].map((id) => a.joy.get(id).pos);
  for (const p of m) for (const q of m) if (p !== q && p[1] === q[1]) assert.ok(Math.abs(p[0] - q[0]) >= 0.48, 'bir qatordagi motorlar orasi');
  assert.deepEqual(a.shit.olcham, [L.shit.en, L.shit.bal, 0.16]);
  assert.deepEqual(a.s3.bezaklar, [], 'korpus — RoomBuilder da');
  assert.ok(a.uyDin.length >= 3);
  // map2d — shit elementi joyi bilan mos
  const qf = lab.els[0];
  assert.deepEqual(a.map2d(...qf.pozitsiya2d), a.joy.get('QF1').pos.slice(0, 2));
});

test('stend: qurilma faqat shitda bo‘lsa — stend yo‘q; har uch layoutda stend xona ichida va shit bilan kesishmaydi', () => {
  const { lab, avto } = soxta();
  const faqatShit = { els: lab.els.slice(0, 3) };
  assert.equal(avtoMoslash(LAYOUTLAR['lab-standard'], avto, faqatShit).uyStend, null);
  for (const [nom, L] of Object.entries(LAYOUTLAR)) {
    const a = avtoMoslash(L, avto, lab);
    const shX = sahnaX(L, L.shit.x);
    assert.ok(a.uyStend.x0 - 0.05 > shX + L.shit.en / 2 + 0.05 && a.uyStend.x1 + 0.05 < L.olcham.x / 2, nom);
    for (const e of lab.els.slice(3)) { const p = a.joy.get(e.id).pos; assert.ok(p[0] > a.uyStend.x0 && p[0] < a.uyStend.x1, `${nom} ${e.id}`); }
  }
});

test('katta sxema shitga sig‘guncha kichraytiriladi (×1.6 dan kam)', () => {
  const L = LAYOUTLAR['lab-ixcham'];
  const { lab, avto } = soxta();
  for (let i = 0; i < 12; i++) lab.els.push({ id: `K${i}`, tur: 'kontaktor', pozitsiya2d: [100 + i * 260, 100 + (i % 3) * 300] });
  for (const e of lab.els.slice(9)) avto.joy.set(e.id, { tur: 'shit', pos: [0, 0, 0], K: 0.0006 });
  const a = avtoMoslash(L, avto, lab);
  const ch = shit2dChegara(lab.els.filter((e) => a.joy.get(e.id).tur === 'shit'));
  assert.ok(a.K < 0.0006 * 1.6);
  assert.ok(ch.bw * a.K <= L.shit.en - 0.2 + 1e-9 && ch.bh * a.K <= L.shit.bal - 0.22 + 1e-9);
});

test('DIN qatorlari: guruhlash va bo‘sh joyga qo‘shimcha reykalar', () => {
  assert.deepEqual(qatorlar([1.5, 1.52, 1.1, 1.08, 0.6]), [1.51, 1.09, 0.6]);
  const r = dinReykalar([1.5], { y0: 0.2, bal: 2.0, n: 3 });
  assert.equal(r.length, 3);
  assert.ok(r.every((y) => y > 0.2 && y < 2.2));
  assert.deepEqual(r, [...r].sort((a, b) => b - a));
});

test('sozlamalar: standart, qirqish, saqlash (uy:sozlama:v1), dwell lab kaliti bilan sinxron, reduced-motion', () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  const s = new Sozlamalar(st);
  assert.deepEqual(s.get(), { glide: 'oddiy', vinyetka: true, nishon: 'orta', dwell: 1.2, joyidaYurish: false, boshEgish: false, uiScale: 1, tanaffus: true, rejim: 'mashq', ustaKorildi: false });
  assert.equal(sozlamaQirq({ uiScale: 3 }).uiScale, 1.4);
  assert.equal(sozlamaQirq({ rejim: 'x' }).rejim, 'mashq');
  assert.deepEqual(GLIDE, { sekin: 1.2, oddiy: 0.8, tez: 0.5 });
  s.set('glide', 'sekin'); s.set('dwell', 5); s.set('nishon', 'gigant');
  assert.equal(s.get().glide, 'sekin');
  assert.equal(s.get().dwell, 2.0);
  assert.equal(s.get().nishon, 'orta');
  assert.equal(m.get(LAB_DWELL_KALIT), '2');
  assert.equal(new Sozlamalar(st).get().glide, 'sekin', 'qayta o‘qiladi');
  m.set(SOZLAMA_KALIT, '{buzuq');
  assert.equal(new Sozlamalar(st).get().glide, 'oddiy', 'buzuq qiymat — standart');
  assert.equal(sozlamaQirq({ dwell: 0.1 }).dwell, 0.8);
  assert.equal(glideSoniya({ glide: 'tez' }), 0.5);
  assert.equal(glideSoniya({ glide: 'tez' }, true), 0.01);
  let chaqirildi = 0;
  s.kuzat(() => chaqirildi++);
  s.set('vinyetka', false);
  assert.equal(chaqirildi, 1);
});

test('topshiriq qadamlari: javob oshkor qilinmaydi — o‘qish → simlar k/N → tekshirish', () => {
  const s = JSON.parse(readFileSync(yol('schemes/yoritish-02.json')));
  const N = kutilganSimlar(s);
  assert.ok(N >= s.togri_ulanishlar.length);
  assert.equal(qadamHolati(0, N, false), 0);
  assert.equal(qadamHolati(1, N, false), 1);
  assert.equal(qadamHolati(N, N, false), 2);
  assert.equal(qadamHolati(N, N, true), 3);
});

test('faqat uy/src GSAP ni import qiladi; laboratoriya va lab-v1 nusxasi — yo‘q', () => {
  const grep = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  assert.match(grep('uy/src/animatsiya.js'), /import\('gsap'\)/);
  for (const f of ['uy/vendor/lab-v1/engine/view3d.js', 'uy/vendor/lab-v1/engine/vr.js', 'laboratoriya/engine/view3d.js']) assert.doesNotMatch(grep(f), /(import|require)[^;\n]*gsap/i, f);
});
