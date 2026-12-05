// RoomLoader: bir vaqtda FAQAT BITTA xona. Yangisiga o‘tishda oldingisi to‘liq tozalanadi (View3D.yoqot — geometriya,
// material, tekstura, WebGL konteksti, DOM, hodisalar). O‘tish: qorayish (parda) + yuklash belgisi; VR holati uzatiladi.
// Xona yaratish «quruvchi» funksiyaga topshirilgan (main.js da View3D/VRRejim) — shu sababli sinovda soxta quruvchi bilan
// tekshiriladi (tests/uy/xona-yuklash.test.mjs).
//
//   quruvchi(id, { vrHolat }) → Promise<{ id, yoqot(), vrChiq?() → vrHolat|null }>
//   parda: { qora(bool), yuklanmoqda(matn|null) }

const kut = (ms) => new Promise((r) => setTimeout(r, ms));

export class RoomLoader {
  // tayyorla(id) — ixtiyoriy: eski xona yo‘qotilishidan OLDIN yangi xona ma’lumotini yuklaydi (sxema JSON); xato bo‘lsa eski xona qoladi (QA-030)
  constructor({ quruvchi, tayyorla = null, parda = null, qorayishMs = 180 }) {
    this.quruvchi = quruvchi;
    this.tayyorla = tayyorla;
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
      if (this.tayyorla) await this.tayyorla(id); // QA-030: tarmoq/ma’lumot xatosi — eski xona hali joyida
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
      try {
        this.joriy = await this.quruvchi(id, { vrHolat });
      } catch (e) {
        // QA-030: yangi xona qurilmadi — oldingi xona qayta quriladi (bo‘sh ekranda qolmasin), xato yuqoriga uzatiladi
        if (eski?.id && eski.id !== id) {
          try { this.joriy = await this.quruvchi(eski.id, { vrHolat }); this.hisob.yaratildi++; } catch (e2) { console.warn('Oldingi xonani tiklab bo‘lmadi', e2); }
        }
        throw e;
      }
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
