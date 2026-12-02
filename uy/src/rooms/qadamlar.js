// Topshiriq qadamlari (sof — Node'da sinaladi): javobni oshkor qilmaydi, faqat bosqich va simlar soni.

/** Kutilgan simlar soni (har ulanishda nuqtalar − 1). Sof. */
export const kutilganSimlar = (sxema) => (sxema.togri_ulanishlar || []).reduce((a, u) => a + Math.max(1, (u.nuqtalar?.length || 2) - 1), 0);

/** Joriy qadam (0 — o‘qish, 1 — simlar, 2 — tekshirish) va HUD qatorlari. Sof. */
export function qadamHolati(simlar, jami, tugadi) {
  if (tugadi) return 3;
  if (simlar <= 0) return 0;
  return simlar >= jami ? 2 : 1;
}
