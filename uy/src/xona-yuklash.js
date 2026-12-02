// RoomLoader: bir vaqtda FAQAT BITTA xona. Yangisiga o‘tishda oldingisi to‘liq tozalanadi (View3D.yoqot — geometriya,
// material, tekstura, WebGL konteksti, DOM, hodisalar). O‘tish: qorayish (parda) + yuklash belgisi; VR holati uzatiladi.
// Xona yaratish «quruvchi» funksiyaga topshirilgan (main.js da View3D/VRRejim) — shu sababli sinovda soxta quruvchi bilan
// tekshiriladi (tests/uy/xona-yuklash.test.mjs).
//
//   quruvchi(id, { vrHolat }) → Promise<{ id, yoqot(), vrChiq?() → vrHolat|null }>
//   parda: { qora(bool), yuklanmoqda(matn|null) }

const kut = (ms) => new Promise((r) => setTimeout(r, ms));

export class RoomLoader {
  constructor({ quruvchi, parda = null, qorayishMs = 180 }) {
    this.quruvchi = quruvchi;
    this.parda = parda;
    this.qorayishMs = qorayishMs;
    this.joriy = null;
    this.band = false;
    this.hisob = { yaratildi: 0, tozalandi: 0 }; // sinov va debug uchun
  }

  /** Xonaga o‘tish. Band bo‘lsa (o‘tish davom etmoqda) — e’tiborsiz (false). */
  async yukla(id, matn = null) {
    if (this.band) return false;
    this.band = true;
    try {
      this.parda?.qora(true);
      if (this.joriy && this.qorayishMs) await kut(this.qorayishMs);
      const eski = this.joriy;
      this.joriy = null;
      let vrHolat = null;
      if (eski) {
        try { vrHolat = eski.vrChiq?.() || null; } catch (e) { console.warn('VR holatini uzatib bo‘lmadi', e); }
        eski.yoqot();
        this.hisob.tozalandi++;
      }
      this.parda?.yuklanmoqda(matn);
      this.joriy = await this.quruvchi(id, { vrHolat });
      this.hisob.yaratildi++;
      return true;
    } finally {
      this.parda?.yuklanmoqda(null);
      this.parda?.qora(false);
      this.band = false;
    }
  }

  yoqot() {
    if (this.joriy) { this.joriy.yoqot(); this.hisob.tozalandi++; }
    this.joriy = null;
  }
}
