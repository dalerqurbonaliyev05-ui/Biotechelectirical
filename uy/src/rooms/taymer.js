// Imtihon taymeri (sof, DOM'siz): faol vaqt `performance.now()` bo‘yicha yig‘iladi (QA-053).
// Pauza sabablari (ko‘rinmas tab, sessiya pauzasi, «Davom etish» kutilmoqda) alohida; hech bo‘lmasa bittasi bo‘lsa — vaqt ketmaydi.
// Tizim soati (Date.now) o‘zgarsa ham ta’sir qilmaydi — monoton soat ishlatiladi.

export class Taymer {
  /** limitS — soniya; soat — monoton ms manbai (standart performance.now), sinovda almashtiriladi; pauzada — boshlang‘ich pauza sabablari. */
  constructor(limitS, { soat = () => performance.now(), pauzada = [] } = {}) {
    this.limit = limitS;
    this.soat = soat;
    this.sarf = 0; // yig‘ilgan faol vaqt, ms
    this.sabablar = new Set(pauzada);
    this.t = this.sabablar.size ? null : soat(); // joriy faol bo‘lakning boshi (pauzada — null)
  }

  /** Faol vaqt, soniya. */
  sarfS() { return (this.sarf + (this.t == null ? 0 : this.soat() - this.t)) / 1000; }
  /** Qolgan vaqt, soniya (manfiy bo‘lishi mumkin). */
  qolgan() { return this.limit - this.sarfS(); }
  tugadi() { return this.qolgan() <= 0; }
  pauzadami() { return this.sabablar.size > 0; }

  pauza(sabab = 'umumiy') {
    if (this.t != null) { this.sarf += this.soat() - this.t; this.t = null; }
    this.sabablar.add(sabab);
  }

  /** Shu sabab bo‘yicha pauza yechiladi; boshqa sabab qolgan bo‘lsa — vaqt hali ketmaydi. */
  davom(sabab = 'umumiy') {
    this.sabablar.delete(sabab);
    if (!this.sabablar.size && this.t == null) this.t = this.soat();
  }
}
