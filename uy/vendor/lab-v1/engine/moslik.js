// Eski brauzerlar (iOS 15 Safari / iOS Chrome — WebKit 15) uchun polyfill'lar. 3D yig‘ilgan fayl (uch.min.js) eng boshida yuklaydi.
// Faqat yo‘q bo‘lganda o‘rnatiladi (feature-detect) — zamonaviy brauzerlarda hech narsa o‘zgarmaydi.
//
// - CanvasRenderingContext2D.roundRect — Safari 16+ (iOS 15 da yo‘q). 3D yorliqlar va avtomat paneli shu bilan chiziladi.
// - Array/String/TypedArray .at() — Safari 15.4+ (iOS 15.0–15.3 da yo‘q). three.js ichida ishlatiladi.

/** roundRect o‘rnini bosuvchi: radius — son yoki [r] / [tl, tr, br, bl] (DOMPointInit {x} ham). */
export function roundRectPolyfill(x, y, w, h, radii = 0) {
  const r1 = (v) => (typeof v === 'number' ? v : (v && typeof v.x === 'number' ? v.x : 0));
  const arr = Array.isArray(radii) ? radii : [radii];
  let tl, tr, br, bl;
  if (arr.length === 1) tl = tr = br = bl = r1(arr[0]);
  else if (arr.length === 2) { tl = br = r1(arr[0]); tr = bl = r1(arr[1]); }
  else if (arr.length === 3) { tl = r1(arr[0]); tr = bl = r1(arr[1]); br = r1(arr[2]); }
  else { tl = r1(arr[0]); tr = r1(arr[1]); br = r1(arr[2]); bl = r1(arr[3]); }
  // Manfiy o‘lcham (teskari yo‘nalish) — oddiy to‘rtburchak; radiuslar o‘lchamdan oshmasin
  const k = Math.min(1, Math.abs(w) / Math.max(1e-9, tl + tr, bl + br), Math.abs(h) / Math.max(1e-9, tl + bl, tr + br));
  tl *= k; tr *= k; br *= k; bl *= k;
  this.moveTo(x + tl, y);
  this.lineTo(x + w - tr, y);
  this.quadraticCurveTo(x + w, y, x + w, y + tr);
  this.lineTo(x + w, y + h - br);
  this.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  this.lineTo(x + bl, y + h);
  this.quadraticCurveTo(x, y + h, x, y + h - bl);
  this.lineTo(x, y + tl);
  this.quadraticCurveTo(x, y, x + tl, y);
  this.closePath();
}

/** .at(i) o‘rnini bosuvchi (manfiy indeks — oxiridan). */
export function atPolyfill(i) {
  const n = Math.trunc(i) || 0;
  const k = n < 0 ? this.length + n : n;
  return k < 0 || k >= this.length ? undefined : this[k];
}

function ornat(proto, nom, fn) {
  if (proto && typeof proto[nom] !== 'function') {
    Object.defineProperty(proto, nom, { value: fn, writable: true, configurable: true, enumerable: false });
    return true;
  }
  return false;
}

/** Polyfill'larni o‘rnatadi; qaysilari o‘rnatilganini qaytaradi (debug uchun). */
export function moslikniOrnat(g = globalThis) {
  const ornatildi = [];
  for (const C of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D']) {
    if (g[C] && ornat(g[C].prototype, 'roundRect', roundRectPolyfill)) ornatildi.push(`${C}.roundRect`);
  }
  if (ornat(Array.prototype, 'at', atPolyfill)) ornatildi.push('Array.at');
  if (ornat(String.prototype, 'at', atPolyfill)) ornatildi.push('String.at');
  const TA = g.Int8Array ? Object.getPrototypeOf(g.Int8Array.prototype) : null; // %TypedArray%.prototype
  if (ornat(TA, 'at', atPolyfill)) ornatildi.push('TypedArray.at');
  return ornatildi;
}

export const ORNATILGAN = moslikniOrnat();
