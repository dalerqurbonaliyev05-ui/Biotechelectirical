// «Uy» sozlamalari (localStorage `uy:sozlama:v1`): yurish tezligi, vinyetka, nishon o‘lchami, dwell vaqti,
// tajriba rejimlari (joyida yurish, bosh egish bilan yurish — standart o‘chiq). Sof qism Node'da sinaladi.

import { mahalliyXotira } from './xotira.js';

export const SOZLAMA_KALIT = 'uy:sozlama:v1';
export const LAB_DWELL_KALIT = 'energyvibe-vr-dwell'; // lab-v1 VR dwell kaliti — ikkalasi bir xil qiymatda turadi
/** Glide davomiyligi (soniya): sekin / oddiy / tez. */
export const GLIDE = { sekin: 1.2, oddiy: 0.8, tez: 0.5 };
export const NISHON = ['kichik', 'orta', 'katta'];
export const DWELL_UY = { min: 0.8, max: 2.0, qadam: 0.1, standart: 1.2 };
export const REJIMLAR = ['mashq', 'imtihon'];
export const STANDART = Object.freeze({ glide: 'oddiy', vinyetka: true, nishon: 'orta', dwell: DWELL_UY.standart, joyidaYurish: false, boshEgish: false, uiScale: 1, tanaffus: true, rejim: 'mashq', ustaKorildi: false });

/** Har qanday (buzuq) qiymat → to‘g‘ri sozlama obyekti. */
export function sozlamaQirq(o) {
  const x = o && typeof o === 'object' ? o : {};
  const d = Number(x.dwell);
  return {
    glide: Object.prototype.hasOwnProperty.call(GLIDE, x.glide) ? x.glide : STANDART.glide,
    vinyetka: typeof x.vinyetka === 'boolean' ? x.vinyetka : STANDART.vinyetka,
    nishon: NISHON.includes(x.nishon) ? x.nishon : STANDART.nishon,
    dwell: Number.isFinite(d) ? Math.min(DWELL_UY.max, Math.max(DWELL_UY.min, Math.round(d * 10) / 10)) : STANDART.dwell,
    joyidaYurish: x.joyidaYurish === true,
    boshEgish: x.boshEgish === true,
    // v3: matn kattaligi (ui.scale 0.8–1.4), tanaffus eslatmasi, Mashq/Imtihon, birinchi marta ustasi ko‘rildimi
    uiScale: Number.isFinite(Number(x.uiScale)) && x.uiScale !== null && x.uiScale !== '' ? Math.min(1.4, Math.max(0.8, Math.round(Number(x.uiScale) * 10) / 10)) : 1,
    tanaffus: x.tanaffus !== false,
    rejim: REJIMLAR.includes(x.rejim) ? x.rejim : 'mashq',
    ustaKorildi: x.ustaKorildi === true,
  };
}

/** Harakatni kamaytirish (prefers-reduced-motion) — glide deyarli bir zumda (0.01 s). */
export function glideSoniya(s, kamHarakat = false) {
  return kamHarakat ? 0.01 : GLIDE[s.glide] ?? GLIDE.oddiy;
}

const xotira = (st) => st || mahalliyXotira();

export class Sozlamalar {
  constructor(storage) {
    this.st = xotira(storage);
    let o = null;
    try { o = JSON.parse(this.st?.getItem(SOZLAMA_KALIT) || 'null'); } catch (e) { o = null; }
    this.q = sozlamaQirq(o);
    this.tinglovchilar = new Set();
  }

  get() { return { ...this.q }; }

  set(k, v) {
    this.q = sozlamaQirq({ ...this.q, [k]: v });
    try {
      this.st?.setItem(SOZLAMA_KALIT, JSON.stringify(this.q));
      if (k === 'dwell') this.st?.setItem(LAB_DWELL_KALIT, String(this.q.dwell));
    } catch (e) { /* xotira to‘la/yopiq — sessiya davomida baribir ishlaydi */ }
    for (const f of this.tinglovchilar) f(this.q, k);
    return this.get();
  }

  kuzat(f) { this.tinglovchilar.add(f); return () => this.tinglovchilar.delete(f); }

  glideS() {
    let kam = false;
    try { kam = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { kam = false; }
    return glideSoniya(this.q, kam);
  }
}
