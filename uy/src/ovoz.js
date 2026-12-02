// Ovozlar (eshik, xona tugadi, xato; v3: hover, tanlash, to‘g‘ri, sanoq) — WebAudio bilan yasaladi (fayl yuklanmaydi). Yoqish/o‘chirish localStorage da.
// Avtomatik ijro cheklovi: AudioContext faqat foydalanuvchi bosishidan keyin ochiladi (ochish() — pointerdown da).
const KALIT = 'uy:ovoz';
const NOTALAR = {
  eshik: [[440, 0, 0.09], [660, 0.08, 0.12]],
  tugadi: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.22]],
  xato: [[220, 0, 0.18], [180, 0.16, 0.22]],
  // v3: qarash belgilari (fayl yo‘q)
  hover: [[880, 0, 0.03]],
  tanlash: [[660, 0, 0.06], [990, 0.05, 0.08]],
  togri: [[587, 0, 0.1], [880, 0.09, 0.16]],
  sanoq: [[600, 0, 0.12]],
  sanoq2: [[900, 0, 0.18]],
};
const BALAND = { hover: 0.03, sanoq: 0.15, sanoq2: 0.18 };

export class Ovoz {
  constructor() {
    let v = null;
    try { v = localStorage.getItem(KALIT); } catch (e) { /* e’tiborsiz */ }
    this.yoqilgan = v !== '0';
    this.ctx = null;
  }
  ochish() {
    if (!this.yoqilgan) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume?.();
    } catch (e) { this.ctx = null; }
  }
  almashtir() {
    this.yoqilgan = !this.yoqilgan;
    try { localStorage.setItem(KALIT, this.yoqilgan ? '1' : '0'); } catch (e) { /* e’tiborsiz */ }
    if (this.yoqilgan) this.ochish();
    return this.yoqilgan;
  }
  ijro(tur) {
    if (!this.yoqilgan || !this.ctx || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime;
    for (const [f, d, l] of NOTALAR[tur] || []) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = tur === 'xato' ? 'square' : 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(BALAND[tur] ?? 0.12, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + l);
      o.connect(g).connect(this.ctx.destination);
      o.start(t0 + d); o.stop(t0 + d + l + 0.02);
    }
  }
}
