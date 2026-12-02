// Render sifati uchun sof mantiq (DOM/WebGL'siz, Node'da sinaladi): moslashuvchan pixelRatio, stereo viewport,
// statik soya bayrog‘i, yozuv teksturasi sozlamalari, VR stansiya masofasi va piksel/gradus hisobi.

/**
 * Moslashuvchan pixelRatio (kadr vaqtiga qarab). Har kadr `qadam(kadrMs, hozirMs)` chaqiriladi; pixelRatio o‘zgarishi
 * kerak bo‘lsa yangi qiymatni, aks holda null qaytaradi.
 *  - pasaytirish: o‘rtacha kadr vaqti `pasOyna` ms davomida > `pastMs` → `qadamPr` ga kamayadi (pastki chegara `min`);
 *  - oshirish: ketma-ket `oshirOynalar` ta oyna davomida o‘rtacha ≤ `yuqoriMs` → `qadamPr` ga oshadi (yuqori chegara `max`);
 *  - histerezis: har o‘zgarishdan keyin `kutishMs` davomida o‘lchov olinmaydi (yangi o‘lcham bir necha kadrda barqarorlashadi).
 * Eslatma: kadr vaqti — requestAnimationFrame oralig‘i (60 Hz ekranda ≥ 16.7 ms), shuning uchun «yaxshi» chegarasi 18 ms:
 * 14 ms ga 60 Hz ekranda hech qachon erishib bo‘lmaydi.
 */
export class MoslashuvchanPR {
  constructor({ boshlangich = 1.5, min = 1, max = 2, qadamPr = 0.25, pastMs = 22, yuqoriMs = 18, pasOyna = 2000, oshirOynalar = 2, kutishMs = 2000, boshKutish = 2500 } = {}) {
    Object.assign(this, { min, max, qadamPr, pastMs, yuqoriMs, pasOyna, oshirOynalar, kutishMs, boshKutish });
    this.pr = Math.min(max, Math.max(min, boshlangich));
    this.t0 = null;
    this.yigindi = 0;
    this.n = 0;
    this.yaxshi = 0;
    this.kutishGacha = null;
    this.eng = 0;     // oynadagi eng uzun kadr (debug uchun)
    this.ortacha = 0; // oxirgi oynaning o‘rtacha kadr vaqti
  }

  qadam(kadrMs, hozir) {
    if (this.kutishGacha == null) this.kutishGacha = hozir + this.boshKutish; // sahna yuklangandagi silkinishlar hisobga kirmasin
    if (hozir < this.kutishGacha || !(kadrMs > 0) || kadrMs > 1000) return null; // fon tabdan qaytish kabi uzilishlar
    if (this.t0 == null) { this.t0 = hozir; this.yigindi = 0; this.n = 0; this.eng = 0; }
    this.yigindi += kadrMs;
    this.n++;
    this.eng = Math.max(this.eng, kadrMs);
    if (hozir - this.t0 < this.pasOyna) return null;
    const o = this.yigindi / this.n;
    this.ortacha = o;
    this.t0 = null;
    let yangi = null;
    if (o > this.pastMs) {
      this.yaxshi = 0;
      if (this.pr > this.min) yangi = Math.max(this.min, this.pr - this.qadamPr);
    } else if (o <= this.yuqoriMs) {
      this.yaxshi++;
      if (this.yaxshi >= this.oshirOynalar && this.pr < this.max) { yangi = Math.min(this.max, this.pr + this.qadamPr); this.yaxshi = 0; }
    } else this.yaxshi = 0; // oraliq zona — o‘zgarishsiz (tebranmaslik uchun)
    if (yangi == null) return null;
    this.pr = +yangi.toFixed(2);
    this.kutishGacha = hozir + this.kutishMs;
    return this.pr;
  }
}

/** Stereo: ikki ko‘z viewport'lari (CSS px; three setViewport ularni pixelRatio ga o‘zi ko‘paytiradi). Toq kenglikda o‘rtadagi 1 px bo‘sh. */
export function stereoViewportlar(w, h) {
  const yarim = Math.floor(w / 2);
  return { chap: [0, 0, yarim, h], ong: [w - yarim, 0, yarim, h], aspect: yarim / h };
}

/**
 * Statik soya: har kadr chaqiriladi. Soya xaritasi faqat sahna o‘zgarganda (soyaKerak) qayta chiziladi —
 * three uni keyingi render() da bir marta chizadi va needsUpdate ni o‘zi tushiradi (VR da ikkinchi ko‘z qayta chizmaydi).
 * Qaytaradi: yangi soyaKerak qiymati.
 */
export function soyaQadam(shadowMap, soyaKerak) {
  if (!shadowMap.enabled || shadowMap.autoUpdate) return soyaKerak;
  if (soyaKerak) { shadowMap.needsUpdate = true; return false; }
  return false;
}

/**
 * Bir kadrda bir necha render (VR: ikki ko‘z) — soya xaritasi faqat birinchisida chizilsin.
 * autoUpdate = true bo‘lsa vaqtincha o‘chiriladi va bir martalik needsUpdate qo‘yiladi. Qaytaradi: tiklash funksiyasi.
 */
export function soyaBirMarta(shadowMap) {
  const asl = shadowMap.autoUpdate;
  if (shadowMap.enabled && asl) { shadowMap.autoUpdate = false; shadowMap.needsUpdate = true; }
  return () => { shadowMap.autoUpdate = asl; };
}

/** Yozuv / belgi teksturasi: mipmap, trilinear filtr, anisotropy (≤ 8, GPU chegarasida), sRGB. */
export function yozuvTeksturasi(tex, THREE, maxAniso = 1) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso || 1));
  return tex;
}

/** Kanvas teksturasi uchun piksel masshtabi: yozuvlar 2× aniqlikda, lekin eng katta tomon `chegara` dan oshmasin (iPhone 7 xotirasi). */
export function kanvasMasshtab(wPx, hPx, xohlangan = 2, chegara = 1024) {
  const k = Math.min(xohlangan, chegara / Math.max(wPx, hPx, 1));
  return Math.max(1, Math.floor(k * 100) / 100);
}

/** Bir ko‘z uchun piksel/gradus: vertikal FOV va ko‘zning fizik balandligi (px). */
export function pikselGradus(fovGrad, balandlikPx) {
  return balandlikPx / fovGrad;
}

/** Obyekt (o‘lchami m) masofadan necha piksel ko‘rinadi (perspektiva, markazda). */
export function obyektPiksel(olchamM, masofaM, fovGrad, balandlikPx) {
  const f = (balandlikPx / 2) / Math.tan((fovGrad * Math.PI) / 360);
  return (olchamM / masofaM) * f;
}

/**
 * VR stansiya masofasi: obyekt (balandlik h, kenglik w; m) ko‘rish maydonining `toldirish` ulushini egallasin.
 * Bir ko‘zning aspect'i hisobga olinadi; [min, max] oralig‘ida (juda yaqin — ko‘z charchaydi, stereo qo‘shilmaydi).
 */
export function stansiyaMasofasi({ h, w = 0 }, fovGrad, aspect = 1, toldirish = 0.55, min = 0.38, max = 1.2) {
  const t = Math.tan((fovGrad * Math.PI) / 360);
  const dh = h / (2 * t * toldirish);
  const dw = w ? w / (2 * t * aspect * toldirish) : 0;
  return Math.min(max, Math.max(min, dh, dw));
}
