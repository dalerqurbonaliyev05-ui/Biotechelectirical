// Nazar bilan boshqarish (pultsiz VR) uchun sof mantiq — DOM/THREE'siz, Node'da sinaladi.

/** Nazar bilan tanlash vaqti (soniya) — standart va chegaralar. */
export const DWELL = { boshlangich: 1.2, min: 0.6, max: 2.5, qadam: 0.1 };

/** Dwell vaqtini chegaraga qirqadi va 0.1 s ga yaxlitlaydi; son bo‘lmasa — standart. */
export function dwellQirq(v) {
  const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v);
  if (!Number.isFinite(n)) return DWELL.boshlangich;
  return Math.min(DWELL.max, Math.max(DWELL.min, Math.round(n * 10) / 10));
}

/**
 * Dwell holat mashinasi. Har kadr `qadam(kalit, dt)` chaqiriladi: kalit — nishon ostidagi maqsad (satr) yoki null.
 * - Bir maqsadda `vaqt` soniya turilsa — bajar: true (bir marta).
 * - Maqsad o‘zgarsa yoki nishon chiqsa — progress darhol 0.
 * - Bajarilgandan keyin o‘sha maqsad «qulflanadi»: nishon undan chiqib qaytmaguncha qayta bajarilmaydi.
 */
export class Dwell {
  constructor(vaqt = DWELL.boshlangich) {
    this.vaqt = vaqt;
    this.kalit = null;
    this.t = 0;
    this.qulf = null;
  }

  qadam(kalit, dt) {
    if (kalit !== this.kalit) {
      this.kalit = kalit;
      this.t = 0;
      if (kalit !== this.qulf) this.qulf = null; // chiqib ketdi — qulf yechiladi
    }
    if (kalit == null || kalit === this.qulf) { this.t = 0; return { progress: 0, bajar: false }; }
    this.t += Math.max(0, dt || 0);
    if (this.t >= this.vaqt) {
      this.t = 0;
      this.qulf = kalit;
      return { progress: 1, bajar: true };
    }
    return { progress: this.t / this.vaqt, bajar: false };
  }

  /** Qo‘lda (tegish, A tugma) bajarilganda: shu maqsad qulflanadi, dwell uni qayta bosmaydi. */
  qulfla(kalit) {
    this.kalit = kalit;
    this.qulf = kalit;
    this.t = 0;
  }

  tozala() {
    this.kalit = null;
    this.qulf = null;
    this.t = 0;
  }
}

/** Ikki burchak farqi (radian), [−π, π] oralig‘ida. */
export function burchakFarqi(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/** Yoy bo‘ylab belgilar burchaklari: n ta belgi, markaz burchagi atrofida, chapdan o‘ngga (yaw kamayadi). */
export function yoyBurchaklari(n, markaz, oraliq) {
  return Array.from({ length: n }, (_, i) => markaz + ((n - 1) / 2 - i) * oraliq);
}
