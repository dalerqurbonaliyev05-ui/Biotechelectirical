// Markaz panellari spetsifikatsiyalari (sof — Node'da sinaladi, panelTekshir bilan o‘lcham qoidalari tekshiriladi).
// Joylashuv (talaba markazda, ko‘z 1.60 m): old egri ekran R = 2 m (~103°), chap menyu (+66°), o‘ng natijalar (−69°) — eskizdagi
// ≈ ±55° old ekran bilan ustma-ust tushmasligi uchun kengaytirildi,
// orqada chiqish (180°), podium oldida «Xonaga kirish» (−28°, 1.4 m).
import { sahifa } from './kartalar.js';
import { vaqtMatn } from './natijalar.js';

export const OLD = { w: 3.6, h: 1.4, R: 2.0, y: 1.95 };
export const MENYU = { w: 0.95, h: 1.55, R: 2.0, y: 1.7, yaw: 66 }; // old ekran ±51.6° — ustma-ust tushmasin
export const NATIJA = { w: 1.2, h: 1.55, R: 2.0, y: 1.7, yaw: -69 };
export const ORQA = { w: 1.5, h: 0.62, R: 2.0, y: 1.6, yaw: 180 };
export const KIRISH = { w: 0.62, h: 0.5, R: 1.4, y: 1.08, yaw: -28 };
export const BOLIMLAR = ['bosh', 'lab', 'xarita', 'nazariya', 'natija', 'sozlama'];
const BOLIM_BELGI = { bosh: 'uy', lab: 'shit', xarita: 'energiya', nazariya: 'kitob', natija: 'natija', sozlama: 'sozlama' };
export const KARTA_SAHIFA = 6;

const kartaVidjet = (k, t, x, y, w, h) => ({
  id: `karta:${k.id}`, tur: 'Card', x, y, w, h, sarlavha: k.sarlavha, izoh: k.izoh, belgi: k.belgi, daqiqa: k.daqiqa,
  holat: k.holat, bosiladi: true, ochiq: k.holat !== 'soon',
  holatMatn: k.holat === 'tugadi' ? `✓ ${k.ball ?? ''}` : k.holat === 'yopiq' ? t('uy.mk.yopiq') : k.holat === 'soon' ? t('uy.mk.soon') : t('uy.mk.kirish'),
});

/** Chap menyu. */
export function menyuSpec(t, bolim, scale = 1) {
  const v = [{ id: 'sarlavha', tur: 'Text', x: 0.07, y: 0.05, w: MENYU.w - 0.14, h: 0.1, matn: 'EnergyVibe', qalin: true, olcham: 0.075, rang: '#FFB020' }];
  BOLIMLAR.forEach((b, i) => v.push({ id: `bolim:${b}`, tur: 'Tab', x: 0.06, y: 0.2 + i * 0.23, w: MENYU.w - 0.12, h: 0.18, matn: t(`uy.mk.b.${b}`), belgi: BOLIM_BELGI[b], faol: b === bolim }));
  return { id: 'menyu', ...MENYU, scale, ppm: 1200, chegara: '#2e3b4a', vidjetlar: v };
}

/** Old ekran — tanlangan bo‘lim. d: { kartalar, guruhlar, natija, sozlama, tavsiyaNom, sahifa, tab, nazariya, umumiy } */
export function oldSpec(t, bolim, d, scale = 1) {
  const v = [];
  const W = OLD.w, H = OLD.h;
  if (bolim === 'bosh') {
    v.push({ id: 'hero', tur: 'Text', x: 0.1, y: 0.1, w: 1.1, h: 0.25, matn: t('uy.mk.hero'), qalin: true, olcham: 0.1, qatorlar: 2 });
    v.push({ id: 'hero2', tur: 'Text', x: 0.1, y: 0.4, w: 1.1, h: 0.3, matn: t('uy.mk.hero_i'), qatorlar: 4, rang: '#9aa6b2' });
    v.push({ id: 'boshlash', tur: 'Button', x: 0.1, y: 0.78, w: 0.75, h: 0.22, matn: d.tavsiyaNom ? t('uy.mk.boshlash') : t('uy.mk.hammasi'), uslub: 'asosiy', ochiq: !!d.tavsiyaNom });
    v.push({ id: 'tavsiya', tur: 'Text', x: 0.1, y: 1.05, w: 1.1, h: 0.2, matn: d.tavsiyaNom || '', qatorlar: 2, olcham: 0.06, rang: '#FFB020' });
    if (d.testRejim) v.push({ id: 'test', tur: 'Text', x: 0.1, y: 1.27, w: 1.1, h: 0.11, matn: t('uy.test_rejim'), olcham: 0.06, rang: '#9aa6b2' });
    v.push({ id: 'umumiy', tur: 'ProgressRing', x: 0.9, y: 0.75, w: 0.3, h: 0.3, qiymat: d.umumiy.jami ? d.umumiy.tugagan / d.umumiy.jami : 0, matn: `${d.umumiy.tugagan}/${d.umumiy.jami}` });
    v.push({ id: 'lablar', tur: 'Text', x: 1.32, y: 0.06, w: 2.1, h: 0.1, matn: t('uy.mk.lablar'), qalin: true });
    const k = d.kartalar.filter((x) => x.holat === 'open').concat(d.kartalar.filter((x) => x.holat === 'soon')).slice(0, 4);
    k.forEach((x, i) => v.push(kartaVidjet(x, t, 1.32 + (i % 2) * 1.12, 0.2 + Math.floor(i / 2) * 0.6, 1.07, 0.55)));
  } else if (bolim === 'lab') {
    const kat = ['hammasi', 'montaj', 'motor', 'rele', 'energiya'];
    kat.forEach((c, i) => v.push({ id: `tab:${c}`, tur: 'Tab', x: 0.08 + i * 0.7, y: 0.06, w: 0.65, h: 0.18, matn: t(`uy.mk.g.${c}`), faol: (d.tab || 'hammasi') === c }));
    const ro = d.kartalar.filter((x) => !d.tab || d.tab === 'hammasi' || x.kategoriya === d.tab);
    const s = sahifa(ro, d.sahifa || 0, KARTA_SAHIFA);
    s.kartalar.forEach((x, i) => v.push(kartaVidjet(x, t, 0.08 + (i % 3) * 1.16, 0.3 + Math.floor(i / 3) * 0.45, 1.1, 0.4)));
    v.push({ id: 'oldingi', tur: 'Button', x: 2.39, y: 1.21, w: 0.48, h: 0.18, matn: `◀ ${t('uy.mk.oldingi')}`, ochiq: s.sahifa > 0 });
    v.push({ id: 'keyingi', tur: 'Button', x: 3.02, y: 1.21, w: 0.48, h: 0.18, matn: `${t('uy.mk.keyingi')} ▶`, ochiq: s.sahifa < s.jami - 1 });
    v.push({ id: 'sahifa', tur: 'Text', x: 1.95, y: 1.22, w: 0.4, h: 0.14, matn: `${s.sahifa + 1}/${s.jami}`, tekislash: 'center', rang: '#9aa6b2' });
  } else if (bolim === 'xarita') {
    v.push({ id: 'x1', tur: 'Text', x: 0.1, y: 0.06, w: W - 0.2, h: 0.12, matn: t('uy.mk.xarita_s'), qalin: true, olcham: 0.08 });
    v.push({ id: 'x2', tur: 'Text', x: 0.1, y: 0.2, w: W - 0.2, h: 0.18, matn: t('uy.mk.xarita_i'), qatorlar: 2, rang: '#9aa6b2' });
    d.guruhlar.forEach((g, i) => v.push({
      id: `guruh:${g.id}`, tur: 'Card', x: 0.1 + i * 0.86, y: 0.45, w: 0.8, h: 0.8, sarlavha: t(`uy.mk.g.${g.id}`), belgi: g.belgi, aksent: g.rang, bosiladi: true,
      ochiq: !!g.kirish, holat: g.kirish ? (g.tugagan === g.jami && g.jami ? 'tugadi' : 'open') : 'soon',
      izoh: g.jami ? t('uy.mk.g_izoh', { a: g.tugagan, b: g.jami }) + (g.soon ? ` · ${t('uy.mk.soon')}: ${g.soon}` : '') : t('uy.mk.soon'),
      holatMatn: g.kirish ? t('uy.mk.kirish') : t('uy.mk.soon'),
    }));
  } else if (bolim === 'nazariya') {
    const n = d.nazariya;
    ['maruza', 'test', 'natijalar'].forEach((c, i) => v.push({ id: `ntab:${c}`, tur: 'Tab', x: 0.08 + i * 0.8, y: 0.06, w: 0.75, h: 0.18, matn: t(`uy.mk.n.${c}`), faol: (d.ntab || 'maruza') === c }));
    v.push({ id: 'n_namuna', tur: 'Text', x: 2.6, y: 0.08, w: 0.92, h: 0.14, matn: t('uy.mk.n.namuna'), rang: '#FF7A45', tekislash: 'right', olcham: 0.06 });
    if (!n) v.push({ id: 'n_yoq', tur: 'Text', x: 0.1, y: 0.4, w: W - 0.2, h: 0.2, matn: t('uy.mk.n.yoq'), rang: '#9aa6b2' });
    else if ((d.ntab || 'maruza') === 'maruza') {
      v.push({ id: 'n_sarlavha', tur: 'Text', x: 0.1, y: 0.32, w: W - 0.2, h: 0.12, matn: n.sarlavha, qalin: true, olcham: 0.08 });
      v.push({ id: 'n_matn', tur: 'Text', x: 0.1, y: 0.48, w: W - 0.2, h: 0.6, matn: n.maruza, qatorlar: 6 });
    } else if (d.ntab === 'test') {
      const s = n.savollar[d.savol || 0];
      v.push({ id: 'n_savol', tur: 'Text', x: 0.1, y: 0.32, w: W - 0.6, h: 0.2, matn: `${(d.savol || 0) + 1}/${n.savollar.length} · ${s.savol}`, qalin: true, qatorlar: 2 });
      s.javoblar.forEach((j, i) => v.push({ id: `javob:${i}`, tur: 'Button', x: 0.1 + (i % 2) * 1.72, y: 0.6 + Math.floor(i / 2) * 0.25, w: 1.65, h: 0.2, matn: j, uslub: d.tanlangan === i ? (i === s.togri ? 'asosiy' : 'xavf') : 'oddiy' }));
      v.push({ id: 'n_oldingi', tur: 'Button', x: 0.1, y: 1.15, w: 0.6, h: 0.18, matn: `◀ ${t('uy.mk.oldingi')}`, ochiq: (d.savol || 0) > 0 });
      v.push({ id: 'n_keyingi', tur: 'Button', x: W - 0.7, y: 1.15, w: 0.6, h: 0.18, matn: `${t('uy.mk.keyingi')} ▶`, ochiq: (d.savol || 0) < n.savollar.length - 1 });
    } else v.push({ id: 'n_natija', tur: 'Text', x: 0.1, y: 0.4, w: W - 0.2, h: 0.2, matn: t('uy.mk.n.natija', { a: d.togriSoni || 0, b: n.savollar.length }) });
  } else if (bolim === 'natija') {
    const n = d.natija;
    v.push({ id: 'n1', tur: 'Text', x: 0.1, y: 0.06, w: W - 0.2, h: 0.12, matn: t('uy.mk.b.natija'), qalin: true, olcham: 0.08 });
    [[`${n.tugagan}/${n.jami}`, t('uy.mk.r.tugagan')], [vaqtMatn(n.vaqtS), t('uy.mk.r.vaqt')], [n.xatolar, t('uy.mk.r.xato')], [n.maslahatlar, t('uy.mk.r.maslahat')], [`★ ${n.yulduzlar}`, t('uy.mk.r.yulduz')]]
      .forEach(([q, nom], i) => v.push({ id: `st:${i}`, tur: 'Stat', x: 0.1 + i * 0.68, y: 0.24, w: 0.62, h: 0.3, qiymat: q, nom }));
    v.push({ id: 'grafik', tur: 'Chart', kind: 'line', x: 0.1, y: 0.62, w: 2.0, h: 0.7, nuqtalar: n.faoliyat7, yorliqlar: n.kunlar });
    v.push({ id: 'donut', tur: 'Chart', kind: 'donut', x: 2.18, y: 0.62, w: 1.32, h: 0.7, bolaklar: n.yonalishlar.map((y) => ({ ...y, nom: t(`uy.mk.y.${y.nom}`) })), boshMatn: t('uy.mk.r.boshmatn') });
  } else if (bolim === 'sozlama') {
    const s = d.sozlama;
    const tog = (id, matn, yoq, x, y) => ({ id, tur: 'Toggle', x, y, w: 1.65, h: 0.19, matn, yoq });
    v.push({ id: 's1', tur: 'Text', x: 0.1, y: 0.05, w: W - 0.2, h: 0.12, matn: t('uy.sozlama'), qalin: true, olcham: 0.08 });
    v.push({ id: 's:glide', tur: 'Button', x: 0.1, y: 0.25, w: 1.65, h: 0.19, matn: `${t('uy.s.glide')}: ${t(`uy.s.${s.glide}`)}` });
    v.push({ id: 's:scale', tur: 'Button', x: 1.85, y: 0.25, w: 1.65, h: 0.19, matn: `${t('uy.s.scale')}: ${s.uiScale.toFixed(1)}×` });
    v.push({ id: 's:dwell', tur: 'Button', x: 0.1, y: 0.5, w: 1.65, h: 0.19, matn: `${t('uy.s.dwell')}: ${s.dwell.toFixed(1)} s` });
    v.push({ id: 's:rejim', tur: 'Button', x: 1.85, y: 0.5, w: 1.65, h: 0.19, matn: `${t('uy.mk.rejim')}: ${t(`uy.mk.rejim_${s.rejim}`)}`, uslub: s.rejim === 'imtihon' ? 'xavf' : 'oddiy' });
    v.push(tog('s:vinyetka', t('uy.s.vinyetka'), s.vinyetka, 0.1, 0.75));
    v.push(tog('s:tanaffus', t('uy.mk.tanaffus'), s.tanaffus, 1.85, 0.75));
    v.push(tog('s:ovoz', t('uy.mk.ovoz'), d.ovoz, 0.1, 1.0));
    v.push({ id: 's:ios', tur: 'Text', x: 1.85, y: 0.98, w: 1.65, h: 0.36, matn: t('uy.k.ios'), qatorlar: 3, olcham: 0.06, rang: '#9aa6b2' });
  }
  return { id: 'old', ...OLD, scale, ppm: 1024, chegara: '#35C6F4', vidjetlar: v };
}

/** O‘ng: «Mening natijalarim» (haqiqiy mahalliy ma’lumot). */
export function natijaPanelSpec(t, n, scale = 1) {
  const W = NATIJA.w;
  const v = [
    { id: 'sarlavha', tur: 'Text', x: 0.08, y: 0.05, w: W - 0.16, h: 0.1, matn: t('uy.mk.mening'), qalin: true, olcham: 0.075 },
    { id: 'tugagan', tur: 'Stat', x: 0.08, y: 0.2, w: 0.5, h: 0.28, qiymat: `${n.tugagan}/${n.jami}`, nom: t('uy.mk.r.tugagan') },
    { id: 'yulduz', tur: 'Stat', x: 0.62, y: 0.2, w: 0.5, h: 0.28, qiymat: `★ ${n.yulduzlar}`, nom: t('uy.mk.r.yulduz') },
    { id: 'vaqt', tur: 'Stat', x: 0.08, y: 0.52, w: 0.5, h: 0.28, qiymat: vaqtMatn(n.vaqtS), nom: t('uy.mk.r.vaqt') },
    { id: 'xato', tur: 'Stat', x: 0.62, y: 0.52, w: 0.5, h: 0.28, qiymat: n.xatolar, nom: t('uy.mk.r.xato'), rang: '#FF5A5F' },
    { id: 'grafik', tur: 'Chart', kind: 'line', x: 0.08, y: 0.85, w: W - 0.16, h: 0.38, nuqtalar: n.faoliyat7, yorliqlar: n.kunlar },
    { id: 'yutuq', tur: 'Checklist', x: 0.08, y: 1.27, w: W - 0.16, h: 0.26, olcham: 0.06, bandlar: n.yutuqlar.map((y) => ({ matn: t(`uy.mk.yutuq.${y.id}`), tayyor: y.tayyor })).slice(0, 3) },
  ];
  return { id: 'natija', ...NATIJA, scale, ppm: 1200, chegara: '#2e3b4a', vidjetlar: v };
}

/** Orqa: Markazlash va Chiqish. */
export function orqaSpec(t, scale = 1) {
  return {
    id: 'orqa', ...ORQA, scale, ppm: 1200, chegara: '#FF5A5F',
    vidjetlar: [
      { id: 'sarlavha', tur: 'Text', x: 0.08, y: 0.05, w: ORQA.w - 0.16, h: 0.1, matn: t('uy.mk.orqa'), tekislash: 'center', qalin: true },
      { id: 'markazla', tur: 'Button', x: 0.06, y: 0.26, w: 0.66, h: 0.24, matn: t('uy.m.markaz_s') },
      { id: 'chiqish', tur: 'Button', x: 0.78, y: 0.26, w: 0.66, h: 0.24, matn: t('uy.mk.chiqish'), uslub: 'xavf' },
    ],
  };
}

/** Gologramma oldidagi «Xonaga kirish» paneli: tanlangan guruh. */
export function kirishSpec(t, g, scale = 1) {
  const W = KIRISH.w;
  const v = [{ id: 'nom', tur: 'Text', x: 0.04, y: 0.03, w: W - 0.08, h: 0.1, matn: g ? t(`uy.mk.g.${g.id}`) : t('uy.mk.qarang'), qalin: true, olcham: 0.05, qatorlar: 2 }];
  if (g) {
    v.push({ id: 'holat', tur: 'Text', x: 0.04, y: 0.15, w: W - 0.08, h: 0.08, matn: g.jami ? t('uy.mk.g_izoh', { a: g.tugagan, b: g.jami }) : t('uy.mk.soon'), olcham: 0.042, rang: '#9aa6b2' });
    v.push({ id: 'kir', tur: 'Button', x: 0.04, y: 0.3, w: W - 0.08, h: 0.16, matn: g.kirish ? t('uy.mk.xonaga') : t('uy.mk.soon'), uslub: 'asosiy', ochiq: !!g.kirish, olcham: 0.05 });
  }
  return { id: 'kirish', ...KIRISH, scale, ppm: 1600, chegara: g ? g.rang : '#2e3b4a', vidjetlar: v };
}
