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
import { ProgressStore } from './progress.js';
import { RoomLoader } from './xona-yuklash.js';
import { eshiklar, panelSatrlari } from './zal.js';
import { Ovoz } from './ovoz.js';
import { gsapYukla, gsapQadam } from './animatsiya.js';
import { layoutOl } from './rooms/layout.js';
import { layoutOpsiyalar } from './rooms/sahna.js';

lugatQosh(UY_MATNLAR);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const YORIQ_KALIT = 'uy:yoriqnoma:v1';
const vaqtMatn = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const json = async (url) => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

let uy, sxemaIdlar, loader, progress, ovoz;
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
  qora(on) { $('parda').classList.toggle('on', on); },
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

// ---------- eshiklar ----------
function eshikka(to) {
  const p = progress.get();
  const h = eshikHolati(uy, to, p);
  const x = xonaOl(uy, to);
  if (!x) return;
  if (x.type !== 'hall' && h.holat === 'yopiq') {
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
  const n = { ball: lab.ballHisob(), vaqt: lab.vaqt(), xato: lab.ball.xato };
  progress.xonaTugadi(j.xona.id, n);
  ovoz.ijro('tugadi');
  // Shu xonadagi eshiklar holati (keyingi xona ochildi)
  for (const e of eshiklar(uy, j.xona.id, progress.get(), { t, tx })) j.v.eshikYangila(e.to, { holat: e.holat, izoh: e.izoh, matn: e.matn });
  panelYangila();
  const keyingi = keyingiXona(uy, j.xona.id);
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
  const sxema = { ...asl, vr: { ...(asl.vr || {}), nomlar: { ...(asl.vr?.nomlar || {}), ...Object.fromEntries(esh.map((e) => [`eshik:${e.to}`, e.matn])) } } };
  const lab = new Lab(sxema);
  // Tugatilgan xonaga qayta kirish — toza boshlanadi
  if (tur.tugash && p.xonalar[id]?.tugadi && lab.ball.tugadi) lab.qayta();
  const root = document.createElement('div');
  root.className = 'stage';
  $('ws').appendChild(root);
  // v2: sxema xonasi — layout bo‘yicha RoomBuilder xonasi (rooms/); zal — avvalgidek
  const L = xona.type === 'hall' ? null : layoutOl(xona.layout);
  const v = new View3D(root, lab, {
    eshiklar: esh,
    eshikDevorlar: xona.type === 'hall' ? ['orqa', 'ong', 'chap'] : ['ong'],
    eshikBosildi: eshikka,
    panel: xona.type === 'hall' ? panelSatrlari(uy, p, { t }) : null,
    ...(L ? layoutOpsiyalar(L, { hudMatn: () => ({ sarlavha: tx(lab.sxema.topshiriq) }) }) : {}),
    kadrOldi: (dt, now) => gsapQadam(now / 1000),
  });
  const vr = new VRRejim(v);
  const j = { id, xona, lab, v, vr, L, tugadi: false };
  vr.amallar = {
    topshiriq: () => tx(lab.sxema.topshiriq),
    tekshir: () => {
      if (!tur.tugash) return t('uy.zal_tekshir');
      const r = lab.tekshir();
      return r.togri ? t('vr.natija', { b: lab.ballHisob() }) : t(r.xatolar[0].kalit, parametr(lab, r.xatolar[0].p));
    },
    qayta: () => { lab.qayta(); j.tugadi = false; },
    boshqa: (k) => {
      if (k === 'keyingi') { const n = keyingiXona(uy, id); if (n) eshikka(n); }
      else if (k === 'zalga') eshikka(uy.start);
    },
  };
  vr.chiqqanda = () => { vrKorinsin = false; vr.korsat(false); };
  if (tur.tugash === 'tekshiruv') {
    lab.on((tr, d) => {
      if (tr === 'ozgardi' && d.sabab === 'tekshiruv' && lab.ball.tugadi && !j.tugadi) { j.tugadi = true; setTimeout(() => xonaTugadi(j), 50); }
      if (tr === 'xabar' && d.daraja === 'xato' && !vr.faol) toast(d.matn, 'xato');
    });
  }
  j.yoqot = () => { v.yoqot(); root.remove(); };
  j.vrChiq = () => (vr.faol ? vr.chiq({ otish: true }) : null);
  window.__v3d = v; window.__vr = vr; window.__lab = lab; // sinovlar va debug uchun
  progress.oxirgiXona(id);
  if (vrHolat) await vr.kir({ otish: vrHolat });
  else if (vrKorinsin) vr.korsat(true);
  setTimeout(panelYangila, 0);
  return j;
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
    try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k?.startsWith('uy:qoralama:')) localStorage.removeItem(k); } } catch (e) { /* e’tiborsiz */ }
    loader.yukla(uy.start, t('uy.yuklanmoqda'));
  });
  $('b-tekshir').addEventListener('click', () => {
    const j = loader.joriy;
    if (!j) return;
    const r = j.lab.tekshir();
    if (!r.togri) { ovoz.ijro('xato'); toast(t(r.xatolar[0].kalit, parametr(j.lab, r.xatolar[0].p)), 'xato'); }
  });
  $('b-maslahat').addEventListener('click', () => { const j = loader.joriy; if (j) toast(j.lab.maslahat().matn); });
  $('b-xqayta').addEventListener('click', () => { const j = loader.joriy; if (j) { j.lab.qayta(); j.tugadi = false; } });
  $('b-keyingi').addEventListener('click', (e) => { e.preventDefault(); const to = e.currentTarget.dataset.to; if (to) eshikka(to); });
  $('b-tzalga').addEventListener('click', (e) => { e.preventDefault(); eshikka(uy.start); });
  // Ovoz faqat foydalanuvchi bosishidan keyin (brauzer avtomatik ijro cheklovi)
  document.addEventListener('pointerdown', () => ovoz.ochish(), { passive: true });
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
  try {
    [uy, sxemaIdlar] = await Promise.all([json('house.json'), json('schemes/royxat.json').then((r) => r.sxemalar)]);
  } catch (e) { console.error(e); $('uy-xabar').textContent = t('uy.xato_yuklash'); return; }
  const xatolar = uyXatolari(uy, { sxemaIdlar });
  if (xatolar.length) { console.error('house.json:', xatolar); $('uy-xabar').textContent = `house.json: ${xatolar[0]}`; return; }
  if (!webglBormi()) { $('uy-xabar').textContent = t('3d.webgl_yoq'); return; }
  progress = new ProgressStore();
  if (progress.tiklandi) console.warn('uy: progress buzilgan edi — tiklandi');
  loader = new RoomLoader({ quruvchi: xonaQur, parda });
  window.__uy = { uy, loader, progress, sxemalar };
  tugmalar();
  // Til almashganda: yuqori panel va 3D dagi yozuvlar (eshiklar, zal paneli) ham yangi tilda
  tilniKuzat(() => {
    panelYangila();
    const j = loader.joriy;
    if (!j) return;
    const p = progress.get();
    for (const e of eshiklar(uy, j.id, p, { t, tx })) j.v.eshikYangila(e.to, { holat: e.holat, izoh: e.izoh, matn: e.matn });
    if (j.xona.type === 'hall') j.v.panelYangila(panelSatrlari(uy, p, { t }));
  });
  $('uy-xabar').textContent = '';
  // Qaysi xonadan boshlanadi: ?xona=<id> → oxirgi xona (progress) → start. Yopiq xonaga — yo‘q.
  const kirsaBoladi = (id) => id && xonaOl(uy, id) && (xonaOl(uy, id).type === 'hall' || eshikHolati(uy, id, progress.get()).holat !== 'yopiq');
  const q = new URLSearchParams(location.search).get('xona');
  const boshXona = [q, progress.get().oxirgi].find(kirsaBoladi) || uy.start;
  gsapYukla().catch((e) => console.warn('GSAP yuklanmadi — animatsiyasiz davom etiladi', e)); // alohida chunk, parallel
  await loader.yukla(boshXona, t('uy.yuklanmoqda'));
  yoriqnoma();
  // Keyingi xona sxemasini oldindan yuklab qo‘yish (bo‘sh vaqtda)
  const oldin = () => { const n = keyingiXona(uy, loader.joriy?.id); const x = n && xonaOl(uy, n); if (x?.scheme && !sxemalar.has(x.scheme)) json(`schemes/${x.scheme}.json`).then((s) => sxemalar.set(x.scheme, s)).catch(() => {}); };
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(oldin);
}

boshla();
