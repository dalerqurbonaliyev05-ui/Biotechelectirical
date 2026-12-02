// VR ekrani uchun sof mantiq (DOM/THREE'siz, Node'da sinaladi): iOS va «Bosh ekranga qo‘shish» (PWA) aniqlash,
// ko‘rinadigan maydon o‘lchami, menyu histerezisi.

/** iPhone/iPad/iPod (iPadOS o‘zini Mac deb tanishtiradi — teginish nuqtalari bilan ajratiladi). */
export function iosmi(ua = '', touch = 0) {
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1);
}

/** iOS'dagi brauzer: Safari yoki boshqa (Chrome — CriOS, Firefox — FxiOS, Edge — EdgiOS). Boshqalarida «Bosh ekranga qo‘shish» yo‘q (iOS 15). */
export function iosBrauzer(ua = '') {
  if (/CriOS/i.test(ua)) return 'chrome';
  if (/FxiOS|EdgiOS|OPiOS|YaBrowser|GSA\//i.test(ua)) return 'boshqa';
  return 'safari';
}

/** Sahifa bosh ekrandagi ikonkadan ochilganmi (brauzer paneli yo‘q). */
export function ilovaRejimi({ standalone, displayMode } = {}) {
  return standalone === true || displayMode === 'standalone' || displayMode === 'fullscreen';
}

/** Joriy brauzer holati (ilovaRejimi uchun). matchMedia yo‘q bo‘lsa — oddiy brauzer deb olinadi. */
export function joriyKorinish(w = globalThis) {
  let displayMode = 'browser';
  try {
    if (w.matchMedia?.('(display-mode: fullscreen)').matches) displayMode = 'fullscreen';
    else if (w.matchMedia?.('(display-mode: standalone)').matches) displayMode = 'standalone';
  } catch (e) { /* e’tiborsiz */ }
  return { standalone: w.navigator?.standalone, displayMode };
}

/**
 * VR ga kirishdan oldingi yo‘riqnoma kerakmi: faqat iOS brauzerida (u yerda requestFullscreen yo‘q, panel ekranni yeydi),
 * ilova rejimida emas va foydalanuvchi avval «Davom etish»ni bosmagan bo‘lsa. Qaytaradi: null yoki 'safari' | 'chrome' | 'boshqa'.
 */
export function yoriqnomaTuri({ ua = '', touch = 0, korinish = {}, korilgan = false } = {}) {
  if (korilgan || !iosmi(ua, touch) || ilovaRejimi(korinish)) return null;
  return iosBrauzer(ua);
}

/**
 * Ko‘rinadigan maydon (CSS px): visualViewport (brauzer paneli va klaviaturasiz qism), bo‘lmasa window.inner*.
 * Nominal screen.width/height ishlatilmaydi — iPhone'da panel ko‘rinib turganda ular haqiqiy maydondan katta.
 */
export function korinadiganMaydon(w = globalThis) {
  const vv = w.visualViewport;
  const kenglik = Math.round(vv?.width || w.innerWidth || 0);
  const balandlik = Math.round(vv?.height || w.innerHeight || 0);
  return { x: Math.round(vv?.offsetLeft || 0), y: Math.round(vv?.offsetTop || 0), w: kenglik, h: balandlik };
}

/** Juda past ekran (iPhone'da panel ko‘rinib turgan landshaft, ~260 px): menyu ikki ustunli to‘rga o‘tadi. */
export const MENYU_PAST_H = 260;
export const menyuTorlimi = (h) => h > 0 && h <= MENYU_PAST_H;

/** Menyu histerezisi (gradus): pastga qarash ≤ −35° — 1.5 s dan keyin ochiladi; ≥ −25° — yopiladi (nazar menyu ustida bo‘lmasa). */
export const MENYU_HISTEREZIS = { ochish: -35, ochishS: 1.5, yopish: -25 };

/**
 * Menyu holat mashinasi (bir kadr). Kiradi: { ochiq, qurollangan } holat, nazar pitch (gradus), nazar menyu panelida-mi.
 * - Yopiq va qurollangan: pitch ≤ ochish → dwell sanaladi (tashqarida, vr.js da); bu funksiya faqat «sanash mumkinmi»ni aytadi.
 * - Yopilgandan keyin qayta ochilishi uchun nazar avval yopish chegarasidan (≥ −25°) yuqoriga chiqishi kerak — miltillamaydi.
 * - Ochiq: pitch ≥ yopish va nazar panel ustida emas → yopiladi.
 */
export function menyuHolati({ ochiq, qurollangan }, pitchGrad, panelUstida = false, h = MENYU_HISTEREZIS) {
  if (ochiq) {
    const yop = pitchGrad >= h.yopish && !panelUstida;
    return { ochiq: !yop, qurollangan: false, sanash: false, yopildi: yop };
  }
  const q = qurollangan || pitchGrad >= h.yopish;
  return { ochiq: false, qurollangan: q, sanash: q && pitchGrad <= h.ochish, yopildi: false };
}
