// Markaz kartalari va «VR uy» gologramma guruhlari — house.json `ui` blokidan (sof, Node'da sinaladi).
// Karta sarlavhasi — sxema nomi (house.json ui.card.title — sxema JSON dagi nomdan; to‘qilmaydi). `soon` — sxemasiz karta.
import { eshikHolati, keyingiXona } from '../uy-reja.js';

/** Gologrammadagi 4 xona (guruh). Tartib — eskizdagidek. */
export const GURUHLAR = [
  { id: 'montaj', belgi: 'shit', rang: '#FFB020' },
  { id: 'motor', belgi: 'motor', rang: '#35C6F4' },
  { id: 'rele', belgi: 'rele', rang: '#3DDC97' },
  { id: 'energiya', belgi: 'energiya', rang: '#B98CFF' },
];
/** Sxema yo‘nalishi → guruh (ui.category berilmasa). */
export const YONALISH_GURUH = { yoritish: 'montaj', uy_shiti: 'montaj', motorlar: 'motor', olchash: 'motor', avtomatika: 'rele' };

const matn = (tx, v, zap = '') => (v == null ? zap : typeof v === 'string' ? v : tx(v));

/** Barcha kartalar (house.json tartibida): sxema xonalari va «soon» kartalar. */
export function kartalar(uy, progress, { tx = (x) => x?.uz ?? x } = {}) {
  const r = [];
  for (const x of uy.rooms || []) {
    if (x.type !== 'scheme' && x.type !== 'soon') continue;
    const ui = x.ui || {};
    const c = ui.card || {};
    const soon = x.type === 'soon' || ui.status === 'soon';
    let holat = 'soon', kerak = [];
    if (!soon) {
      const h = eshikHolati(uy, x.id, progress);
      holat = h.holat === 'tugadi' ? 'tugadi' : h.holat === 'yopiq' ? 'yopiq' : 'open';
      kerak = h.kerak || [];
    }
    r.push({
      id: x.id, xona: soon ? null : x.id, sarlavha: matn(tx, c.title, matn(tx, x.title, x.id)), izoh: matn(tx, c.subtitle), belgi: c.icon || 'chaqmoq',
      daqiqa: c.minutes ?? null, kategoriya: ui.category || null, holat, kerak,
      ball: progress.xonalar?.[x.id]?.engYaxshiBall ?? progress.xonalar?.[x.id]?.ball ?? null,
    });
  }
  return r;
}

/** Tavsiya etilgan keyingi xona: birinchi ochiq va tugallanmagan; hammasi tugagan bo‘lsa — null. */
export function tavsiya(uy, progress) {
  const k = kartalar(uy, progress);
  return k.find((x) => x.holat === 'open')?.xona ?? null;
}

/** 4 guruh: kartalar soni, tugagan, kirish xonasi (birinchi ochiq-tugallanmagan, aks holda birinchi ochiq/tugagan). */
export function guruhlar(uy, progress, o = {}) {
  const k = kartalar(uy, progress, o);
  return GURUHLAR.map((g) => {
    const ich = k.filter((x) => x.kategoriya === g.id);
    const sx = ich.filter((x) => x.xona);
    const kirish = sx.find((x) => x.holat === 'open') || sx.find((x) => x.holat === 'tugadi') || null;
    return { ...g, kartalar: ich, jami: sx.length, tugagan: sx.filter((x) => x.holat === 'tugadi').length, soon: ich.filter((x) => x.holat === 'soon').length, kirish: kirish?.xona ?? null, yopiq: !kirish && sx.length > 0 };
  });
}

/** Sahifalash: n ta karta bir sahifada. */
export function sahifa(ro, i, n) {
  const jami = Math.max(1, Math.ceil(ro.length / n));
  const s = Math.min(Math.max(0, i), jami - 1);
  return { kartalar: ro.slice(s * n, s * n + n), sahifa: s, jami };
}

export { keyingiXona };
