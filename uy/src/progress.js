// Uy progressi: ProgressStore (get / set / reset) + almashtiriladigan saqlash adapteri.
// Hozir faqat localStorage adapteri (kalit "uy:progress:v1"). Boshqa saqlash turi (server, IndexedDB) — xuddi shu
// interfeysli yangi adapter: { oqi() → string|null, yoz(string), ochir() }. ProgressStore o‘zgarmaydi.
// Buzuq / eski versiyali qiymat — xavfsiz tiklanadi (boshlang‘ich holat), sahifa yiqilmaydi.

export const PROGRESS_KALIT = 'uy:progress:v1';
export const VERSIYA = 1;

export const boshHolat = () => ({ v: VERSIYA, xonalar: {}, oxirgi: null });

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
    };
  }
  holat.oxirgi = typeof d.oxirgi === 'string' ? d.oxirgi : null;
  return { holat, tiklandi: false };
}

/** localStorage adapteri (storage berilmasa — global). Xotira yopiq/to‘la bo‘lsa — jim (ishlashda davom etadi). */
export class LocalStorageAdapter {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null), kalit = PROGRESS_KALIT) { this.s = storage; this.kalit = kalit; }
  oqi() { try { return this.s ? this.s.getItem(this.kalit) : null; } catch (e) { return null; } }
  yoz(matn) { try { this.s?.setItem(this.kalit, matn); return true; } catch (e) { return false; } }
  ochir() { try { this.s?.removeItem(this.kalit); } catch (e) { /* e’tiborsiz */ } }
}

export class ProgressStore {
  constructor(adapter = new LocalStorageAdapter()) {
    this.a = adapter;
    const t = tahlil(adapter.oqi());
    this.holat = t.holat;
    this.tiklandi = t.tiklandi; // buzuq qiymat topilgan va tiklangan
    if (t.tiklandi) this.a.yoz(JSON.stringify(this.holat));
  }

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

  /** Xona tugadi: eng yaxshi ball / eng tez vaqt saqlanadi, urinishlar sanaladi. */
  xonaTugadi(id, { ball, vaqt, xato }) {
    const h = this.get();
    const o = h.xonalar[id] || { urinish: 0 };
    h.xonalar[id] = {
      tugadi: true, ball, xato,
      engYaxshiBall: Math.max(o.engYaxshiBall ?? -Infinity, ball),
      engYaxshiVaqt: Math.min(o.engYaxshiVaqt ?? Infinity, vaqt),
      urinish: (o.urinish || 0) + 1,
    };
    return this.set(h);
  }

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
