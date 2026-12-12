// Uy progressi: ProgressStore (get / set / reset) + almashtiriladigan saqlash adapteri.
// Hozir faqat localStorage adapteri (kalit "uy:progress:v1"). Boshqa saqlash turi (server, IndexedDB) — xuddi shu
// interfeysli yangi adapter: { oqi() → string|null, yoz(string), ochir() }. ProgressStore o‘zgarmaydi.
// Buzuq / eski versiyali qiymat — xavfsiz tiklanadi (boshlang‘ich holat), sahifa yiqilmaydi.

import { XavfsizXotira, mahalliyXotira } from './xotira.js';

export const PROGRESS_KALIT = 'uy:progress:v1';
export const VERSIYA = 1;
export const ZAXIRA_SONI = 3; // «uy:progress:v1:bak:<vaqt>» — eng ko‘pi bilan shuncha, eskilari almashtiriladi

export const boshHolat = () => ({ v: VERSIYA, xonalar: {}, oxirgi: null });
/** Mahalliy kun kaliti YYYY-MM-DD. */
export const kunKalit = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const son = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Xom matnni tekshirib, toza progress obyektiga aylantiradi. { holat, tiklandi } */
export function tahlil(xom) {
  if (xom == null || xom === '') return { holat: boshHolat(), tiklandi: false };
  let d;
  try { d = JSON.parse(xom); } catch (e) { return { holat: boshHolat(), tiklandi: true }; }
  if (!d || typeof d !== 'object' || Array.isArray(d) || d.v !== VERSIYA || typeof d.xonalar !== 'object' || !d.xonalar || Array.isArray(d.xonalar)) {
    return { holat: boshHolat(), tiklandi: true };
  }
  const holat = boshHolat();
  for (const [id, x] of Object.entries(d.xonalar)) {
    if (!x || typeof x !== 'object') continue;
    holat.xonalar[id] = {
      tugadi: x.tugadi === true,
      ball: son(x.ball), engYaxshiBall: son(x.engYaxshiBall), engYaxshiVaqt: son(x.engYaxshiVaqt),
      xato: son(x.xato), urinish: son(x.urinish) ?? 0,
      // v3 (ixtiyoriy): yo‘nalish (natijalar donut'i), maslahatlar soni, imtihon natijasi (alohida)
      ...(typeof x.yonalish === 'string' ? { yonalish: x.yonalish } : {}),
      ...(son(x.maslahat) != null ? { maslahat: son(x.maslahat) } : {}),
      ...(x.imtihon && typeof x.imtihon === 'object' ? { imtihon: { ball: son(x.imtihon.ball), vaqt: son(x.imtihon.vaqt), xato: son(x.imtihon.xato) } } : {}),
    };
  }
  holat.oxirgi = typeof d.oxirgi === 'string' ? d.oxirgi : null;
  if (son(d.oxirgiT) != null && son(d.oxirgiT) > 0) holat.oxirgiT = son(d.oxirgiT); // «oxirgi xona» qachon belgilangan (ms) — tablar birlashtirilganda yangisi yutadi
  // v3: faoliyat — kun (YYYY-MM-DD) → { s: soniya, n: tugatilgan }; sessiya — oxirgi VR sessiya holati (davom ettirish uchun)
  if (d.faoliyat && typeof d.faoliyat === 'object' && !Array.isArray(d.faoliyat)) {
    holat.faoliyat = {};
    for (const [k, v] of Object.entries(d.faoliyat)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object') holat.faoliyat[k] = { s: son(v.s) ?? 0, n: son(v.n) ?? 0 };
  }
  if (d.sessiya && typeof d.sessiya === 'object' && typeof d.sessiya.xona === 'string') {
    holat.sessiya = { xona: d.sessiya.xona, stansiya: typeof d.sessiya.stansiya === 'string' ? d.sessiya.stansiya : null, vaqt: son(d.sessiya.vaqt) ?? 0, boshlandi: son(d.sessiya.boshlandi) ?? 0, tugadi: d.sessiya.tugadi === true };
  }
  return { holat, tiklandi: false };
}

const eng = (f, a, b) => (a == null ? b : b == null ? a : f(a, b));

/**
 * Ikki holatni birlashtiradi (QA-001: ikki tab bir-birining progressini o‘chirib yubormasin).
 * a — saqlangan (boshqa tab yozgan), b — shu tabning yangi holati. Qoidalar:
 *  - xonalar birlashmasi; ikkalasida bo‘lsa: tugadi = YOKI, engYaxshiBall = max, engYaxshiVaqt = min, urinish = max,
 *    qolgan maydonlar (ball, xato, imtihon…) urinishi ko‘p yozuvdan (teng bo‘lsa b dan);
 *  - oxirgi xona — oxirgiT yangi bo‘lgani (teng bo‘lsa b);
 *  - faoliyat — har kun uchun max (s, n); sessiya — vaqt yangi bo‘lgani.
 */
export function birlashtir(a, b) {
  const h = JSON.parse(JSON.stringify(b));
  for (const [id, x] of Object.entries(a.xonalar || {})) {
    const y = h.xonalar[id];
    if (!y) { h.xonalar[id] = JSON.parse(JSON.stringify(x)); continue; }
    const asos = (x.urinish ?? 0) > (y.urinish ?? 0) ? x : y;
    const boshqa = asos === x ? y : x;
    h.xonalar[id] = {
      ...boshqa, ...asos,
      tugadi: x.tugadi === true || y.tugadi === true,
      engYaxshiBall: eng(Math.max, x.engYaxshiBall, y.engYaxshiBall),
      engYaxshiVaqt: eng(Math.min, x.engYaxshiVaqt, y.engYaxshiVaqt),
      urinish: Math.max(x.urinish ?? 0, y.urinish ?? 0),
    };
  }
  const T = (o) => o.oxirgiT ?? 0;
  if (a.oxirgi && (T(a) > T(b) || !b.oxirgi)) { h.oxirgi = a.oxirgi; if (a.oxirgiT) h.oxirgiT = a.oxirgiT; }
  if (a.faoliyat) {
    h.faoliyat = h.faoliyat || {};
    for (const [k, v] of Object.entries(a.faoliyat)) {
      const w = h.faoliyat[k];
      h.faoliyat[k] = w ? { s: Math.max(v.s, w.s), n: Math.max(v.n, w.n) } : { ...v };
    }
  }
  if (a.sessiya && (!b.sessiya || (a.sessiya.vaqt ?? 0) > (b.sessiya.vaqt ?? 0))) h.sessiya = { ...a.sessiya };
  return h;
}

/**
 * localStorage adapteri. Storage berilmasa — sahifaning xavfsiz o‘rami (`mahalliyXotira`): `localStorage` ga murojaat yoki
 * yozish istisno tashlasa (Safari private, cookie bloklangan, xotira to‘la) — qiymat xotirada saqlanadi, sahifa ishlashda davom etadi (QA-003).
 */
export class LocalStorageAdapter {
  constructor(storage, kalit = PROGRESS_KALIT) {
    this.s = storage === undefined ? mahalliyXotira() : storage instanceof XavfsizXotira ? storage : new XavfsizXotira(() => storage);
    this.kalit = kalit;
  }
  oqi() { return this.s.getItem(this.kalit); }
  yoz(matn) { return this.s.setItem(this.kalit, matn); }
  ochir() { this.s.removeItem(this.kalit); }
  /** Tiklanishdan oldin eski/buzuq xom matnni «<kalit>:bak:<vaqt>» ostida saqlaydi; faqat oxirgi `son` ta zaxira qoladi (QA-004). */
  zaxiraYoz(xom, vaqt, son = ZAXIRA_SONI) {
    const bak = `${this.kalit}:bak:`;
    const t = (k) => Number(k.slice(bak.length));
    const barchasi = () => this.s.kalitlar().filter((k) => k.startsWith(bak) && Number.isFinite(t(k))).sort((a, b) => t(a) - t(b));
    if (barchasi().some((k) => this.s.getItem(k) === xom)) return null; // xuddi shu matn allaqachon zaxirada
    let k = `${bak}${vaqt}`;
    while (this.s.getItem(k) != null) k = `${bak}${++vaqt}`; // bir xil millisekund — to‘qnashmasin
    this.s.setItem(k, xom);
    const hammasi = barchasi();
    for (const eski of hammasi.slice(0, Math.max(0, hammasi.length - son))) this.s.removeItem(eski);
    return k;
  }
  zaxiralar() { const bak = `${this.kalit}:bak:`; return this.s.kalitlar().filter((k) => k.startsWith(bak)).sort(); }
  /** «Qaytadan boshlash» belgisi (ms) — boshqa tablar o‘zlarining eski nusxasini tashlab yuborishi uchun (QA-001). */
  resetVaqti() { const v = Number(this.s.getItem(`${this.kalit}:reset`)); return Number.isFinite(v) ? v : 0; }
  resetBelgila(t) { this.s.setItem(`${this.kalit}:reset`, String(t)); }
  /** Doimiy saqlash ishlayaptimi: { doimiy, sabab } — sabab: null | 'toldi' | 'taqiqlangan'. */
  holat() { return { doimiy: this.s.doimiy, sabab: this.s.sabab }; }
  /** Saqlashni sinab ko‘radi (kichik vaqtinchalik yozuv). */
  sinov() { return this.s.sinov(); }
  kuzat(f) { return this.s.kuzat(f); }
}

export class ProgressStore {
  /** soat — vaqt manbai (ms); sinovlarda almashtiriladi. */
  constructor(adapter = new LocalStorageAdapter(), { soat = () => Date.now() } = {}) {
    this.a = adapter;
    this.soat = soat;
    const xom = adapter.oqi();
    const t = tahlil(xom);
    this.holat = t.holat;
    this.tiklandi = t.tiklandi; // buzuq qiymat topilgan va tiklangan
    this.baza = xom; // oxirgi marta shu tab o‘qigan/yozgan xom matn — undan farq bo‘lsa, boshqa tab yozgan
    this.t0 = soat(); // xotira bilan oxirgi sinxronlash vaqti (reset belgisi bilan solishtiriladi)
    if (t.tiklandi) { this._zaxira(xom); this._yoz(); }
  }

  /** Doimiy saqlash holati (adapter bunga javob bermasa — true deb qaraladi). */
  saqlash() { return this.a.holat ? this.a.holat() : { doimiy: true, sabab: null }; }
  /** Saqlash qobiliyatini sinaydi: { doimiy, sabab }. */
  saqlashSinovi() { return this.a.sinov ? this.a.sinov() : { doimiy: true, sabab: null }; }
  /** QA-002: saqlash holati o‘zgarganda f({ doimiy, sabab }) — buzilganda bir marta, tiklanganda bir marta. */
  kuzat(f) { return this.a.kuzat ? this.a.kuzat(f) : () => {}; }
  /** QA-002: saqlash buzilgan bo‘lsa (xotira to‘la/yopiq) joriy holatni qayta yozishga urinadi. @returns {boolean} saqlash tiklandimi */
  qaytaYoz() {
    if (this.saqlash().doimiy) return false;
    this.set(this.holat);
    return this.saqlash().doimiy;
  }

  /** QA-004: o‘qib bo‘lmaydigan / boshqa versiyali xom matn bo‘sh holat bilan almashtirilishidan oldin zaxiraga olinadi. */
  _zaxira(xom) {
    if (xom == null || xom === '' || !this.a.zaxiraYoz) return null;
    return this.a.zaxiraYoz(xom, this.soat());
  }

  /** Xotiradagi matnni tahlil qiladi; tiklash kerak bo‘lsa — avval zaxiralaydi. */
  _oqiSaqlangan() {
    const xom = this.a.oqi();
    const t = tahlil(xom);
    if (t.tiklandi) this._zaxira(xom);
    return t.holat;
  }

  _yoz() {
    const m = JSON.stringify(this.holat);
    this.a.yoz(m);
    this.baza = m;
  }

  /** Boshqa tab «Qaytadan boshlash» bosganidan keyin shu tab xotirani sinxronlaganmi (adapter belgi bermasa — yo‘q). */
  _resetBulgan() { return (this.a.resetVaqti ? this.a.resetVaqti() : 0) > this.t0; }

  /**
   * Xotiradagi (boshqa tab yozgan) holatni shu tabning nusxasi bilan birlashtiradi (QA-001). Xotira shu tab oxirgi yozganidan farq qilsa —
   * birlashtiradi; boshqa tab «Qaytadan boshlash» bosgan bo‘lsa — shu tabning eski nusxasi tashlanadi.
   * @returns {boolean} shu tabning holati o‘zgardimi (interfeysni yangilash kerakmi)
   */
  sinxron() {
    const xom = this.a.oqi();
    if (xom === this.baza) return false;
    const saq = this._oqiSaqlangan();
    const eski = JSON.stringify(this.holat);
    this.holat = this._resetBulgan() ? saq : birlashtir(saq, this.holat);
    this.t0 = this.soat();
    if (JSON.stringify(saq) !== JSON.stringify(this.holat)) this._yoz(); else this.baza = xom;
    return JSON.stringify(this.holat) !== eski;
  }

  /** Nusxa (tashqaridan o‘zgartirilmasin). */
  get() { return JSON.parse(JSON.stringify(this.holat)); }

  /** Yozish: boshqa tab oraliqda yozgan bo‘lsa, uning ma’lumoti birlashtiriladi — eski nusxa bilan ustiga yozilmaydi (QA-001). */
  set(holat) {
    const yangi = tahlil(JSON.stringify(holat)).holat;
    if (this.a.oqi() !== this.baza) {
      const saq = this._oqiSaqlangan();
      this.holat = this._resetBulgan() ? saq : birlashtir(saq, yangi); // reset bo‘lgan bo‘lsa — shu tabning eskirgan nusxasi bekor
      this.t0 = this.soat();
    } else this.holat = yangi;
    this._yoz();
    return this.get();
  }

  /** Foydalanuvchi aniq «Qaytadan boshlash» bosdi: hammasi tozalanadi va boshqa tablarga reset belgisi orqali yetkaziladi. */
  reset() {
    this.t0 = this.soat();
    this.holat = boshHolat();
    this.a.resetBelgila?.(this.t0);
    this.a.ochir();
    this.baza = this.a.oqi();
    return this.get();
  }

  /** Xona tugadi: eng yaxshi ball / eng tez vaqt saqlanadi, urinishlar sanaladi. v3: yonalish, maslahat, rejim ('imtihon' — alohida). */
  xonaTugadi(id, { ball, vaqt, xato, yonalish, maslahat, rejim }, kun = kunKalit()) {
    const h = this.get();
    const yangi = !h.xonalar[id]?.tugadi; // QA-013: takroriy tugatish «bugungi tugatilgan» sonini oshirmaydi
    const o = h.xonalar[id] || { urinish: 0 };
    // QA-014: aniqlanmagan (undefined/NaN) ball — 0 deb olinadi (xona tugadi, ammo natijada null/NaN bo‘lmaydi); vaqt/xato ham shunday
    if (!Number.isFinite(ball)) ball = 0;
    if (!Number.isFinite(xato)) xato = 0;
    const vaqtOk = Number.isFinite(vaqt);
    h.xonalar[id] = {
      ...o,
      tugadi: true, ball, xato,
      engYaxshiBall: Math.max(o.engYaxshiBall ?? -Infinity, ball),
      engYaxshiVaqt: vaqtOk ? Math.min(o.engYaxshiVaqt ?? Infinity, vaqt) : (o.engYaxshiVaqt ?? null),
      urinish: (o.urinish || 0) + 1,
      ...(yonalish ? { yonalish } : {}),
      ...(maslahat != null ? { maslahat } : {}),
      ...(rejim === 'imtihon' ? { imtihon: { ball, vaqt, xato } } : {}),
    };
    h.faoliyat = h.faoliyat || {};
    const f = h.faoliyat[kun] || { s: 0, n: 0 };
    h.faoliyat[kun] = { s: f.s, n: f.n + (yangi ? 1 : 0) };
    return this.set(h);
  }

  /** v3: faol vaqtni qo‘shish (soniya) — oxirgi 7 kun grafigi uchun. */
  faoliyatQosh(soniya, kun = kunKalit()) {
    if (!(soniya > 0)) return this.get();
    const h = this.get();
    h.faoliyat = h.faoliyat || {};
    const f = h.faoliyat[kun] || { s: 0, n: 0 };
    h.faoliyat[kun] = { s: f.s + Math.round(soniya), n: f.n };
    // 60 kundan eskisi o‘chiriladi
    const kal = Object.keys(h.faoliyat).sort();
    while (kal.length > 60) delete h.faoliyat[kal.shift()];
    return this.set(h);
  }

  /** v3: sessiya holati (oxirgi xona, stansiya, vaqt). */
  sessiyaYoz(s) { const h = this.get(); h.sessiya = { ...(h.sessiya || {}), ...s }; return this.set(h); }

  oxirgiXona(id) { const h = this.get(); h.oxirgi = id; h.oxirgiT = this.soat(); return this.set(h); }

  /** Xona id lari o‘zgarganda (v2: sxema id → lab-N) progressni ko‘chirish: { eski: yangi }. Yangi id da yozuv bo‘lsa — tegilmaydi. */
  idKochir(xarita) {
    const h = this.get();
    let o = false;
    for (const [eski, yangi] of Object.entries(xarita)) {
      if (eski === yangi) continue;
      if (h.xonalar[eski] && !h.xonalar[yangi]) { h.xonalar[yangi] = h.xonalar[eski]; o = true; }
      if (h.xonalar[eski]) { delete h.xonalar[eski]; o = true; }
      if (h.oxirgi === eski) { h.oxirgi = yangi; o = true; }
      if (h.sessiya?.xona === eski) { h.sessiya = { ...h.sessiya, xona: yangi }; o = true; } // QA-005: «Davom ettirish» eski id ga olib bormasin
    }
    return o ? this.set(h) : h;
  }
}
