// VR rejimida ekranni uyg‘oq tutish (telefon ko‘zoynak ichida — ekranga tegib bo‘lmaydi, avto-blokirovka ishga tushmasin).
//
//   native — navigator.wakeLock.request('screen') (iOS 16.4+, Android Chrome). Sahifa yashirilsa brauzer qulfni bo‘shatadi —
//            qaytib ko‘ringanda (visibilitychange) qayta so‘raladi.
//   video  — wakeLock yo‘q (iOS < 16.4, masalan iPhone 7 / iOS 15.8) yoki rad etildi: ko‘rinmas, ovozsiz, inline, takrorlanuvchi
//            juda kichik video (NoSleep.js usuli; media — vendor/nosleep/media.js, MIT). play() foydalanuvchi bosishi ichida,
//            sinxron chaqiriladi (iOS faqat shunda ruxsat beradi).
//   yoq    — ikkalasi ham ishlamadi. VR baribir ochiladi.
// Hamma narsa feature-detect va try/catch ichida — bu modul hech qachon xato tashlamaydi.
import { webm, mp4 } from '../vendor/nosleep/media.js';

export class EkranUygoq {
  constructor({ nav = globalThis.navigator, doc = globalThis.document, jurnal = null } = {}) {
    this.nav = nav;
    this.doc = doc;
    this.jurnal = jurnal; // (matn) => void — ?debug=1 paneli
    this.faol = false;
    this.holat = 'yoq'; // 'native' | 'video' | 'yoq'
    this.qulf = null;   // WakeLockSentinel
    this.video = null;
    this._kor = () => this.korindi();
  }

  /** Brauzer imkoniyati (hali yoqilmagan): native | video | yoq. */
  static imkoniyat(nav = globalThis.navigator, doc = globalThis.document) {
    try {
      if (nav?.wakeLock && typeof nav.wakeLock.request === 'function') return 'native';
      if (doc && typeof doc.createElement === 'function') return 'video';
    } catch (e) { /* e’tiborsiz */ }
    return 'yoq';
  }

  yoz(matn) { try { this.jurnal?.(matn); } catch (e) { /* e’tiborsiz */ } }

  /**
   * Yoqish. Foydalanuvchi bosishi ichida, birinchi `await` dan OLDIN chaqirilsin: video zaxirasi play() ni sinxron boshlaydi.
   * Qaytaradi: Promise<holat> (hech qachon reject bo‘lmaydi).
   */
  yoq() {
    if (this.faol) return Promise.resolve(this.holat);
    this.faol = true;
    try { this.doc?.addEventListener?.('visibilitychange', this._kor); } catch (e) { /* e’tiborsiz */ }
    let natija;
    if (EkranUygoq.imkoniyat(this.nav, this.doc) === 'native') {
      natija = this.nativeSora().then((ok) => (ok ? 'native' : this.videoYoq()));
    } else {
      natija = this.videoYoq(); // sinxron play() — shu chaqiruv ichida
    }
    return natija.then((h) => {
      if (!this.faol) return this.holat; // shu orada o‘chirildi
      this.holat = h;
      this.yoz(`wakeLock: ${h === 'yoq' ? 'yo‘q' : h}`);
      return h;
    });
  }

  nativeSora() {
    try {
      return Promise.resolve(this.nav.wakeLock.request('screen')).then((s) => {
        if (!this.faol) { try { s?.release?.(); } catch (e) { /* e’tiborsiz */ } return true; }
        this.qulf = s;
        try { s?.addEventListener?.('release', () => { if (this.qulf === s) this.qulf = null; }); } catch (e) { /* e’tiborsiz */ }
        return true;
      }).catch((e) => { this.yoz(`wakeLock rad etildi: ${e && (e.name || e.message)}`); return false; });
    } catch (e) {
      this.yoz(`wakeLock xato: ${e && e.message}`);
      return Promise.resolve(false);
    }
  }

  /** Ko‘rinmas video (1×1 px, opacity ~0, muted, playsinline, loop). play() — sinxron. */
  videoYoq() {
    try {
      if (!this.video) {
        const v = this.doc.createElement('video');
        v.setAttribute('title', 'EnergyVibe VR');
        v.setAttribute('aria-hidden', 'true');
        v.setAttribute('muted', '');
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        v.setAttribute('loop', '');
        v.muted = true;
        v.playsInline = true;
        v.loop = true;
        v.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1';
        for (const [tur, src] of [['webm', webm], ['mp4', mp4]]) {
          const s = this.doc.createElement('source');
          s.src = src;
          s.type = `video/${tur}`;
          v.appendChild(s);
        }
        // mp4 manbasi 1 s dan uzun: oxiriga yetmasdan boshiga qaytariladi (NoSleep.js dagi kabi)
        v.addEventListener?.('timeupdate', () => { if (v.duration > 1 && v.currentTime > 0.5) v.currentTime = Math.random() * 0.5; });
        this.doc.body?.appendChild(v);
        this.video = v;
      }
      const p = this.video.play();
      return Promise.resolve(p).then(() => 'video').catch((e) => { this.yoz(`video uyg‘otish ishlamadi: ${e && (e.name || e.message)}`); return 'yoq'; });
    } catch (e) {
      this.yoz(`video uyg‘otish xato: ${e && e.message}`);
      return Promise.resolve('yoq');
    }
  }

  /** Sahifa qayta ko‘rinsa: native qulf yo‘qolgan bo‘lsa qayta so‘rash, video to‘xtagan bo‘lsa davom ettirish. */
  korindi() {
    if (!this.faol || this.doc?.visibilityState !== 'visible') return;
    if (this.holat === 'native' && !this.qulf) this.nativeSora();
    else if (this.holat === 'video' && this.video?.paused) {
      try { Promise.resolve(this.video.play()).catch(() => {}); } catch (e) { /* e’tiborsiz */ }
    }
  }

  /** O‘chirish (VR dan chiqish): native — release(), video — pause(). */
  ochir() {
    if (!this.faol) return;
    this.faol = false;
    try { this.doc?.removeEventListener?.('visibilitychange', this._kor); } catch (e) { /* e’tiborsiz */ }
    if (this.qulf) {
      try { Promise.resolve(this.qulf.release()).catch(() => {}); } catch (e) { /* e’tiborsiz */ }
      this.qulf = null;
    }
    if (this.video) { try { this.video.pause(); } catch (e) { /* e’tiborsiz */ } }
    if (this.holat !== 'yoq') this.yoz('wakeLock: o‘chirildi');
  }
}
