// VR modal panellari spetsifikatsiyalari (sof — Node'da sinaladi). Masofa 1.5 m (MODAL_R): o‘lcham qoidalari masofaga proporsional
// (matn ≥ 0.045 m, tugma ≥ 0.135 m) — panelTekshir(spec, 1.5) bilan tekshiriladi. Kenglik 1.2 m ≈ 46° (linza ko‘rish maydoniga sig‘adi).
const W = 1.5, H = 0.9;
const sarlavha = (matn, y = 0.06) => ({ id: 'sarlavha', tur: 'Text', x: 0.08, y, w: W - 0.16, h: 0.1, matn, olcham: 0.065, qalin: true, tekislash: 'center' });
const matn = (id, m, y, h = 0.2) => ({ id, tur: 'Text', x: 0.1, y, w: W - 0.2, h, matn: m, olcham: 0.045, tekislash: 'center', rang: '#c9d0d7' });
const tugma = (id, m, x, y, w, uslub, qo = {}) => ({ id, tur: 'Button', x, y, w, h: 0.17, matn: m, olcham: 0.06, uslub, ...qo });
export const MODAL_R = 1.5;
const K = 0.8; // chizma 1.5×0.9 da, panel 1.2×0.72 m
const kichrayt = (v) => ({ ...v, x: v.x * K, y: v.y * K, w: v.w * K, h: v.h * K, ...(v.olcham ? { olcham: Math.max(0.047, v.olcham * K) } : {}) });
const asos = (vidjetlar, qo = {}) => ({ w: W * K, h: H * K, R: MODAL_R, ppm: 1100, chegara: '#35C6F4', vidjetlar: vidjetlar.map(kichrayt), ...qo });
const vaqtMatn = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Markazlash: markazdagi halqaga 1.2 s qarash — «oldinga» shu yo‘nalish. */
export const markazlashSpec = (t) => asos([
  sarlavha(t('uy.m.markaz_s')),
  matn('izoh', t('uy.m.markaz_i'), 0.2, 0.16),
  { id: 'halqa', tur: 'ProgressRing', x: W / 2 - 0.2, y: 0.37, w: 0.4, h: 0.25, qiymat: 1, matn: '◎', bosiladi: true },
  tugma('markazla', t('uy.m.markazla'), W / 2 - 0.35, 0.71, 0.7, 'asosiy'),
]);

/** Chiqish tasdig‘i: «Ha, chiqish» — 2 s dwell (tasodifiy chiqish bo‘lmasin). */
export const chiqishSpec = (t) => asos([
  sarlavha(t('uy.m.chiq_s')),
  matn('izoh', t('uy.m.chiq_i'), 0.22),
  tugma('ha', t('uy.m.chiq_ha'), 0.1, 0.62, 0.6, 'xavf', { dwellS: 2 }),
  tugma('yoq', t('uy.m.yoq'), 0.8, 0.62, 0.6, 'asosiy'),
], { chegara: '#FF5A5F' });

/** Seans natijasi (chiqishdan oldin VR ichida). */
export const natijaSpec = (t, n) => asos([
  sarlavha(t('uy.m.natija_s')),
  { id: 'vaqt', tur: 'Stat', x: 0.08, y: 0.22, w: 0.31, h: 0.3, qiymat: vaqtMatn(n.vaqtS), nom: t('uy.m.vaqt'), olcham: 0.045 },
  { id: 'sxema', tur: 'Stat', x: 0.43, y: 0.22, w: 0.31, h: 0.3, qiymat: n.sxemalar, nom: t('uy.m.sxemalar'), olcham: 0.045 },
  { id: 'xato', tur: 'Stat', x: 0.78, y: 0.22, w: 0.31, h: 0.3, qiymat: n.xatolar, nom: t('uy.m.xatolar'), olcham: 0.045, rang: '#FF5A5F' },
  { id: 'yulduz', tur: 'Stat', x: 1.13, y: 0.22, w: 0.29, h: 0.3, qiymat: `★ ${n.yulduz}`, nom: t('uy.m.yulduz'), olcham: 0.045 },
  tugma('yop', t('uy.m.yop'), W / 2 - 0.35, 0.64, 0.7, 'asosiy'),
]);

/** Pauzadan qaytish (ekran o‘chgan / ilova yashiringan edi). */
export const davomSpec = (t) => asos([
  sarlavha(t('uy.m.davom_s')),
  matn('izoh', t('uy.m.davom_i'), 0.24),
  tugma('davom', t('uy.m.davom'), W / 2 - 0.35, 0.6, 0.7, 'asosiy'),
]);

/** 15 daqiqada yumshoq eslatma (sozlamalarda o‘chiriladi). */
export const tanaffusSpec = (t) => asos([
  sarlavha(t('uy.m.tanaffus_s')),
  matn('izoh', t('uy.m.tanaffus_i'), 0.22, 0.26),
  tugma('davom', t('uy.m.davom'), 0.1, 0.62, 0.6, 'asosiy'),
  tugma('ochir', t('uy.m.tanaffus_ochir'), 0.8, 0.62, 0.6, 'oddiy'),
]);

/** Birinchi marta ustasi: 3 qadam (qarash = tanlash, markazlash, qulaylik). */
export const ustaSpec = (t, qadam, sz) => {
  const q = [
    [t('uy.u1_s'), t('uy.u1_i')],
    [t('uy.u2_s'), t('uy.u2_i')],
    [t('uy.u3_s'), t('uy.u3_i')],
  ][qadam];
  const v = [sarlavha(`${qadam + 1}/3 · ${q[0]}`), matn('izoh', q[1], 0.2, 0.22)];
  if (qadam === 2) {
    v.push(tugma('glide', `${t('uy.s.glide')}: ${t(`uy.s.${sz.glide}`)}`, 0.1, 0.43, 0.6, 'oddiy'));
    v.push(tugma('scale', `${t('uy.s.scale')}: ${sz.uiScale.toFixed(1)}×`, 0.8, 0.43, 0.6, 'oddiy'));
  }
  v.push(tugma('keyingi', qadam === 2 ? t('uy.u_tayyor') : t('uy.u_keyingi'), W / 2 - 0.35, 0.69, 0.7, 'asosiy'));
  return asos(v);
};
