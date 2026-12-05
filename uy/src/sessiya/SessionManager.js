// Bitta uzluksiz VR sessiya: kirish (bitta bosish) → ruxsatlar → yuklash → «Telefonni qutiga soling» (8 s) → VR → markazlash →
// markaz ↔ xonalar (sahifa qayta yuklanmaydi, VR dan chiqilmaydi) → «Chiqish» → seans natijasi → 2D natijalar.
// Chidamlilik: visibilitychange — pauza va «Davom etish», Android «orqaga» (popstate) — chiqish tasdig‘i, har 5 s va xona
// almashganda holat ProgressStore ga, 15 daqiqada «Tanaffus» eslatmasi (o‘chiriladi).
// VR ichida DOM yo‘q: barcha so‘rovlar — sahnadagi modal panel (ui/Modal.js); 2D DOM — faqat VR dan oldin va keyin.
import { EkranUygoq } from '../../vendor/lab-v1/engine/uygoq.js';

export const SANOQ_S = 8;
export const AUTOSAVE_MS = 5000;
export const TANAFFUS_MS = 15 * 60 * 1000;

/** Ruxsat/imkoniyatlar — foydalanuvchi bosishi ICHIDA chaqiriladi. Hech biri majburiy emas: xato — jim o‘tadi. */
export async function ruxsatlarSora(o = {}) {
  const w = o.window || (typeof window !== 'undefined' ? window : {});
  const d = o.document || (typeof document !== 'undefined' ? document : {});
  const n = { orientatsiya: 'yoq', harakat: 'yoq', fullscreen: false, qulf: false, uygoq: null };
  // 0) ekran uyg‘oqligi — birinchi await'dan OLDIN (iOS video play() faqat bosish ichida)
  try { n.uygoq = o.uygoqYarat ? o.uygoqYarat() : new EkranUygoq({}); n.uygoq.yoq?.(); } catch (e) { n.uygoq = null; }
  const DOE = w.DeviceOrientationEvent, DME = w.DeviceMotionEvent;
  const sorov = async (E) => {
    if (!E) return 'yoq';
    if (typeof E.requestPermission !== 'function') return 'bor';
    try { return (await E.requestPermission()) === 'granted' ? 'bor' : 'rad'; } catch (e) { return 'rad'; }
  };
  // QA-062: ikkala so‘rov BIR VAQTDA (bosish ichida) boshlanadi — iOS faqat foydalanuvchi bosishi ichidagi birinchi so‘rovga ruxsat beradi
  const promO = sorov(DOE), promM = sorov(DME);
  n.orientatsiya = await promO;
  n.harakat = await promM;
  try {
    const el = d.documentElement;
    const req = el?.requestFullscreen || el?.webkitRequestFullscreen;
    if (typeof req === 'function' && !(d.fullscreenElement || d.webkitFullscreenElement)) { await req.call(el); n.fullscreen = true; }
  } catch (e) { n.fullscreen = false; }
  try { if (typeof w.screen?.orientation?.lock === 'function') { await w.screen.orientation.lock('landscape'); n.qulf = true; } } catch (e) { n.qulf = false; }
  return n;
}

/** Seans yakuni (sof): shu seansda tugatilgan xonalar, xatolar, vaqt, yulduzlar. */
export function seansNatija(seans, hozir = Date.now()) {
  const t = seans.tugatilgan || [];
  return {
    vaqtS: Math.max(0, Math.round((hozir - (seans.boshlandi || hozir)) / 1000)),
    sxemalar: t.length,
    xatolar: t.reduce((a, x) => a + (x.xato || 0), 0),
    yulduz: t.reduce((a, x) => a + (x.yulduz || 0), 0),
  };
}

export class SessionManager {
  /**
   * o: { progress (ProgressStore), joriy: () => { id, v, vr, modal }, yukla(id) → Promise, ovoz, t, dom: { ... }, onChiqdi(natija) }
   */
  constructor(o) {
    this.o = o;
    this.faol = false; // VR sessiya davom etmoqda
    this.seans = { boshlandi: 0, tugatilgan: [] };
    this.ruxsat = null;
    this._v = () => this.visibility();
    this._p = (e) => this.orqaga(e);
    this._oxTanaffus = 0;
  }

  /** Saqlangan (tugamagan) sessiya — «Davom ettirish» taklifi uchun. */
  davomMumkin() {
    const s = this.o.progress.get().sessiya;
    // QA-061: house.json dan o‘chirilgan xonaga «Davom ettirish» taklif qilinmaydi (o.xonaBor — mavjud xonami; bermasa tekshirilmaydi)
    return s && !s.tugadi && s.xona && (!this.o.xonaBor || this.o.xonaBor(s.xona)) && Date.now() - (s.vaqt || 0) < 24 * 3600 * 1000 ? s : null;
  }

  /**
   * Kirish oqimi. Foydalanuvchi bosishi ichida chaqiriladi (ruxsatlar shu yerda). xona — boshlanadigan xona (markaz yoki davom).
   * bosqich(nom, x) — 2D ekranni yangilash: 'ruxsat' | 'yuklash' (x — 0…1) | 'sanoq' (x — qolgan s) | 'vr'.
   */
  async kir(xona, bosqich = () => {}) {
    bosqich('ruxsat');
    this.ruxsat = await ruxsatlarSora(this.o.ruxsatOpsiya);
    bosqich('yuklash', 0);
    await this.o.yukla(xona, (x) => bosqich('yuklash', x));
    bosqich('yuklash', 1);
    for (let s = this.o.sanoqS ?? SANOQ_S; s > 0; s--) {
      bosqich('sanoq', s);
      this.o.ovoz?.ijro(s <= 3 ? 'sanoq2' : 'sanoq');
      await new Promise((ok) => setTimeout(ok, 1000));
    }
    bosqich('vr');
    await this.vrBoshla();
  }

  /** VR ni boshlash (sanoqdan keyin — bosish tashqarisida: ruxsat va fullscreen qayta so‘ralmaydi, `otish` yo‘li). */
  async vrBoshla() {
    const j = this.o.joriy();
    await j.vr.kir({ otish: { uygoq: this.ruxsat?.uygoq || null, fsHaqiqiy: !!this.ruxsat?.fullscreen } });
    this.faol = true;
    this.seans = { boshlandi: Date.now(), tugatilgan: [] };
    this._oxTanaffus = Date.now();
    document.addEventListener('visibilitychange', this._v);
    window.addEventListener('popstate', this._p);
    try { history.pushState({ uyVr: 1 }, ''); } catch (e) { /* e’tiborsiz */ }
    clearInterval(this._t);
    this._t = setInterval(() => this.tik(), AUTOSAVE_MS);
    this.saqla();
    setTimeout(() => this.o.markazla?.(), 350); // markazlash halqasi (modal) — boshlang‘ich teleportdan keyin
  }

  /** Har 5 s: holatni saqlash, tanaffus eslatmasi. */
  tik() {
    if (!this.faol) return;
    this.saqla();
    const sz = this.o.sozlama?.get?.() || {};
    if (sz.tanaffus !== false && Date.now() - this._oxTanaffus > (this.o.tanaffusMs ?? TANAFFUS_MS)) {
      this._oxTanaffus = Date.now();
      this.o.tanaffus?.();
    }
  }

  /** Holatni ProgressStore ga: oxirgi xona, stansiya, vaqt (sahifa tasodifan yopilsa — «Davom ettirish»). */
  saqla(qoshimcha = {}) {
    const j = this.o.joriy?.();
    if (!j) return;
    this.o.progress.sessiyaYoz({ xona: j.id, stansiya: j.yur?.joriy || null, vaqt: Date.now(), boshlandi: this.seans.boshlandi, tugadi: false, ...qoshimcha });
  }

  xonaTugadi(n) { this.seans.tugatilgan.push(n); this.saqla(); }

  visibility() {
    if (!this.faol) return;
    const j = this.o.joriy?.();
    if (document.hidden) { this.pauzada = true; this.o.pauza?.(); j?.v.korinsin(false); this.saqla(); return; }
    if (this.pauzada) { this.pauzada = false; j?.v.korinsin(true); this.o.davomSora?.(); } // imtihon vaqti «Davom etish» bosilgunicha to‘xtab turadi (o.davom)
  }

  /** Android «orqaga»: sahifadan chiqmaymiz — chiqish tasdig‘i (VR ichida). */
  orqaga() {
    if (!this.faol) return;
    try { history.pushState({ uyVr: 1 }, ''); } catch (e) { /* e’tiborsiz */ }
    this.o.chiqishSora?.();
  }

  /** Chiqish: seans natijasi (sof hisob) → VR dan chiqish → 2D natijalar. */
  async chiq() {
    if (!this.faol) return null;
    const natija = seansNatija(this.seans);
    this.faol = false;
    this.o.davom?.(); // sessiya tugadi — imtihon taymeri «sessiya pauzasi»da qolib ketmasin
    clearInterval(this._t);
    this.saqla({ tugadi: true });
    document.removeEventListener('visibilitychange', this._v);
    window.removeEventListener('popstate', this._p);
    const j = this.o.joriy();
    j?.vr.chiq();
    try { this.ruxsat?.uygoq?.ochir?.(); } catch (e) { /* e’tiborsiz */ }
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) { /* e’tiborsiz */ }
    this.o.onChiqdi?.(natija);
    return natija;
  }
}
