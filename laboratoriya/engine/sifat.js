// 3D sifat darajalari (unumdorlik). Sahifa manzili: ?quality=past|orta|yuqori, ?pr=1|1.5|2 (piksel zichligi),
// ?aa=0 (antialias o‘chirilsin), ?merge=0|1 (statik mesh birlashtirish), ?debug=1 (FPS/draw call paneli), ?debug=2 (+ jonli o‘chirib ko‘rish tugmalari).
// Standart daraja qurilma turiga qarab tanlanadi (teginish ko‘rsatkichi, hover yo‘qligi, mobil brauzer belgisi), ekran kengligiga emas.
//
// yuqori — kompyuter 3D, avvalgidek: 2 ta yo‘nalishli soya, yongan lampaning kub soyasi, har kadrda yangilanadi.
// orta   — 2 ta yo‘nalishli soya (1024²), faqat sahna o‘zgarganda qayta chiziladi; lampa kub soyasi yo‘q.
// past   — dinamik soya yo‘q (VR, yurish, telefon); lampa o‘rniga yorug‘lik dog‘i (glow).

export const SIFAT = {
  yuqori: { nom: 'yuqori', soya: true, soyaXarita: null, soyaStatik: false, lampaSoya: true, glow: false, birlash: false, pr: 2 },
  orta: { nom: 'orta', soya: true, soyaXarita: 1024, soyaStatik: true, lampaSoya: false, glow: true, birlash: true, pr: 1.5 },
  past: { nom: 'past', soya: false, soyaXarita: 0, soyaStatik: false, lampaSoya: false, glow: true, birlash: true, pr: 1.5 },
};

const ALIAS = { low: 'past', medium: 'orta', mid: 'orta', high: 'yuqori', 'o‘rta': 'orta' };

/** Telefon/planshetmi? Bir nechta belgi bo‘yicha (bittasi noto‘g‘ri chiqsa ham ishlashi uchun). Qaytaradi: { tel, belgi } */
export function qurilmaniAniqla() {
  const b = {};
  try { b.coarse = matchMedia('(pointer: coarse)').matches; } catch (e) { b.coarse = false; }
  try { b.hoverYoq = matchMedia('(hover: none)').matches; } catch (e) { b.hoverYoq = false; }
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  b.touch = nav.maxTouchPoints || 0;
  b.mobil = !!(nav.userAgentData && nav.userAgentData.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '');
  // iPadOS Safari o‘zini Mac deb tanishtiradi, lekin bir nechta teginish nuqtasi bor
  b.ipad = /Macintosh/i.test(nav.userAgent || '') && b.touch > 1;
  const tel = b.coarse || b.hoverYoq || b.mobil || b.ipad;
  return { tel, belgi: `coarse=${+b.coarse} hover:none=${+b.hoverYoq} touch=${b.touch} mobil=${+b.mobil}${b.ipad ? ' ipad' : ''}` };
}

/** UA dan iOS versiyasi [katta, kichik] (iPhone/iPad/iPod; iOS'dagi Chrome ham WebKit — UA'da «iPhone OS 15_8»). iOS bo‘lmasa — null. */
export function iosVersiya(ua) {
  const m = /(?:iPhone|iPad|iPod)[^)]*? OS (\d+)[_.](\d+)/.exec(ua || '');
  return m ? [+m[1], +m[2]] : null;
}

/**
 * Eski iPhone (6s/7/8/SE sinfi) taxmini — modelni aniq bilib bo‘lmaydi. Belgilar: iOS ≤ 15 (iPhone 7 uchun oxirgisi 15.8)
 * yoki kichik ekran 375×667 / 320×568 va devicePixelRatio ≤ 2.
 */
export function eskiIphone({ ua = '', ekranW = 0, ekranH = 0, dpr = 1 } = {}) {
  const v = iosVersiya(ua);
  if (!v) return { eski: false, belgi: '' };
  const kichik = ekranW > 0 && Math.min(ekranW, ekranH) <= 375 && Math.max(ekranW, ekranH) <= 667 && dpr <= 2;
  return { eski: v[0] <= 15 || kichik, belgi: `iOS ${v[0]}.${v[1]}, ${ekranW}×${ekranH}@${dpr}` };
}

function joriyMuhit() {
  return {
    ua: typeof navigator !== 'undefined' ? navigator.userAgent || '' : '',
    ekranW: typeof screen !== 'undefined' ? screen.width || 0 : 0,
    ekranH: typeof screen !== 'undefined' ? screen.height || 0 : 0,
    dpr: typeof devicePixelRatio !== 'undefined' ? devicePixelRatio || 1 : 1,
  };
}

export function sifatAniqla(qs = (typeof location !== 'undefined' ? location.search : ''), muhit = joriyMuhit()) {
  const p = new URLSearchParams(qs);
  let nom = (p.get('quality') || '').toLowerCase();
  nom = ALIAS[nom] || nom;
  let sabab = 'qo‘lda (?quality)';
  // Eski iPhone (iPhone 7 va h.k.): avtomatik eng yengil daraja — pixelRatio 1, antialias yo‘q, soya yo‘q.
  // Qo‘lda berilgan ?quality= / ?pr= / ?aa= baribir ustun.
  const eski = !SIFAT[nom] ? eskiIphone(muhit) : { eski: false };
  if (eski.eski) { nom = 'past'; sabab = `avto: eski iPhone (${eski.belgi})`; }
  if (!SIFAT[nom] && p.get('rejim') === 'vr') { nom = 'past'; sabab = 'VR rejimi'; } // VR — har doim yengil daraja
  if (!SIFAT[nom]) {
    const q = qurilmaniAniqla();
    nom = q.tel ? 'past' : 'yuqori';
    sabab = `avto: ${q.belgi}`;
  }
  const s = { ...SIFAT[nom], sabab, eski: eski.eski };
  if (eski.eski) s.pr = 1;
  const pr = parseFloat(p.get('pr'));
  if (pr >= 0.5 && pr <= 3) s.pr = pr;
  s.aa = p.has('aa') ? p.get('aa') !== '0' : !eski.eski;
  if (p.has('merge')) s.birlash = p.get('merge') !== '0';
  s.debugDaraja = parseInt(p.get('debug'), 10) || 0; // 1 — ko‘rsatkichlar, 2 — jonli o‘chirib ko‘rish tugmalari ham
  s.debug = s.debugDaraja > 0;
  return s;
}
