// «Mening natijalarim» — faqat HAQIQIY mahalliy ma’lumot (ProgressStore). Sof, Node'da sinaladi.
// Backend talab qiladiganlar (online talabalar, reyting o‘rni, platforma statistikasi, yangiliklar) — HISOBLANMAYDI.
import { kunKalit } from '../progress.js';

/** Ball → yulduz (1–3): ≥ 90 — 3, ≥ 70 — 2, aks holda 1 (tugamagan — 0). */
export const yulduz = (ball) => (ball == null ? 0 : ball >= 90 ? 3 : ball >= 70 ? 2 : 1);

export const YONALISH_RANG = { yoritish: '#FFB020', uy_shiti: '#35C6F4', motorlar: '#3DDC97', olchash: '#B98CFF', avtomatika: '#FF7A45' };

/** Oxirgi n kun kalitlari (eskidan yangiga). */
export function oxirgiKunlar(n = 7, bugun = new Date()) {
  return Array.from({ length: n }, (_, i) => { const d = new Date(bugun); d.setDate(d.getDate() - (n - 1 - i)); return kunKalit(d); });
}

/**
 * Natijalar: { tugagan, jami, vaqtS, xatolar, maslahatlar, yulduzlar, faoliyat7 (daqiqa), kunlar, yonalishlar [{nom, qiymat, rang}],
 *   yutuqlar [{id, tayyor}] , imtihon (soni) }
 */
export function natijalar(progress, jami, { bugun = new Date() } = {}) {
  const x = Object.values(progress.xonalar || {}).filter((r) => r.tugadi);
  const kunlar = oxirgiKunlar(7, bugun);
  const f = progress.faoliyat || {};
  const yon = new Map();
  for (const r of x) if (r.yonalish) yon.set(r.yonalish, (yon.get(r.yonalish) || 0) + 1);
  const tugagan = x.length;
  return {
    tugagan, jami,
    vaqtS: Object.values(f).reduce((a, d) => a + (d.s || 0), 0),
    xatolar: x.reduce((a, r) => a + (r.xato || 0), 0),
    maslahatlar: x.reduce((a, r) => a + (r.maslahat || 0), 0),
    yulduzlar: x.reduce((a, r) => a + yulduz(r.engYaxshiBall ?? r.ball), 0),
    faoliyat7: kunlar.map((k) => Math.round((f[k]?.s || 0) / 60)),
    kunlar: kunlar.map((k) => k.slice(8)),
    yonalishlar: [...yon].map(([nom, qiymat]) => ({ nom, qiymat, rang: YONALISH_RANG[nom] || '#C9D0D7' })),
    imtihon: x.filter((r) => r.imtihon).length,
    yutuqlar: [
      { id: 'birinchi', tayyor: tugagan >= 1 },
      { id: 'xatosiz', tayyor: x.some((r) => r.xato === 0) },
      { id: 'uchta', tayyor: tugagan >= 3 },
    ],
  };
}

export const vaqtMatn = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} soat ${Math.floor((s % 3600) / 60)} daq` : `${Math.floor(s / 60)} daq`);
