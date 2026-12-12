// Topshiriq qadamlari (sof — Node'da sinaladi): javobni oshkor qilmaydi, faqat bosqich va simlar soni.

/** Kutilgan simlar soni (har ulanishda nuqtalar − 1). Sof. */
export const kutilganSimlar = (sxema) => (sxema.togri_ulanishlar || []).reduce((a, u) => a + Math.max(1, (u.nuqtalar?.length || 2) - 1), 0);

/** Joriy qadam (0 — o‘qish, 1 — simlar, 2 — tekshirish) va HUD qatorlari. Sof. */
export function qadamHolati(simlar, jami, tugadi) {
  if (tugadi) return 3;
  if (simlar <= 0) return 0;
  return simlar >= jami ? 2 : 1;
}

const vaqtMatn = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, Math.floor(s)) % 60).padStart(2, '0')}`;

/**
 * Xona «Vazifa» paneli spetsifikatsiyasi (eskiz uslubi; sof). d: { t, w, sarlavha, qadam, qadamlar, holat, rejim, qolgan }.
 * holat: tayyor | xato | togri | vaqt. Imtihonda maslahat tugmasi yo‘q, taymer bor.
 */
export function vazifaSpec(d) {
  const { t } = d;
  const W = d.w, imt = d.rejim === 'imtihon';
  const HOLAT = { tayyor: ['uy.v.tayyor', '#35C6F4'], xato: ['uy.v.xato', '#FF5A5F'], togri: ['uy.v.togri', '#3DDC97'], vaqt: ['uy.v.vaqt', '#FF5A5F'] };
  const [hk, hr] = HOLAT[d.holat] || HOLAT.tayyor;
  const v = [
    { id: 'sarlavha', tur: 'Text', x: 0.06, y: 0.05, w: W * 0.62 - 0.06, h: 0.11, matn: imt ? t('uy.v.imtihon') : t('uy.v.vazifa'), qalin: true, olcham: 0.08, rang: imt ? '#FF7A45' : '#35C6F4' },
    { id: 'qadam', tur: 'Text', x: W * 0.62, y: 0.05, w: W * 0.38 - 0.06, h: 0.11, matn: `${Math.min(d.qadam, 3)}/3`, qalin: true, olcham: 0.08, tekislash: 'right', rang: '#FFB020' },
    { id: 'topshiriq', tur: 'Text', x: 0.06, y: 0.2, w: W - 0.12, h: 0.3, matn: d.sarlavha, olcham: 0.072, qatorlar: 3, rang: '#c9d0d7' },
    { id: 'royxat', tur: 'Checklist', x: 0.06, y: 0.54, w: W - 0.12, h: 0.42, olcham: 0.072, bandlar: d.qadamlar.map((m, i) => ({ matn: m, tayyor: i < d.qadam, faol: i === d.qadam })) },
    { id: 'holat', tur: 'Text', x: 0.06, y: 0.99, w: W - 0.12, h: 0.1, matn: `${t('uy.v.holat')}: ${t(hk)}`, olcham: 0.072, rang: hr, qalin: true },
  ];
  if (imt) v.push({ id: 'taymer', tur: 'Text', x: 0.06, y: 1.11, w: W - 0.12, h: 0.1, matn: `⏱ ${vaqtMatn(d.qolgan)}`, olcham: 0.08, rang: d.qolgan <= 60 ? '#FF5A5F' : '#f3f5f7', qalin: true });
  v.push({ id: 'tekshir', tur: 'Button', x: 0.06, y: 1.25, w: W - 0.12, h: 0.22, matn: t('uy.b.tekshir'), uslub: d.holat === 'xato' ? 'xavf' : 'asosiy', aksent: '#3DDC97', olcham: 0.08 });
  if (!imt) v.push({ id: 'maslahat', tur: 'Button', x: 0.06, y: 1.52, w: W - 0.12, h: 0.22, matn: t('uy.b.maslahat'), olcham: 0.075 });
  return { id: 'vazifa', w: W, h: imt ? 1.52 : 1.79, R: 0, ppm: 900, chegara: d.holat === 'xato' ? '#FF5A5F' : d.holat === 'togri' ? '#3DDC97' : '#35C6F4', vidjetlar: v };
}
