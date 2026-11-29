// 3D sifat darajalari (unumdorlik). Sahifa manzili: ?quality=past|orta|yuqori, ?pr=1|1.5|2 (piksel zichligi),
// ?aa=0 (antialias o‘chirilsin), ?exp=0.9 (ACES exposure — A/B uchun), ?merge=0|1 (statik mesh birlashtirish), ?debug=1 (FPS/draw call paneli), ?debug=2 (+ jonli o‘chirib ko‘rish tugmalari).
// Standart daraja qurilma turiga qarab tanlanadi (teginish ko‘rsatkichi, hover yo‘qligi, mobil brauzer belgisi), ekran kengligiga emas.
//
// yuqori — kompyuter 3D: 2 ta yo‘nalishli soya (PCFSoft), yongan lampaning kub soyasi, har kadrda yangilanadi; pr 2.
// orta   — 2 ta yo‘nalishli soya (1024², PCFSoft), faqat sahna o‘zgarganda qayta chiziladi; lampa o‘rniga yorug‘lik dog‘i (glow).
// past   — telefon va VR (iPhone 7 sinfi uchun standart): bitta soyali yorug‘lik (1024², PCF), statik — bir marta chiziladi;
//          glow, statik birlashtirish.
// Hammasida: MSAA (antialias — iOS tile-based GPU da arzon), arzon kontakt soyalar (ob‘ektlar ostidagi yumshoq dog‘),
// moslashuvchan pixelRatio (pr — boshlang‘ich, prMin…prMax — kadr vaqtiga qarab; engine/render-sozlama.js).
// Postprocessing (FXAA/SMAA/sharpen) ataylab yo‘q — iPhone 7 uchun qimmat.

export const SIFAT = {
  yuqori: { nom: 'yuqori', soya: true, soyaXarita: null, soyaStatik: false, soyaTur: 'pcfsoft', soyaNurlar: 2, lampaSoya: true, glow: false, birlash: false, pr: 2, prMin: 1, prMax: 2 },
  orta: { nom: 'orta', soya: true, soyaXarita: 1024, soyaStatik: true, soyaTur: 'pcfsoft', soyaNurlar: 2, lampaSoya: false, glow: true, birlash: true, pr: 1.5, prMin: 1, prMax: 2 },
  past: { nom: 'past', soya: true, soyaXarita: 1024, soyaStatik: true, soyaTur: 'pcf', soyaNurlar: 1, lampaSoya: false, glow: true, birlash: true, pr: 1.5, prMin: 1, prMax: 2 },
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
  // Eski iPhone (iPhone 7 va h.k.): avtomatik 'past' (pixelRatio 1.5 dan moslashuvchan, MSAA, statik soya).
  // Avval bu yerda pixelRatio 1 + antialias yo‘q majburlangan edi — VR da har ko‘z 333×375 piksel, xira tasvirning asosiy sababi.
  // Qo‘lda berilgan ?quality= / ?pr= / ?aa= baribir ustun.
  // VR (?rejim=vr): standart 'orta' (fix/vr-tiniq-menyu: 'past' standart emas — VR tiniqligi pixelRatio/RT dan, FPS bo‘yicha
  // moslashuv engine/vr.js da). Qo‘lda ?quality=past baribir ishlaydi.
  const vr = !SIFAT[nom] && p.get('rejim') === 'vr';
  const eski = !SIFAT[nom] && !vr ? eskiIphone(muhit) : { eski: false };
  if (eski.eski) { nom = 'past'; sabab = `avto: eski iPhone (${eski.belgi})`; }
  if (vr) { nom = 'orta'; sabab = 'VR rejimi'; }
  if (!SIFAT[nom]) {
    const q = qurilmaniAniqla();
    nom = q.tel ? 'past' : 'yuqori';
    sabab = `avto: ${q.belgi}`;
  }
  const s = { ...SIFAT[nom], sabab, eski: eski.eski };
  const pr = parseFloat(p.get('pr'));
  const qolda = pr >= 0.5 && pr <= 3;
  if (qolda) s.pr = pr;
  // Moslashuvchan pixelRatio: daraja yoki pr qo‘lda berilsa — o‘chadi (o‘lchov va sinov uchun aniq qiymat)
  s.adaptiv = !qolda && !p.has('quality');
  s.aa = p.has('aa') ? p.get('aa') !== '0' : true;
  if (p.has('merge')) s.birlash = p.get('merge') !== '0';
  const exp = parseFloat(p.get('exp'));
  s.exp = exp >= 0.3 && exp <= 2.5 ? exp : null;
  s.debugDaraja = parseInt(p.get('debug'), 10) || 0; // 1 — ko‘rsatkichlar, 2 — jonli o‘chirib ko‘rish tugmalari ham
  s.debug = s.debugDaraja > 0;
  return s;
}
