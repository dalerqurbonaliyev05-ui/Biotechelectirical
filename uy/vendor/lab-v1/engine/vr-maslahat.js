// VR «C» maslahati — sxemadan mustaqil, uch pog‘onali (docs/vr-pult-spec.md, «Maslahat»):
//   1-bosish — yo‘nalish (keyingi sim qaysi qurilmadan qaysi qurilmaga),
//   2-bosish — aniq terminallar (klemmalar 3D da belgilanadi),
//   3-bosish — to‘g‘ri javob (tasdiq bilan; Lab.javobniKorsat — ball kamayadi).
// 1- va 2-pog‘ona ham maslahat hisoblanadi (ball.maslahat +1 — JARIMA.maslahat). Keyingi sim ulangach pog‘ona qaytadan 1 dan.
// Sof funksiyalar (DOM/three yo‘q): «keyingi sim» engine ma’lumotidan — togri_ulanishlar guruhlari va foydalanuvchi simlari
// tarmog‘i (faqat passiv qurilmalarning doimiy ichki ulanishlari — masalan Wago bloki; quti bloki qaysi bo‘lishi muhim emas.
// Kontakt/kalit ichidan o‘tish hisobga olinmaydi: aks holda sim ulanmagan guruh «tayyor» ko‘rinib qolishi mumkin).
import { tarmoq } from './simulator.js';

const tarmoqUf = (els, simlar) => tarmoq(els.filter((e) => e.def.passiv), simlar, {}, 'doimiy', { kichikR: false }).uf;

/**
 * Hali ulanmagan birinchi to‘g‘ri ulanish: { guruh, a, b, orqali } yoki null (hammasi ulangan).
 * a, b — guruhdagi har xil tarmoqqa tushgan ikki klemma (qurilma klemmalari, quti emas).
 */
export function keyingiSim(sxema, els, simlar) {
  const uf = tarmoqUf(els, simlar);
  const guruhlar = sxema.togri_ulanishlar || [];
  for (let gi = 0; gi < guruhlar.length; gi++) {
    const g = guruhlar[gi], n = g.nuqtalar || [];
    for (let j = 1; j < n.length; j++) {
      // Guruh ichida: birinchi nuqta bilan bir tarmoqda bo‘lmagan nuqta — unga eng yaqin (ro‘yxatda) ulanganidan sim
      if (uf.find(n[j]) !== uf.find(n[0])) {
        let a = n[j - 1];
        for (let i = 0; i < j; i++) if (uf.find(n[i]) === uf.find(n[0])) a = n[i];
        return { guruh: gi, a, b: n[j], orqali: g.orqali || null };
      }
    }
  }
  return null;
}

/** Ulangan guruhlar soni / jami (VR panelidagi «qadamlar» uchun). */
export function guruhlarHolati(sxema, els, simlar) {
  const uf = tarmoqUf(els, simlar);
  const guruhlar = sxema.togri_ulanishlar || [];
  const tayyor = guruhlar.filter((g) => (g.nuqtalar || []).every((k) => uf.find(k) === uf.find(g.nuqtalar[0]))).length;
  return { tayyor, jami: guruhlar.length };
}

/**
 * C pog‘onasi holati: bir xil «keyingi sim» uchun ketma-ket bosishlar 1 → 2 → 3; sim o‘zgarsa — 1 dan.
 * qaytaradi { daraja: 1|2|3, sim } (sim null — hammasi ulangan).
 */
export class MaslahatC {
  constructor() { this.kalit = null; this.daraja = 0; }
  bos(sxema, els, simlar) {
    const sim = keyingiSim(sxema, els, simlar);
    const kalit = sim ? `${sim.a}|${sim.b}` : null;
    if (kalit !== this.kalit) { this.kalit = kalit; this.daraja = 0; }
    this.daraja = Math.min(3, this.daraja + 1);
    return { daraja: this.daraja, sim };
  }
  tozala() { this.kalit = null; this.daraja = 0; }
}
