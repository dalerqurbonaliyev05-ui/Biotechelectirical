// Eshiklar va zal paneli ma’lumoti (sof): house.json + progress → View3D ga beriladigan eshik ro‘yxati va panel satrlari.
import { xonaOl, eshikHolati, umumiyProgress } from './uy-reja.js';

/** Xona eshiklari: [{ to, matn, holat: 'ochiq'|'tugadi'|'yopiq', izoh }]. t, tx — i18n funksiyalari. */
export function eshiklar(uy, xonaId, progress, { t, tx }) {
  const r = xonaOl(uy, xonaId);
  return (r?.doors || []).map((d) => {
    const maqsad = xonaOl(uy, d.to);
    const nom = tx(maqsad?.title) || d.to;
    const h = eshikHolati(uy, d.to, progress);
    const p = progress.xonalar?.[d.to];
    const izoh = maqsad?.type === 'hall' ? '' : h.holat === 'yopiq'
      ? t('uy.e.kerak', { x: h.kerak.map((k) => tx(xonaOl(uy, k)?.title) || k).join(', ') })
      : h.holat === 'tugadi' ? t('uy.e.tugadi', { b: p?.engYaxshiBall ?? p?.ball ?? 0 }) : t('uy.e.ochiq');
    return { to: d.to, matn: d.label ? tx(d.label) : nom, nom, holat: maqsad?.type === 'hall' ? 'ochiq' : h.holat, izoh: d.label ? [nom, izoh].filter(Boolean).join(' · ') : izoh, kerak: h.kerak };
  });
}

/** Zal paneli: ikki satr (xonalar va umumiy ball). */
export function panelSatrlari(uy, progress, { t }) {
  const u = umumiyProgress(uy, progress);
  return [t('uy.panel1', { a: u.tugagan, b: u.jami }), t('uy.panel2', { b: u.ball })];
}
