// Uy progressi: ProgressStore (get / set / reset) + almashtiriladigan saqlash adapteri.
// Hozir faqat localStorage adapteri (kalit "uy:progress:v1"). Boshqa saqlash turi (server, IndexedDB) — xuddi shu
// interfeysli yangi adapter: { oqi() → string|null, yoz(string), ochir() }. ProgressStore o‘zgarmaydi.
// Buzuq / eski versiyali qiymat — xavfsiz tiklanadi (boshlang‘ich holat), sahifa yiqilmaydi.

import { XavfsizXotira, mahalliyXotira } from './xotira.js';

export const PROGRESS_KALIT = 'uy:progress:v1';
export const VERSIYA = 1;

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
  /** Doimiy saqlash ishlayaptimi: { doimiy, sabab } — sabab: null | 'toldi' | 'taqiqlangan'. */
  holat() { return { doimiy: this.s.doimiy, sabab: this.s.sabab }; }
  /** Saqlashni sinab ko‘radi (kichik vaqtinchalik yozuv). */
  sinov() { return this.s.sinov(); }
  kuzat(f) { return this.s.kuzat(f); }
}

export class ProgressStore {
  constructor(adapter = new LocalStorageAdapter()) {
    this.a = adapter;
    const t = tahlil(adapter.oqi());
    this.holat = t.holat;
    this.tiklandi = t.tiklandi; // buzuq qiymat topilgan va tiklangan
    if (t.tiklandi) this.a.yoz(JSON.stringify(this.holat));
  }

  /** Doimiy saqlash holati (adapter bunga javob bermasa — true deb qaraladi). */
  saqlash() { return this.a.holat ? this.a.holat() : { doimiy: true, sabab: null }; }
  /** Saqlash qobiliyatini sinaydi: { doimiy, sabab }. */
  saqlashSinovi() { return this.a.sinov ? this.a.sinov() : { doimiy: true, sabab: null }; }

  /** Nusxa (tashqaridan o‘zgartirilmasin). */
  get() { return JSON.parse(JSON.stringify(this.holat)); }

  set(holat) {
    this.holat = tahlil(JSON.stringify(holat)).holat;
    this.a.yoz(JSON.stringify(this.holat));
    return this.get();
  }

  reset() {
    this.holat = boshHolat();
    this.a.ochir();
    return this.get();
  }

  /** Xona tugadi: eng yaxshi ball / eng tez vaqt saqlanadi, urinishlar sanaladi. v3: yonalish, maslahat, rejim ('imtihon' — alohida). */
  xonaTugadi(id, { ball, vaqt, xato, yonalish, maslahat, rejim }, kun = kunKalit()) {
    const h = this.get();
    const o = h.xonalar[id] || { urinish: 0 };
    h.xonalar[id] = {
      ...o,
      tugadi: true, ball, xato,
      engYaxshiBall: Math.max(o.engYaxshiBall ?? -Infinity, ball),
      engYaxshiVaqt: Math.min(o.engYaxshiVaqt ?? Infinity, vaqt),
      urinish: (o.urinish || 0) + 1,
      ...(yonalish ? { yonalish } : {}),
      ...(maslahat != null ? { maslahat } : {}),
      ...(rejim === 'imtihon' ? { imtihon: { ball, vaqt, xato } } : {}),
    };
    h.faoliyat = h.faoliyat || {};
    const f = h.faoliyat[kun] || { s: 0, n: 0 };
    h.faoliyat[kun] = { s: f.s, n: f.n + 1 };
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

  oxirgiXona(id) { const h = this.get(); h.oxirgi = id; return this.set(h); }

  /** Xona id lari o‘zgarganda (v2: sxema id → lab-N) progressni ko‘chirish: { eski: yangi }. Yangi id da yozuv bo‘lsa — tegilmaydi. */
  idKochir(xarita) {
    const h = this.get();
    let o = false;
    for (const [eski, yangi] of Object.entries(xarita)) {
      if (eski === yangi) continue;
      if (h.xonalar[eski] && !h.xonalar[yangi]) { h.xonalar[yangi] = h.xonalar[eski]; o = true; }
      if (h.xonalar[eski]) { delete h.xonalar[eski]; o = true; }
      if (h.oxirgi === eski) { h.oxirgi = yangi; o = true; }
    }
    return o ? this.set(h) : h;
  }
}
