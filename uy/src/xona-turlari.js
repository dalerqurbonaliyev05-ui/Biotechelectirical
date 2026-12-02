// Xona turlari reestri — yangi tur (masalan «nosozlik topish») FAQAT shu yerga bitta yozuv bilan qo‘shiladi.
// Har tur:
//   tekshir(xona, ctx)  → xatolar[] (house.json validatsiyasi; ctx.sxemaIdlar — mavjud sxemalar)
//   sxema(xona, ctx)    → Lab/View3D uchun sxema obyekti (ctx.sxemalar — yuklangan JSON'lar; sof, DOM'siz)
//   tugash              → xona qachon «tugadi»: 'tekshiruv' (Lab.tekshir to‘g‘ri) yoki null (tugamaydi)
// Sof modul: Node'da sinaladi (tests/uy/uy-reja.test.mjs).

/** Zal: sxemasiz bo‘sh xona (soxta sxema) — eshiklar va progress paneli View3D ga alohida beriladi. */
export const ZAL_XONA = { kenglik: 14, balandlik: 3.2, chuqurlik: 10 };

export const XONA_TURLARI = {
  hall: {
    tekshir(xona) {
      return xona.scheme != null ? [`${xona.id}: «hall» turida "scheme" bo‘lmaydi`] : [];
    },
    sxema(xona) {
      const nomi = typeof xona.title === 'string' ? { uz: xona.title, ru: xona.title, en: xona.title } : (xona.title || { uz: 'Zal', ru: 'Зал', en: 'Hall' });
      return {
        id: `uy-${xona.id}`, versiya: 1, yonalish: 'yoritish', daraja: 1, vaqt_min: 0, rejimlar: ['3d', 'vr'],
        nomi, qisqacha: nomi, topshiriq: { uz: 'Eshikni tanlang', ru: 'Выберите дверь', en: 'Choose a door' },
        elementlar: [], togri_ulanishlar: [], maslahatlar: { uz: [], ru: [], en: [] },
        sahna3d: {
          xona: ZAL_XONA, masshtab: 1,
          kamera: { pozitsiya: [0, 1.7, 9.3], nishon: [0, 1.45, 5.4] }, // butun orqa devor (1–10-eshiklar) ko‘rinsin; OrbitControls maxDistance 4.2
          bezaklar: [],
        },
        ...(xona.vr ? { vr: xona.vr } : {}),
      };
    },
    tugash: null,
  },
  scheme: {
    tekshir(xona, ctx) {
      if (typeof xona.scheme !== 'string' || !xona.scheme) return [`${xona.id}: «scheme» turida "scheme" (sxema id) shart`];
      if (ctx.sxemaIdlar && !ctx.sxemaIdlar.includes(xona.scheme)) return [`${xona.id}: mavjud bo‘lmagan sxema «${xona.scheme}»`];
      return [];
    },
    sxema(xona, ctx) {
      const s = ctx.sxemalar.get(xona.scheme);
      if (!s) throw new Error(`sxema yuklanmagan: ${xona.scheme}`);
      // house.json dagi "vr" — sxemaning o‘z "vr" blokini qo‘lda tuzatadi (ustidan yoziladi)
      return xona.vr ? { ...s, vr: { ...(s.vr || {}), ...xona.vr } } : s;
    },
    tugash: 'tekshiruv',
  },
};

export const turBormi = (t) => Object.prototype.hasOwnProperty.call(XONA_TURLARI, t);
