// Xavfsiz brauzer xotirasi (QA-003): `localStorage` ga murojaatning o‘zi ham istisno tashlashi mumkin (Safari «private» rejimi,
// cookie bloklangan, iframe sandbox), yozish — QuotaExceededError. Bu o‘ram hech qachon istisno tashlamaydi:
// yozib bo‘lmagan qiymat xotirada (shu sahifa seansi davomida) saqlanadi va o‘qishda shu qaytariladi; yozish keyingi urinishda qayta sinaladi.

/** Xato nomini ikki sababga ajratadi: 'toldi' (QuotaExceeded) yoki 'taqiqlangan' (SecurityError va boshqalar). */
export function xatoSababi(e) {
  const n = String(e?.name || '');
  return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || e?.code === 22 || e?.code === 1014 ? 'toldi' : 'taqiqlangan';
}

export class XavfsizXotira {
  /** olish — xotira obyektini qaytaruvchi funksiya (`() => localStorage`); u o‘zi istisno tashlashi mumkin. */
  constructor(olish) {
    this.olish = olish;
    this.mem = new Map(); // yozib bo‘lmagan (hali diskka tushmagan) qiymatlar
    this.sabab = null; // null — hammasi yaxshi; 'toldi' | 'taqiqlangan' — oxirgi yozish/o‘qish muvaffaqiyatsiz
    this.tinglovchilar = new Set();
  }

  /** Doimiy saqlash ishlayaptimi (oxirgi amal muvaffaqiyatli bo‘lgan va yozilmay qolgan qiymat yo‘q). */
  get doimiy() { return this.sabab == null && this.mem.size === 0; }

  /** Holat o‘zgarganda chaqiriladi: f({ doimiy, sabab }). */
  kuzat(f) { this.tinglovchilar.add(f); return () => this.tinglovchilar.delete(f); }

  _holat(sabab) {
    const oldin = this.doimiy, oldinSabab = this.sabab;
    this.sabab = sabab;
    if (oldin !== this.doimiy || oldinSabab !== sabab) for (const f of this.tinglovchilar) { try { f({ doimiy: this.doimiy, sabab: this.sabab }); } catch (e) { /* tinglovchi xatosi xotirani buzmasin */ } }
  }

  _real() { try { return this.olish() || null; } catch (e) { this._holat(xatoSababi(e)); return null; } }

  getItem(k) {
    if (this.mem.has(k)) return this.mem.get(k);
    const r = this._real();
    if (!r) return null;
    try { return r.getItem(k); } catch (e) { this._holat(xatoSababi(e)); return null; }
  }

  /** @returns {boolean} diskka yozildimi (false bo‘lsa ham qiymat xotirada saqlanadi). */
  setItem(k, v) {
    const s = String(v);
    this.mem.set(k, s);
    const r = this._real();
    if (!r) return false;
    try { r.setItem(k, s); } catch (e) { this._holat(xatoSababi(e)); return false; }
    this.mem.delete(k);
    this._holat(this.mem.size ? this.sabab : null);
    return true;
  }

  removeItem(k) {
    this.mem.delete(k);
    const r = this._real();
    if (!r) return;
    try { r.removeItem(k); } catch (e) { this._holat(xatoSababi(e)); }
  }

  /** Kalitlar (real xotira + hali yozilmaganlar). */
  kalitlar() {
    const o = new Set(this.mem.keys());
    const r = this._real();
    try { if (r) for (let i = 0; i < r.length; i++) o.add(r.key(i)); } catch (e) { this._holat(xatoSababi(e)); }
    return [...o];
  }

  /** Saqlash qobiliyatini sinaydi (kichik vaqtinchalik kalit yoziladi va o‘chiriladi). */
  sinov() {
    const k = 'uy:__sinov';
    const r = this._real();
    if (!r) return { doimiy: false, sabab: this.sabab || 'taqiqlangan' };
    try { r.setItem(k, '1'); r.removeItem(k); } catch (e) { this._holat(xatoSababi(e)); return { doimiy: false, sabab: this.sabab }; }
    return { doimiy: this.doimiy, sabab: this.sabab };
  }
}

const bir = {};
/** Sahifaning umumiy xavfsiz localStorage o‘rami (bitta nusxa). */
export function mahalliyXotira() {
  return (bir.local ||= new XavfsizXotira(() => (typeof localStorage !== 'undefined' ? localStorage : null)));
}
/** sessionStorage uchun xuddi shunday. */
export function seansXotira() {
  return (bir.seans ||= new XavfsizXotira(() => (typeof sessionStorage !== 'undefined' ? sessionStorage : null)));
}

/** Sinov uchun: umumiy o‘ramlarni nolga qaytaradi (keyingi chaqiruv yangisini yaratadi). */
export function xotiraTiklash() { delete bir.local; delete bir.seans; }
