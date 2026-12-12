// VR ko‘zoynak (Shinecon SC-G12 kabi) fizik geometriyasi — sof funksiyalar (DOM/THREE'siz, Node'da sinaladi).
// Bu modul ham asosiy ilovada (engine/vr.js), ham /vr-test.html sinov sahifasida ishlatiladi — konstantalar BITTA joyda.
//
// Model: telefon ekrani linzadan f mm uzoqlikda (oddiy lupa). Ekranda linza o‘qidan d mm dagi nuqta ko‘zga atan(d/f)
// burchakda ko‘rinadi, ya’ni «mm / tan» = f. Linza o‘qlari orasi = IPD (slayder), ekran markaziga nisbatan simmetrik.
// Linza buzilishi (pincushion) teskari tuzatiladi: ekran nuqtasi d da manba (buzilmagan) nuqta d·g(|d|/f) olinadi,
// g(r) = 1 + k1·r² + k2·r⁴ (Cardboard v2 nisbati: k2 = 1.62·k1).
// DIQQAT: f, R, k1 — TAXMINIY (qurilmada tasdiqlanmagan). URL bilan o‘zgartiriladi: ?vr_f=, ?vr_r=, ?vr_k1=.

export const LINZA = Object.freeze({
  f: 45,          // mm, linza fokus masofasi (taxmin)
  R: 20,          // mm, linza orqali ko‘rinadigan radius (linza diametri 40 mm)
  k1: 0.34,       // buzilish koeffitsienti (taxmin)
  k2k1: 1.62,     // k2 = 1.62 · k1 (Cardboard v2)
  rtZaxira: 1.04, // RT yarim o‘lchami zaxirasi: S = R · g(R/f) · 1.04
  byudjet: 0.015, // eng yaqin obyekt disparitet byudjeti — yarim ekran kengligining 1.5% i
  sMin: 0.04, sMax: 0.5, // UY-PATCH (QA-020): sMin 0.1 → 0.04 — Zmin ≥ 0.2 m da (4.0–7″, IPD ≤ 70.5) byudjet 1.5% dan oshmaydi
});

export const VR_STANDART = Object.freeze({ center: 'lens', stereo: 'auto', k1: LINZA.k1, mask: true, dark: true, f: LINZA.f, r: LINZA.R, ca: 0, shape: 'pillow', fill: 0.95 });
export const YOSTIQ = Object.freeze({ fill: 0.95, ichkiChet: 0.4 }); // vertikal to‘ldirish; o‘rta chiziqdan 0.4 mm zaxira

/** Ma’lum telefonlar: CSS ekran o‘lchami (kichik × katta) @ dpr → diagonal (dyuym). Qolganlari — qo‘lda. */
export const DIAGONALLAR = [
  { nom: 'iPhone 6/6s/7/8, SE (2/3-avlod)', w: 375, h: 667, dpr: 2, d: 4.7 },
  { nom: 'iPhone 6/7/8 Plus', w: 414, h: 736, dpr: 3, d: 5.5 },
  { nom: 'iPhone X/XS/11 Pro', w: 375, h: 812, dpr: 3, d: 5.8 },
  { nom: 'iPhone XR/11', w: 414, h: 896, dpr: 2, d: 6.1 },
  { nom: 'iPhone XS Max/11 Pro Max', w: 414, h: 896, dpr: 3, d: 6.5 },
  { nom: 'iPhone 12/13 mini', w: 360, h: 780, dpr: 3, d: 5.4 },
  { nom: 'iPhone 12/13/14, 12/13 Pro', w: 390, h: 844, dpr: 3, d: 6.1 },
  { nom: 'iPhone 12/13 Pro Max, 14 Plus', w: 428, h: 926, dpr: 3, d: 6.7 },
  { nom: 'iPhone 14 Pro/15/16', w: 393, h: 852, dpr: 3, d: 6.1 },
  { nom: 'iPhone 14 Pro Max/15 Plus/16 Plus', w: 430, h: 932, dpr: 3, d: 6.7 },
  { nom: 'iPhone SE (1-avlod), 5/5s', w: 320, h: 568, dpr: 2, d: 4.0 },
];
export const DIAG_STANDART = 4.7;

/** Ekran o‘lchamidan diagonal (ma’lum telefon bo‘lsa), aks holda null. */
export function diagonalTop(ekranW, ekranH, dpr) {
  const k = Math.min(ekranW, ekranH), K = Math.max(ekranW, ekranH);
  const t = DIAGONALLAR.find((x) => x.w === k && x.h === K && Math.abs(x.dpr - dpr) < 0.01);
  return t ? t.d : null;
}

/**
 * UY-PATCH (QA-021): jadvalda yo‘q telefon (Android va h.k.) — diagonal CSS o‘lchamidan taxmin qilinadi (≈155 CSS px / dyuym;
 * Android dp va iPhone pt ~150–163). 4.7″ doimiy standart 6–7″ telefonda ~27% xato berardi. Natija [4, 7.5] oralig‘ida, 0.1 ga yaxlit.
 */
export const CSS_PX_DYUYM = 155;
export function diagonalTaxmin(ekranW, ekranH) {
  const d = Math.hypot(ekranW, ekranH) / CSS_PX_DYUYM;
  return Number.isFinite(d) && d > 0 ? Math.min(7.5, Math.max(4, Math.round(d * 10) / 10)) : null;
}

/** Qurilma diagonali: ma’lum telefon → jadval; aks holda taxmin; bo‘lmasa DIAG_STANDART. (UY-PATCH, QA-021) */
export const diagonalOl = (ekranW, ekranH, dpr) => diagonalTop(ekranW, ekranH, dpr) || diagonalTaxmin(ekranW, ekranH) || DIAG_STANDART;

/** Ekranning fizik o‘lchami (mm, landshaft): Wmm — uzun tomon, Hmm — qisqa. L, S — CSS px (katta/kichik). */
export function ekranMm(diagDyuym, ekranW, ekranH) {
  const L = Math.max(ekranW, ekranH), S = Math.min(ekranW, ekranH);
  const dMm = diagDyuym * 25.4;
  const h = Math.hypot(L, S);
  return { Wmm: (dMm * L) / h, Hmm: (dMm * S) / h, L, S };
}

/** CSS piksel / mm (landshaft eni bo‘yicha). */
export const ppmCss = (enCss, Wmm) => enCss / Wmm;

/** Linza o‘qlari: ekran chap chetidan mm. */
export function linzaOqlari(Wmm, ipdMm) {
  return { chap: Wmm / 2 - ipdMm / 2, ong: Wmm / 2 + ipdMm / 2 };
}

/**
 * Principal point siljishi (har ko‘zning o‘z yarmi ichidagi NDC): chap ko‘z uchun (Wmm/2 − IPD/2 − Wmm/4) / (Wmm/4).
 * Manfiy — chapga (tashqariga). O‘ng ko‘z — teskari ishora.
 */
export function ndcShift(Wmm, ipdMm) {
  const chap = (Wmm / 2 - ipdMm / 2 - Wmm / 4) / (Wmm / 4);
  return { chap, ong: -chap };
}

/** Ekrandagi disparitet (mm, cheksizlikka nisbatan): f · (s · IPD_m) / Z_m. */
export const disparitetMm = (f, s, ipdM, zM) => (f * s * ipdM) / zM;

/** Disparitet — yarim ekran kengligiga nisbatan foiz. */
export const disparitetFoiz = (dMm, Wmm) => (dMm / (Wmm / 2)) * 100;

/** Avtomatik stereo kuchi: eng yaqin obyekt (Zmin) disparitet byudjetiga (yarim kenglikning 1.5%) sig‘sin. */
export function sAuto(Wmm, zMinM, f, ipdM, o = LINZA) {
  const s = (o.byudjet * (Wmm / 2) * zMinM) / (f * ipdM);
  return Math.min(o.sMax, Math.max(o.sMin, s));
}

/** Buzilish funksiyasi g(r) = 1 + k1·r² + k2·r⁴ (r = masofa / f). Markazda 1, r bo‘yicha monoton o‘sadi (k1, k2 ≥ 0). */
export const gBuzilish = (r, k1, k2 = LINZA.k2k1 * k1) => 1 + k1 * r * r + k2 * r * r * r * r;

/** Teskari: ekran radiusi d (mm) — d · g(d/f) = u bo‘ladigan d (Nyuton usuli). DOM belgilarni joylash uchun. */
export function buzilishTeskari(u, f, k1, k2 = LINZA.k2k1 * k1) {
  if (!(u > 0) || (!k1 && !k2)) return u;
  let d = u;
  for (let i = 0; i < 12; i++) {
    const r = d / f;
    const F = d * gBuzilish(r, k1, k2) - u;
    const dF = 1 + 3 * k1 * r * r + 5 * k2 * r * r * r * r; // d/dd [d·g(d/f)]
    const yangi = d - F / dF;
    if (Math.abs(yangi - d) < 1e-6) return yangi;
    d = yangi;
  }
  return d;
}

/** RT (har ko‘z, kvadrat) yarim o‘lchami (mm, buzilmagan fazoda): S = R · g(R/f) · 1.04. */
export const rtYarim = (R, f, k1, k2 = LINZA.k2k1 * k1, zaxira = LINZA.rtZaxira) => R * gBuzilish(R / f, k1, k2) * zaxira;

/** RT o‘lchami (px): 2 · S · ppm · pr · masshtab, [128, 1024]. */
export function rtOlcham(S, ppm, pr, masshtab = 1) {
  return Math.max(128, Math.min(1024, Math.round(2 * S * ppm * pr * masshtab)));
}

/**
 * «Yostiq» shakli (Oculus uslubidagi stereo video kabi): har ko‘z butun yarim ekranni to‘ldiradi, chetlari ichkariga egilgan,
 * burchaklari qora. mm da, linza o‘qiga nisbatan:
 *   Vv — vertikal yarim balandlik (fill · Hmm/2), Vo — o‘qdan tashqi chetgacha, Vi — o‘qdan o‘rta chiziqgacha − 0.4 mm;
 *   manba (buzilmagan) chegaralari: S = V · g(V/f) — Sy, So, Si. Frustum nosimmetrik: chap ko‘z [−So, +Si], o‘ng [−Si, +So].
 * axisMm — shu ko‘z linza o‘qi o‘z yarmining TASHQI chetidan (mm). yarimEn — yarim ekran eni (mm), balandlik — ekran balandligi (mm).
 */
export function yostiqChegaralar({ yarimEn, balandlik, axisMm, f, k1, k2 = LINZA.k2k1 * k1, fill = YOSTIQ.fill, ichkiChet = YOSTIQ.ichkiChet }) {
  const Vv = (fill * balandlik) / 2;
  const Vo = axisMm;
  const Vi = Math.max(0, yarimEn - axisMm - ichkiChet);
  const S = (V) => V * gBuzilish(V / f, k1, k2);
  return { Vv, Vo, Vi, Sy: S(Vv), So: S(Vo), Si: S(Vi) };
}

/** Yostiq RT o‘lchami (px): eni (So + Si), bo‘yi 2·Sy — mm × ppm × dpr × res, ≤ chegara (markazda texel = ekran pikseli). */
export function yostiqRt(c, ppm, dpr, res = 1, chegara = 2048) {
  const k = ppm * dpr * res;
  return { w: Math.max(64, Math.min(chegara, Math.ceil((c.So + c.Si) * k))), h: Math.max(64, Math.min(chegara, Math.ceil(2 * c.Sy * k))) };
}

/** Ekran nuqtasi (o‘qdan dx, dy mm) yostiq ichidami: manba d·g(|d|/f) chegaralar ichida (chap ko‘z: x ∈ [−So, Si]). zaxira — ichkariga ulush. */
export function yostiqIchida(dx, dy, c, f, k1, k2 = LINZA.k2k1 * k1, tashqiManfiy = true, zaxira = 0) {
  const g = gBuzilish(Math.hypot(dx, dy) / f, k1, k2);
  const mx = dx * g, my = dy * g, q = 1 - zaxira;
  const [x0, x1] = tashqiManfiy ? [-c.So, c.Si] : [-c.Si, c.So];
  return mx >= x0 * q && mx <= x1 * q && Math.abs(my) <= c.Sy * q;
}

/**
 * Kerakli RT o‘lchami (px): markazda (g ≈ 1) RT texeli = ekran fizik pikseli → ⌈2 · S · ppm_css · dpr · res⌉.
 * res — ?vr_res (0.5…1.5) yoki FPS bo‘yicha moslashuv (0.75 gacha). Yuqori chegara — GPU tekstura chegarasi (≤ 2048).
 */
export function rtKerakli(S, ppm, dpr, res = 1, chegara = 2048) {
  return Math.max(128, Math.min(chegara, Math.ceil(2 * S * ppm * dpr * res)));
}

/**
 * To‘g‘ridan-to‘g‘ri (RT siz) yo‘l uchun ko‘z frustumi (tan birliklarida), principal point linza o‘qida:
 * hw, vh — ko‘z viewport'i (CSS px), ndc — principal point (o‘z yarmidagi NDC x), ppm — CSS px/mm, f — mm.
 */
export function kozFrustum(hw, vh, ndc, ppm, f) {
  const xp = (hw / 2) * (1 + ndc); // principal point, ko‘z viewport'i chap chetidan (px)
  const k = 1 / (ppm * f);         // px → tan
  return { chap: -xp * k, ong: (hw - xp) * k, tepa: (vh / 2) * k, past: -(vh / 2) * k, xp };
}

/** Frustumda principal point'ning NDC x qiymati (tekshiruv uchun): −(o‘ng + chap)/(o‘ng − chap). */
export const frustumMarkazNdc = (fr) => -(fr.ong + fr.chap) / (fr.ong - fr.chap);

/** URL va saqlangan sozlamalardan VR parametrlari. Noto‘g‘ri qiymatlar — standart. */
export function vrParametrlar(qs = '', saqlangan = {}) {
  const p = new URLSearchParams(qs);
  const son = (k, min, max) => { const v = parseFloat(p.get(k)); return Number.isFinite(v) && v >= min && v <= max ? v : null; };
  const bool = (k) => (p.has(k) ? p.get(k) !== '0' : null);
  const center = p.get('vr_center') === 'half' ? 'half' : p.get('vr_center') === 'lens' ? 'lens' : VR_STANDART.center;
  let stereo = VR_STANDART.stereo;
  const sq = p.get('vr_stereo');
  if (sq === 'auto') stereo = 'auto';
  else if (sq != null && son('vr_stereo', 0, 1) != null) stereo = son('vr_stereo', 0, 1);
  else if (saqlangan.stereo != null) stereo = saqlangan.stereo === 'auto' ? 'auto' : Math.min(1, Math.max(0, +saqlangan.stereo || 0));
  return {
    center, stereo,
    k1: son('vr_k1', 0, 0.6) ?? VR_STANDART.k1,
    mask: bool('vr_mask') ?? VR_STANDART.mask,
    dark: bool('vr_dark') ?? VR_STANDART.dark,
    f: son('vr_f', 20, 80) ?? VR_STANDART.f,
    r: son('vr_r', 8, 40) ?? VR_STANDART.r,
    ca: son('vr_ca', 0, 1) ?? VR_STANDART.ca,
    res: son('vr_res', 0.5, 1.5),
    shape: p.get('vr_shape') === 'circle' ? 'circle' : VR_STANDART.shape, // pillow (standart) | circle (eski doira)
    fill: son('vr_fill', 0.7, 1) ?? VR_STANDART.fill, // null — standart (1.0; WebGL1 da FPS yetsa 1.25 gacha)
    fpsNazorat: bool('vr_fps') ?? true, // ?vr_fps=0 — FPS < 30 da buzilishni avtomatik o‘chirmaslik (sinov / A-B uchun)
  };
}
