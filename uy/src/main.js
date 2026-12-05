// «Uy» sahifasi (/uy/): zal + sxema xonalari. Bitta yig‘ilgan fayl (uy/uy.min.js) — laboratoriyadan import YO‘Q,
// kerakli kod uy/vendor/lab-v1 nusxasidan. Bir vaqtda bitta xona (RoomLoader), progress — localStorage (ProgressStore).
import { ORNATILGAN as MOSLIK } from '../vendor/lab-v1/engine/moslik.js'; // birinchi: iOS 15 polyfill'lari three'dan oldin
import { View3D, webglBormi } from '../vendor/lab-v1/engine/view3d.js';
import { VRRejim } from '../vendor/lab-v1/engine/vr.js';
import { Lab } from '../vendor/lab-v1/engine/state.js';
import { t, tx, lugatQosh, i18nBoshlash, tilniKuzat } from '../vendor/lab-v1/engine/i18n.js';
import { UY_MATNLAR } from './matnlar.js';
import { uyXatolari, xonaOl, eshikHolati, keyingiXona, umumiyProgress } from './uy-reja.js';
import { XONA_TURLARI } from './xona-turlari.js';
import { ProgressStore, PROGRESS_KALIT } from './progress.js';
import { mahalliyXotira, seansXotira } from './xotira.js';
import { RoomLoader } from './xona-yuklash.js';
import { eshiklar, panelSatrlari } from './zal.js';
import { Ovoz } from './ovoz.js';
import { gsapYukla, gsapQadam, tweenlarSoni, gsapTayyor } from './animatsiya.js';
import { layoutOl } from './rooms/layout.js';
import { layoutOpsiyalar, sxemaLayout, uySifat } from './rooms/sahna.js';
import { Yurish } from './rooms/yurish.js';
import { Topshiriq } from './rooms/topshiriq.js';
import { Sozlamalar } from './sozlamalar.js';
import { SIFAT } from '../vendor/lab-v1/engine/sifat.js';
import * as THREE from 'three';
import { Panellar } from './ui/PanelRenderer.js';
import { Modal } from './ui/Modal.js';
import { SessionManager, seansNatija } from './sessiya/SessionManager.js';
import { markazlashSpec, chiqishSpec, natijaSpec, davomSpec, tanaffusSpec, ustaSpec } from './sessiya/modallar.js';
import { Markaz, markazSahna } from './markaz/Markaz.js';
import { yulduz } from './markaz/natijalar.js';

lugatQosh(UY_MATNLAR);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const YORIQ_KALIT = 'uy:yoriqnoma:v1';
const vaqtMatn = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const json = async (url) => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

let uy, sxemaIdlar, loader, progress, ovoz, sozlama, sessiya, nazariyaNamuna;
// v3: sessiya davomida BITTA WebGL renderer (xona almashganda kontekst qayta yaratilmaydi)
let ortaqR = null;
const renderer = () => ortaqR || (ortaqR = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
const sxemalar = new Map(); // id → JSON (kechiktirib, kerak bo‘lganda yuklanadi)
let vrKorinsin = new URLSearchParams(location.search).get('rejim') === 'vr';
void MOSLIK;

/** Laboratoriya sahifasidagi kabi xato parametrlarini o‘qiladigan matnga aylantirish. */
function parametr(lab, p) {
  const res = {};
  for (const [k, v] of Object.entries(p || {})) {
    if (v && typeof v === 'object') {
      if (v.k) res[k] = lab.klemmaNomi(v.k);
      else if (v.kl) res[k] = v.kl.map((x) => lab.klemmaNomi(x)).join(', ');
      else if (v.sl) res[k] = v.sl.map((x) => lab.simNomi(x)).join('; ');
      else if (v.tx) res[k] = tx(v.tx);
      else if (v.st) res[k] = t(`st.${v.st}`);
      else if (v.stl) res[k] = v.stl.length ? v.stl.map((x) => t(`st.${x}`)).join(', ') : '—';
    } else res[k] = v;
  }
  return res;
}

// ---------- parda (qorayish + yuklash belgisi; VR da ikkala ko‘z markazida) ----------
const parda = {
  // v3: xonalar orasida GSAP fade 0.4 s (GSAP yuklanmagan bo‘lsa — CSS)
  qora(on) {
    const el = $('parda'), g = gsapTayyor();
    el.classList.toggle('on', on);
    if (g) { g.killTweensOf(el); g.to(el, { opacity: on ? 1 : 0, duration: 0.4, ease: 'power1.inOut' }); }
  },
  yuklanmoqda(m) {
    const p = $('parda');
    p.classList.toggle('yuk', !!m);
    p.querySelectorAll('span').forEach((s) => { s.textContent = m || ''; });
  },
};

function toast(matn, daraja = 'info') {
  const el = $('uy-toast');
  el.textContent = matn;
  el.dataset.daraja = daraja;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 4200);
}

/** Xabar: VR faol bo‘lsa — VR ichida (ikkala ko‘zda), aks holda sahifada. */
function xabar(matn, daraja = 'info') {
  const vr = loader?.joriy?.vr;
  if (vr?.faol) vr.xabar(matn, 5000); else toast(matn, daraja);
}

// ---------- boshqa tab o‘zgartirdi (QA-001): panel, eshiklar va markaz kartalari qayta chiziladi ----------
function tashqiOzgarish() {
  panelYangila();
  const j = loader?.joriy;
  if (!j) return;
  for (const e of eshiklar(uy, j.xona.id, progress.get(), { t, tx })) j.v?.eshikYangila(e.to, { holat: e.holat, izoh: e.izoh, matn: e.matn });
  j.markaz?.yangila();
}

// ---------- WebGL kontekst yo‘qolishi / tiklanishi (QA-031) ----------
// view3d.js (VR YADRO, o‘zgartirilmaydi) yo‘qolishda preventDefault qiladi, kadrni to‘xtatadi (`kontekstYoq`) va xabar chiqaradi, lekin
// `webglcontextrestored` ni tinglamaydi — kontekst qaytsa ham sahifa muzlab qolardi. Bu yerda: ~5 s tiklanishni kutamiz, tiklansa chizishni
// davom ettiramiz va xabarni olib tashlaymiz; tiklanmasa — aniq xabar va «Qayta yuklash» tugmasi.
const KONTEKST_KUTISH_MS = 5000;
function kontekstKuzat(v) {
  let tm = null;
  const xabarEl = () => v.root.querySelector('.v3d-kontekst');
  const yoqotildi = () => {
    if (v.yoqotildi) return; // xona almashtirilganda ataylab yo‘qotish — xato emas
    const el = xabarEl();
    if (el) el.textContent = t('uy.kontekst_tiklanmoqda');
    clearTimeout(tm);
    tm = setTimeout(() => {
      if (!v.kontekstYoq || v.yoqotildi) return;
      let e = xabarEl();
      if (!e) { e = document.createElement('div'); e.className = 'stage-xabar v3d-kontekst'; v.root.querySelector('.v3d')?.appendChild(e); }
      e.textContent = `${t('uy.kontekst_yoq')} `;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn yashil'; b.textContent = t('uy.qayta_yuklash');
      b.addEventListener('click', () => location.reload());
      e.appendChild(b);
    }, KONTEKST_KUTISH_MS);
  };
  const tiklandi = () => {
    if (v.yoqotildi) return;
    clearTimeout(tm);
    xabarEl()?.remove();
    v.kontekstYoq = false; // chizish davom etadi (three.js GL holatini o‘zi qayta quradi)
    v.soyaKerak = true; // statik soya xaritasi yangidan chiziladi
    v.olcham();
  };
  v.canvas.addEventListener('webglcontextlost', yoqotildi);
  v.canvas.addEventListener('webglcontextrestored', tiklandi);
  return () => { clearTimeout(tm); v.canvas.removeEventListener('webglcontextlost', yoqotildi); v.canvas.removeEventListener('webglcontextrestored', tiklandi); };
}

// ---------- xotira ogohlantirishi (QA-003) ----------
function saqlashOgohi(h, xabarBer = false) {
  const el = $('uy-saqlash');
  if (!el) return;
  el.hidden = h.doimiy;
  if (!h.doimiy) el.textContent = t(h.sabab === 'toldi' ? 'uy.saqlash_toldi' : 'uy.saqlash_yopiq');
  if (xabarBer) xabar(h.doimiy ? t('uy.saqlash_tiklandi') : t(h.sabab === 'toldi' ? 'uy.saqlash_toldi' : 'uy.saqlash_yopiq'), h.doimiy ? 'info' : 'ogoh'); // bir marta: holat o‘zgarganda
}

// ---------- yuqori panel ----------
function panelYangila() {
  const p = progress.get();
  const u = umumiyProgress(uy, p);
  $('uy-progress').textContent = `${t('uy.progress', { a: u.tugagan, b: u.jami })} · ${t('uy.ball', { b: u.ball })}`;
  const j = loader?.joriy;
  $('uy-xona').textContent = j ? tx(j.xona.title) || j.xona.id : '';
  $('b-zal').disabled = !j || j.xona.id === uy.start;
  $('b-ovoz').textContent = t(ovoz.yoqilgan ? 'uy.ovoz_on' : 'uy.ovoz_off');
  $('b-ovoz').setAttribute('aria-pressed', String(ovoz.yoqilgan));
  const sxemami = j && XONA_TURLARI[j.xona.type].tugash;
  $('xona-panel').hidden = !sxemami;
  $('zal-panel').hidden = !!sxemami;
  if (sxemami) $('xona-topshiriq').textContent = tx(j.lab.sxema.topshiriq);
}

// ---------- grafika sifati: qo‘lda tanlov (sozlama) va avto pasaytirish (3 s o‘rtacha FPS < 24) ----------
const QS = new URLSearchParams(location.search);
const SIFAT_KALIT = 'uy:sifat:v1'; // qo‘lda tanlangan daraja (localStorage)
const SIFAT_AVTO = 'uy:sifat:avto'; // avto pasaytirilgan daraja (sessionStorage — shu seans)
const PAST_DARAJA = { yuqori: 'orta', orta: 'past' };
// QA-003: `localStorage` / `sessionStorage` nomiga murojaatning o‘zi istisno tashlashi mumkin — xavfsiz o‘ramlar (uy/src/xotira.js)
const LS = mahalliyXotira(), SS = seansXotira();
const oqi = (st, k) => { try { return st.getItem(k); } catch (e) { return null; } };
const yoz = (st, k, v) => { try { if (v == null) st.removeItem(k); else st.setItem(k, v); } catch (e) { /* e’tiborsiz */ } };
/** ?quality= bo‘lsa — o‘sha (lab qoidasi); aks holda qo‘lda tanlov → avto pasaytirilgan → qurilma bo‘yicha. */
function sifatQoy(s) {
  if (QS.has('quality')) return s;
  const nom = oqi(LS, SIFAT_KALIT) || oqi(SS, SIFAT_AVTO);
  if (!SIFAT[nom] || nom === s.nom) return s;
  return { ...s, ...SIFAT[nom], nom, sabab: oqi(LS, SIFAT_KALIT) ? 'qo‘lda (Sozlamalar)' : 'avto: FPS < 24' };
}
const fpsK = { t0: 0, n: 0, boshlandi: 0 };
const avtoSifat = !QS.has('quality') && QS.get('avtosifat') !== '0';
function fpsKuzat(now) {
  if (!avtoSifat || loader?.band || now - fpsK.boshlandi < 2500) return; // yuklanish silkinishi hisobga olinmaydi
  if (!fpsK.t0) { fpsK.t0 = now; fpsK.n = 0; return; }
  fpsK.n++;
  if (now - fpsK.t0 < 3000) return;
  const fps = (fpsK.n * 1000) / (now - fpsK.t0);
  fpsK.t0 = now; fpsK.n = 0;
  const j = loader?.joriy;
  const keyingi = j && PAST_DARAJA[j.v.sifat.nom];
  if (fps >= 24 || !keyingi || oqi(LS, SIFAT_KALIT)) return; // qo‘lda tanlangan bo‘lsa — tegilmaydi
  yoz(SS, SIFAT_AVTO, keyingi);
  fpsK.boshlandi = Infinity;
  xabar(t('uy.sifat_pasaydi', { q: keyingi }));
  loader.yukla(j.id, t('uy.yuklanmoqda')).catch((e) => console.error(e));
}

// ---------- eshiklar ----------
function eshikka(to) {
  const p = progress.get();
  const h = eshikHolati(uy, to, p);
  const x = xonaOl(uy, to);
  if (!x) return;
  if (XONA_TURLARI[x.type].kirilmaydi) return; // «Tez orada» kartasi
  if (!XONA_TURLARI[x.type].zal && h.holat === 'yopiq') {
    ovoz.ijro('xato');
    xabar(t('uy.yopiq_xabar', { x: tx(x.title) || to, k: h.kerak.map((k) => tx(xonaOl(uy, k)?.title) || k).join(', ') }), 'ogoh');
    return;
  }
  ovoz.ijro('eshik');
  $('dlg-tugadi').close?.();
  $('dlg-tugadi').removeAttribute('open');
  loader.yukla(to, t('uy.yuklanmoqda')).catch((e) => { console.error(e); toast(t('uy.xato_yuklash'), 'xato'); });
}

// ---------- xona tugadi ----------
function xonaTugadi(j) {
  const lab = j.lab;
  const n = { ball: lab.ballHisob(), vaqt: lab.vaqt(), xato: lab.ball.xato, yonalish: lab.sxema.yonalish, maslahat: lab.ball.maslahat || 0, rejim: sozlama.get().rejim };
  progress.xonaTugadi(j.xona.id, n);
  sessiya?.xonaTugadi({ id: j.xona.id, xato: n.xato, yulduz: yulduz(n.ball) });
  ovoz.ijro('tugadi');
  // Shu xonadagi eshiklar holati (keyingi xona ochildi)
  for (const e of eshiklar(uy, j.xona.id, progress.get(), { t, tx })) j.v.eshikYangila(e.to, { holat: e.holat, izoh: e.izoh, matn: e.matn });
  panelYangila();
  const keyingi = keyingiXona(uy, j.xona.id);
  j.top?.eshikNurla([keyingi, uy.start].filter(Boolean)); // v2: keyingi xona va zal eshigi nurlanadi
  const u = umumiyProgress(uy, progress.get());
  const tafsilot = `${t('uy.tugadi_matn', { b: n.ball, x: n.xato, v: vaqtMatn(n.vaqt) })}${u.tugagan === u.jami ? ` — ${t('uy.hammasi', { b: u.ball })}` : ''}`;
  if (j.vr.faol) {
    j.vr.xabar(`${t('uy.tugadi_sarlavha')} ${tafsilot}`, 9000);
    j.vr.menyuOch(keyingi ? ['keyingi', 'zalga', 'qol'] : ['zalga', 'qol']);
    return;
  }
  $('tugadi-matn').textContent = tafsilot; // sarlavha dialogning o‘zida (h2)
  $('b-keyingi').hidden = !keyingi;
  $('b-keyingi').dataset.to = keyingi || '';
  const d = $('dlg-tugadi');
  if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
}

// ---------- xona quruvchi (RoomLoader) ----------
async function xonaQur(id, { vrHolat }) {
  const xona = xonaOl(uy, id);
  const tur = XONA_TURLARI[xona.type];
  if (xona.type === 'scheme' && !sxemalar.has(xona.scheme)) sxemalar.set(xona.scheme, await json(`schemes/${xona.scheme}.json`));
  const p = progress.get();
  const esh = eshiklar(uy, id, p, { t, tx });
  // Nusxa: eshik stansiyalari nomlari VR chiplari uchun ("vr".nomlar) — asl sxema o‘zgarmaydi
  const asl = tur.sxema(xona, { sxemalar });
  // v2: sxema xonasida VR boshlang‘ich nuqtasi — umumiy ko‘rinish (S1, kirish), shitga teleport emas
  const sxema = { ...asl, vr: { ...(asl.vr || {}), ...(xona.type === 'hall' ? {} : { boshlangich: '' }), nomlar: { ...(asl.vr?.nomlar || {}), ...(tur.zal ? {} : Object.fromEntries(esh.map((e) => [`eshik:${e.to}`, e.matn]))) } } }; // QA-040: markazda 3D eshik stansiyasi yo‘q — nomlari berilmaydi (konsolda 21 ta «noma’lum stansiya» ogohlantirishi)
  const lab = new Lab(sxema);
  // Tugatilgan xonaga qayta kirish — toza boshlanadi
  if (tur.tugash && p.xonalar[id]?.tugadi && lab.ball.tugadi) lab.qayta();
  // v2: sxema xonasi — layout bo‘yicha RoomBuilder xonasi (rooms/); zal — avvalgidek
  const zal = !!tur.zal;
  const L = zal ? null : sxemaLayout(layoutOl(xona.layout), sxema);
  const j = { id, xona, lab, L, tugadi: false };
  const root = document.createElement('div');
  root.className = 'stage';
  $('ws').appendChild(root);
  const v = new View3D(root, lab, {
    eshiklar: xona.type === 'markaz' ? [] : esh, // markazda eshik o‘rniga kartalar va gologramma
    eshikDevorlar: xona.type === 'hall' ? ['orqa', 'ong', 'chap'] : ['ong'],
    eshikBosildi: eshikka,
    panel: xona.type === 'hall' ? panelSatrlari(uy, p, { t }) : null,
    ...(xona.type === 'markaz' ? { sahna: markazSahna } : {}),
    renderer: renderer(),
    ...(L ? layoutOpsiyalar(L, { hudMatn: () => ({ sarlavha: tx(lab.sxema.topshiriq) }) }) : {}),
    sifat: (s) => sifatQoy(L || xona.type === 'markaz' ? uySifat(s) : s),
    kadrOldi: (dt, now) => { gsapQadam(now / 1000); j.yur?.kadr(dt, now); j.modal?.kadr(); j.panellar?.kadr(); fpsKuzat(now); },
    uyBosildi: (u) => { if (j.panellar?.uyBosildi(u)) return; if (j.markaz?.uyBosildi(u)) return; if (!j.yur?.bosildi(u.id)) j.top?.bosildi(u.id); },
    yoqotishda: () => { j.yur?.yoqot(); j.top?.yoqot(); j.markaz?.yoqot(); j.panellar?.yoqot(); },
  });
  const vr = new VRRejim(v);
  j.v = v; j.vr = vr;
  vr.dwellVaqt = sozlama.get().dwell; vr.dwell.vaqt = vr.dwellVaqt; // «Uy» sozlamasi (0.8–2.0 s)
  // v3: VR panellari (DOM yo‘q) va modal — har xonada
  j.panellar = new Panellar(v.scene, v.bosiladigan, { vrOl: () => vr, bosildi: (pid, w) => panelBosildi(j, pid, w), hoverOvoz: () => ovoz.ijro('hover') });
  j.modal = new Modal(v, j.panellar);
  if (xona.type === 'markaz') {
    if (!nazariyaNamuna) nazariyaNamuna = await json('theory/namuna.json').catch(() => null);
    j.markaz = new Markaz({
      v, panellar: j.panellar, uy, progress, sozlama, t, tx, nazariya: nazariyaNamuna,
      eshikka, markazla: () => markazlaModal(), chiqish: () => (sessiya.faol ? chiqishModal() : null), xabar,
      ovozYoqmi: () => ovoz.yoqilgan, ovozAlmashtir: () => { ovoz.almashtir(); panelYangila(); }, ovozTanla: () => ovoz.ijro('tanlash'),
    });
  }
  if (L && v.sahnaUy) {
    j.yur = new Yurish(v, L, sozlama, () => vr);
    j.yur.joyidaYurishYoq(sozlama.get().joyidaYurish);
    j.top = new Topshiriq(v, L, v.sahnaUy.xona, lab, {
      t, tx, panellar: j.panellar, rejim: sozlama.get().rejim,
      tekshir: () => {
        const r = lab.tekshir();
        if (!r.togri) { ovoz.ijro('xato'); xabar(t(r.xatolar[0].kalit, parametr(lab, r.xatolar[0].p)), 'xato'); }
        return r;
      },
      maslahat: () => { if (vr.faol) vr.maslahatC(); else toast(lab.maslahat().matn); },
    });
    j.hud = j.top;
  }
  fpsK.t0 = 0; fpsK.boshlandi = performance.now();
  vr.amallar = {
    topshiriq: () => tx(lab.sxema.topshiriq),
    tekshir: () => {
      if (!tur.tugash) return t('uy.zal_tekshir');
      const r = lab.tekshir();
      if (!r.togri) j.top?.natija(false);
      return r.togri ? t('vr.natija', { b: lab.ballHisob() }) : t(r.xatolar[0].kalit, parametr(lab, r.xatolar[0].p));
    },
    qayta: () => { lab.qayta(); j.tugadi = false; },
    maslahatYoq: () => (sozlama.get().rejim === 'imtihon' && !zal ? t('uy.v.maslahat_yoq') : null), // v3: imtihonda maslahat yo‘q
    boshqa: (k) => {
      if (k === 'keyingi') { const n = keyingiXona(uy, id); if (n) eshikka(n); }
      else if (k === 'zalga') eshikka(uy.start);
    },
  };
  vr.chiqqanda = () => { vrKorinsin = false; vr.korsat(false); if (sessiya?.faol) sessiya.chiq(); }; // v3: lab menyusidagi «Chiqish» ham seansni yakunlaydi
  if (tur.tugash === 'tekshiruv') {
    lab.on((tr, d) => {
      if (tr === 'ozgardi' && d.sabab === 'tekshiruv' && lab.ball.tugadi && !j.tugadi) { j.tugadi = true; setTimeout(() => xonaTugadi(j), 50); }
      if (tr === 'xabar' && d.daraja === 'xato' && !vr.faol) toast(d.matn, 'xato');
    });
  }
  const kontekstOchir = kontekstKuzat(v);
  j.yoqot = () => { kontekstOchir(); v.yoqot(); root.remove(); };
  j.vrChiq = () => (vr.faol ? vr.chiq({ otish: true }) : null);
  window.__v3d = v; window.__vr = vr; window.__lab = lab; // sinovlar va debug uchun
  progress.oxirgiXona(id);
  if (vrHolat) await vr.kir({ otish: vrHolat });
  else if (vrKorinsin) vr.korsat(true);
  setTimeout(panelYangila, 0);
  return j;
}

// ---------- v3: VR panellari va sessiya ----------
/** Panel vidjeti tanlandi (dwell yoki bosish). */
function panelBosildi(j, pid, w) {
  ovoz.ijro('tanlash');
  if (j.modal?.bosildi(pid, w)) return;
  j.markaz?.bosildi?.(pid, w);
  j.hud?.bosildi?.(pid, w);
}

/** VR ichida markazlash: halqaga 1.2 s qarash → shu yo‘nalish «oldinga». */
function markazlaModal(keyin) {
  const j = loader.joriy;
  const bajar = () => { j.vr.markazla(); j.modal.yop(); if (keyin) keyin(); else if (!sozlama.get().ustaKorildi) ustaModal(0); };
  j.modal.ochi(markazlashSpec(t), { halqa: bajar, markazla: bajar });
}

/** Birinchi marta ustasi (VR ichida, 3 qadam): qarash = tanlash, markazlash, qulaylik (yurish tezligi, matn kattaligi). */
function ustaModal(q) {
  const j = loader.joriy;
  const nav = (ro, v) => ro[(ro.indexOf(v) + 1) % ro.length];
  const ochi = () => j.modal.ochi({ ...ustaSpec(t, q, sozlama.get()), id: 'usta' }, {
    keyingi: () => { if (q < 2) ustaModal(q + 1); else { sozlama.set('ustaKorildi', true); j.modal.yop(); } },
    glide: () => { sozlama.set('glide', nav(['sekin', 'oddiy', 'tez'], sozlama.get().glide)); ochi(); },
    scale: () => { sozlama.set('uiScale', nav([0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4], sozlama.get().uiScale)); ochi(); },
  });
  ochi();
}

function chiqishModal() {
  const j = loader.joriy;
  if (!j || j.modal.id === 'natija') return;
  j.modal.ochi(chiqishSpec(t), {
    yoq: () => j.modal.yop(),
    ha: () => {
      const n = seansNatija(sessiya.seans);
      j.modal.ochi({ ...natijaSpec(t, n), id: 'natija' }, { yop: () => { j.modal.yop(); sessiya.chiq(); } });
    },
  });
}

/** 2D kirish ekrani (VR dan oldin): «VR uyga kirish», «Davom ettirish», «Kompyuterda (3D)». */
function kirishEkrani() {
  const qs = new URLSearchParams(location.search);
  if (qs.has('yoriqsiz') || qs.get('kirish') === '0') return false;
  const el = $('uy-kirish');
  el.hidden = false;
  const d = sessiya.davomMumkin();
  const bd = $('b-davom');
  if (d) { bd.hidden = false; bd.textContent = t('uy.k.davom', { x: tx(xonaOl(uy, d.xona)?.title) || d.xona }); }
  const holat = $('kir-holat');
  const bosqich = (nom, x) => {
    holat.hidden = false;
    if (nom === 'ruxsat') $('kir-matn').textContent = t('uy.k.ruxsat');
    if (nom === 'yuklash') { $('kir-matn').textContent = t('uy.k.yuklash', { p: Math.round(x * 100) }); $('kir-bar').style.width = `${Math.round(x * 100)}%`; }
    if (nom === 'sanoq') {
      el.hidden = true;
      $('uy-sanoq').hidden = false;
      $('sanoq-n').textContent = String(x);
      $('sanoq-ogoh').hidden = !!(sessiya.ruxsat?.fullscreen && sessiya.ruxsat?.qulf); // qo‘llab-quvvatlanmasa — ko‘rsatma
    }
    if (nom === 'vr') $('uy-sanoq').hidden = true;
  };
  const boshla = (xonaId) => {
    ovoz.ochish();
    el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    sessiya.kir(xonaId, bosqich).catch((e) => { console.error(e); el.hidden = false; $('uy-sanoq').hidden = true; toast(t('uy.xato_yuklash'), 'xato'); })
      .finally(() => el.querySelectorAll('button').forEach((b) => { b.disabled = false; }));
  };
  $('b-vr-kir').addEventListener('click', () => boshla(uy.start));
  bd.addEventListener('click', () => boshla(d.xona));
  $('b-3d').addEventListener('click', () => { el.hidden = true; });
  $('b-nat-qayta').addEventListener('click', () => { $('uy-natija').hidden = true; el.hidden = false; });
  return true;
}

/** Chiqishdan keyin 2D «Natijalar». */
function natija2d(n) {
  const el = $('uy-natija');
  el.hidden = false;
  const v = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('nat-statlar').innerHTML = [[v(n.vaqtS), t('uy.m.vaqt')], [n.sxemalar, t('uy.m.sxemalar')], [n.xatolar, t('uy.m.xatolar')], [`★ ${n.yulduz}`, t('uy.m.yulduz')]]
    .map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('');
  panelYangila();
}

// ---------- tugmalar ----------
function tugmalar() {
  $('b-zal').addEventListener('click', () => eshikka(uy.start));
  $('b-vr').addEventListener('click', () => { vrKorinsin = true; loader.joriy?.vr.korsat(true); });
  $('b-ovoz').addEventListener('click', () => { ovoz.almashtir(); panelYangila(); });
  $('b-qayta-bosh').addEventListener('click', () => {
    const d = $('dlg-qayta');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  });
  $('dlg-qayta').addEventListener('close', () => {
    if ($('dlg-qayta').returnValue !== 'ha') return;
    progress.reset();
    for (const k of LS.kalitlar()) if (k.startsWith('uy:qoralama:')) LS.removeItem(k);
    loader.yukla(uy.start, t('uy.yuklanmoqda')).catch((e) => { console.error(e); toast(t('uy.xato_yuklash'), 'xato'); }); // QA-063
  });
  $('b-tekshir').addEventListener('click', () => {
    const j = loader.joriy;
    if (!j) return;
    const r = j.lab.tekshir();
    if (!r.togri) { ovoz.ijro('xato'); toast(t(r.xatolar[0].kalit, parametr(j.lab, r.xatolar[0].p)), 'xato'); j.top?.natija(false); }
  });
  $('b-maslahat').addEventListener('click', () => { const j = loader.joriy; if (!j) return; if (sozlama.get().rejim === 'imtihon') { toast(t('uy.v.maslahat_yoq'), 'ogoh'); return; } toast(j.lab.maslahat().matn); });
  $('b-xqayta').addEventListener('click', () => { const j = loader.joriy; if (j) { j.lab.qayta(); j.tugadi = false; } });
  $('b-keyingi').addEventListener('click', (e) => { e.preventDefault(); const to = e.currentTarget.dataset.to; if (to) eshikka(to); });
  $('b-tzalga').addEventListener('click', (e) => { e.preventDefault(); eshikka(uy.start); });
  sozlamaUI();
  // Ovoz faqat foydalanuvchi bosishidan keyin (brauzer avtomatik ijro cheklovi)
  document.addEventListener('pointerdown', () => ovoz.ochish(), { passive: true });
}

// ---------- v2: sozlamalar oynasi ----------
function sozlamaUI() {
  const d = $('dlg-sozlama'), f = d.querySelector('form');
  const qoy = () => {
    const q = sozlama.get();
    f.glide.value = q.glide; f.nishon.value = q.nishon; f.vinyetka.checked = q.vinyetka;
    f.dwell.value = String(q.dwell); $('s-dwell-q').textContent = q.dwell.toFixed(1);
    f.joyidaYurish.checked = q.joyidaYurish; f.boshEgish.checked = q.boshEgish;
    f.sifat.value = loader?.joriy?.v.sifat.nom || '';
    document.body.dataset.nishon = q.nishon;
  };
  qoy();
  $('b-sozlama').addEventListener('click', () => { qoy(); if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); });
  f.addEventListener('change', async (e) => {
    const el = e.target, nom = el.name;
    if (nom === 'sifat') { yoz(LS, SIFAT_KALIT, el.value); yoz(SS, SIFAT_AVTO, null); const j = loader.joriy; if (j) loader.yukla(j.id, t('uy.yuklanmoqda')); return; }
    if (nom === 'joyidaYurish' && el.checked) {
      const r = await Yurish.harakatRuxsati(); // iOS: ruxsat shu bosishda so‘raladi
      if (r !== 'bor') { el.checked = false; toast(t('uy.s.ruxsat_yoq'), 'ogoh'); return; }
    }
    sozlama.set(nom, el.type === 'checkbox' ? el.checked : nom === 'dwell' ? Number(el.value) : el.value);
    qoy();
  });
  f.dwell.addEventListener('input', () => { $('s-dwell-q').textContent = Number(f.dwell.value).toFixed(1); });
  sozlama.kuzat((q, k) => {
    const j = loader?.joriy;
    if (!j) return;
    if (k === 'dwell') { j.vr.dwellVaqt = q.dwell; j.vr.dwell.vaqt = q.dwell; }
    if (k === 'joyidaYurish') j.yur?.joyidaYurishYoq(q.joyidaYurish);
    if (['uiScale', 'rejim', 'glide', 'dwell', 'vinyetka', 'tanaffus'].includes(k)) j.markaz?.yangila(); // v3: markaz panellari
  });
}

function yoriqnoma() {
  let korilgan = false;
  try { korilgan = localStorage.getItem(YORIQ_KALIT) === '1'; } catch (e) { /* e’tiborsiz */ }
  if (korilgan || new URLSearchParams(location.search).has('yoriqsiz')) return;
  const y = $('uy-yoriq');
  y.hidden = false;
  const yop = () => { y.hidden = true; try { localStorage.setItem(YORIQ_KALIT, '1'); } catch (e) { /* e’tiborsiz */ } };
  $('b-yoriq-ok').addEventListener('click', yop);
  $('b-yoriq-otkaz').addEventListener('click', yop);
}

async function boshla() {
  i18nBoshlash();
  ovoz = new Ovoz();
  sozlama = new Sozlamalar();
  try {
    [uy, sxemaIdlar] = await Promise.all([json('house.json'), json('schemes/royxat.json').then((r) => r.sxemalar)]);
  } catch (e) { console.error(e); $('uy-xabar').textContent = t('uy.xato_yuklash'); return; }
  const xatolar = uyXatolari(uy, { sxemaIdlar });
  if (xatolar.length) { console.error('house.json:', xatolar); $('uy-xabar').textContent = `house.json: ${xatolar[0]}`; return; }
  // Test rejimi: house.json `unlockAll`; ?ochiq=0|1 vaqtincha almashtiradi (saqlanmaydi)
  const ochiqQ = new URLSearchParams(location.search).get('ochiq');
  if (ochiqQ === '0' || ochiqQ === '1') uy.unlockAll = ochiqQ === '1';
  $('uy-test').hidden = uy.unlockAll !== true;
  if (!webglBormi()) { $('uy-xabar').textContent = t('3d.webgl_yoq'); return; }
  progress = new ProgressStore();
  // QA-003: brauzer xotirasi yopiq (Safari private, cookie bloklangan) — progress shu seansdan keyin saqlanmaydi: birinchi ekranda ogohlantiramiz
  saqlashOgohi(progress.saqlashSinovi());
  // QA-002: ish vaqtida saqlash buzilsa (xotira to‘ldi) — bir marta xabar; har 10 s qayta urinish (progress to‘xtamaydi, xotirada davom etadi)
  progress.kuzat((h) => saqlashOgohi(h, true));
  setInterval(() => progress.qaytaYoz(), 10000);
  if (progress.tiklandi) console.warn('uy: progress buzilgan edi — tiklandi');
  // v2: xona id lari sxema id dan lab-N ga o‘zgardi — eski progress yo‘qolmasin
  progress.idKochir(Object.fromEntries(uy.rooms.filter((r) => r.scheme && r.scheme !== r.id && !uy.rooms.some((x) => x.id === r.scheme)).map((r) => [r.scheme, r.id])));
  // QA-030: sxema JSON eski xona yo‘qotilishidan OLDIN yuklanadi — 404 bo‘lsa foydalanuvchi joriy xonada qoladi
  const tayyorla = async (id) => { const x = xonaOl(uy, id); if (x?.type === 'scheme' && !sxemalar.has(x.scheme)) sxemalar.set(x.scheme, await json(`schemes/${x.scheme}.json`)); };
  loader = new RoomLoader({ quruvchi: xonaQur, tayyorla, parda, qorayishMs: 400 }); // v3: fade 0.4 s
  sessiya = new SessionManager({
    progress, ovoz, sozlama,
    joriy: () => loader.joriy,
    xonaBor: (id) => !!xonaOl(uy, id),
    yukla: async (id, f) => { f?.(0.2); if (loader.joriy?.id !== id) await loader.yukla(id, t('uy.yuklanmoqda')); f?.(0.8); await gsapYukla().catch(() => null); },
    markazla: () => markazlaModal(),
    pauza: () => loader.joriy?.top?.pauza('sessiya'),
    davom: () => loader.joriy?.top?.davom('sessiya'),
    davomSora: () => { const j = loader.joriy; j?.modal.ochi(davomSpec(t), { davom: () => { j.modal.yop(); j.top?.davom('sessiya'); } }); },
    chiqishSora: () => chiqishModal(),
    tanaffus: () => { const j = loader.joriy; j?.modal.ochi(tanaffusSpec(t), { davom: () => j.modal.yop(), ochir: () => { sozlama.set('tanaffus', false); j.modal.yop(); } }); },
    onChiqdi: (n) => natija2d(n),
  });
  window.__uy = { uy, loader, progress, sxemalar, sozlama, tweenlarSoni, sessiya, chiqishModal, markazlaModal, ustaModal, modalSpec: (k) => ({ chiqish: chiqishSpec, markazlash: markazlashSpec, davom: davomSpec, tanaffus: tanaffusSpec })[k](t) };
  tugmalar();
  // Til almashganda: yuqori panel va 3D dagi yozuvlar (eshiklar, zal paneli) ham yangi tilda
  tilniKuzat(() => {
    panelYangila();
    const j = loader.joriy;
    if (!j) return;
    const p = progress.get();
    for (const e of eshiklar(uy, j.id, p, { t, tx })) j.v.eshikYangila(e.to, { holat: e.holat, izoh: e.izoh, matn: e.matn });
    if (j.xona.type === 'hall') j.v.panelYangila(panelSatrlari(uy, p, { t }));
    j.markaz?.yangila();
    j.top?.tilYangila();
  });
  $('uy-xabar').textContent = '';
  // Qaysi xonadan boshlanadi: ?xona=<id> → oxirgi xona (progress) → start. Yopiq xonaga — yo‘q.
  const kirsaBoladi = (id) => id && xonaOl(uy, id) && !XONA_TURLARI[xonaOl(uy, id).type].kirilmaydi && (XONA_TURLARI[xonaOl(uy, id).type].zal || eshikHolati(uy, id, progress.get()).holat !== 'yopiq');
  const q = new URLSearchParams(location.search).get('xona');
  const boshXona = [q, progress.get().oxirgi].find(kirsaBoladi) || uy.start;
  gsapYukla().catch((e) => console.warn('GSAP yuklanmadi — animatsiyasiz davom etiladi', e)); // alohida chunk, parallel
  await loader.yukla(boshXona, t('uy.yuklanmoqda'));
  if (!kirishEkrani()) yoriqnoma();
  // v3: PWA — faqat /uy/ doirasida (?sw=0 — o‘chiq)
  if ('serviceWorker' in navigator && QS.get('sw') !== '0') navigator.serviceWorker.register('sw.js', { scope: './' }).catch((e) => console.warn('SW:', e?.message));
  // v3: kompyuterda sinash — «sichqoncha = qarash» (?sichqoncha=1) va darhol split-screen VR sessiyasi (?vr=1, sanoqsiz)
  if (QS.get('sichqoncha') === '1') {
    document.addEventListener('pointermove', (e) => {
      const vr = loader?.joriy?.vr;
      if (!vr?.faol || vr.sensor === 'bor') return;
      vr.yaw = (vr.boshYaw || 0) + (0.5 - e.clientX / innerWidth) * 2 * Math.PI;
      vr.pitch = (0.5 - e.clientY / innerHeight) * 1.7;
    });
  }
  if (QS.get('vr') === '1') { sessiya.ruxsat = { uygoq: null, fullscreen: false }; await sessiya.vrBoshla(); }
  // v3: faol vaqt (natijalar: «faol vaqt», oxirgi 7 kun grafigi) — sahifa ko‘rinib, xona ochiq va pauza bo‘lmasa, har 5 s
  setInterval(() => {
    if (document.hidden || !loader.joriy || sessiya.pauzada) return;
    progress.faoliyatQosh(5);
  }, 5000);
  // QA-001: boshqa tab progressni o‘zgartirsa (yoki «Qaytadan boshlash» bossa) — shu tabning nusxasi yangilanadi, eski nusxa bilan ustiga yozilmaydi
  window.addEventListener('storage', (e) => {
    if (e.key !== null && !String(e.key).startsWith(PROGRESS_KALIT)) return;
    if (progress.sinxron()) tashqiOzgarish();
  });
  // Keyingi xona sxemasini oldindan yuklab qo‘yish (bo‘sh vaqtda)
  const oldin = () => { const n = keyingiXona(uy, loader.joriy?.id); const x = n && xonaOl(uy, n); if (x?.scheme && !sxemalar.has(x.scheme)) json(`schemes/${x.scheme}.json`).then((s) => sxemalar.set(x.scheme, s)).catch(() => {}); };
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(oldin);
}

// QA-063: ushlanmagan promise rad etilishi o‘rniga — aniq xabar (foydalanuvchi «Yuklanmoqda…» da qolmaydi)
boshla().catch((e) => { console.error(e); const el = $('uy-xabar'); if (el) el.textContent = t('uy.xato_yuklash'); });
