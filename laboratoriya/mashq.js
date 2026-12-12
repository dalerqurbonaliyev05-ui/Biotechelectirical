// Mashq sahifasi: /laboratoriya/<sxema-id>. Har qanday sxema JSON'i shu umumiy ish maydonida ishlaydi.
import { sahifaBoshlash } from './engine/sahifa.js';
import { t, tx, tilniKuzat } from './engine/i18n.js';
import { Lab, JARIMA } from './engine/state.js';
import { View2D } from './engine/view2d.js';
import { RANGLAR } from './engine/ranglar.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const REJIM_KEY = 'energyvibe-lab-rejim';

// iyuu.uz darsiga joylashtirish rejimi (?embed=iyuu): sayt sarlavhasi yashiriladi, mashq har doim noldan boshlanadi,
// natija ota oynaga postMessage bilan yuboriladi. Batafsil: laboratoriya/docs/iyuu-embed.md
const EMBED = new URLSearchParams(location.search).has('embed');
const EMBED_ORIGINLAR = ['https://iyuu.uz', 'https://www.iyuu.uz', 'https://smartedu-dalerqurbonaliyev05-uis-projects.vercel.app', 'http://localhost:3000', 'http://localhost:3123'];
function otaOrigin() {
  try {
    const o = document.referrer ? new URL(document.referrer).origin : '';
    return EMBED_ORIGINLAR.includes(o) ? o : null;
  } catch (e) { return null; }
}
function otaga(tur, data) {
  if (!EMBED || window.parent === window) return;
  const o = otaOrigin();
  if (o) window.parent.postMessage({ manba: 'energyvibe-lab', tur, sxema: lab?.sxema?.id, ...data }, o);
}

function sxemaId() {
  const q = new URLSearchParams(location.search).get('id');
  if (q) return q;
  const qism = location.pathname.replace(/\/+$/, '').split('/');
  return qism[qism.length - 1];
}

const vaqtMatn = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const darajaHtml = (n) => `<span class="daraja" title="${esc(t('karta.daraja', { n }))}" aria-label="${esc(t('karta.daraja', { n }))}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

let lab, v2d, v3d = null, v3dYuklanmoqda = null, rejim = '2d', vr = null, uchModul = null;
let kutilayotganNatija = null; // VR ichida tugatilsa — natija oynasi VR dan chiqqanda ko‘rsatiladi
let oxirgiTekshiruv = null;

// Holat xabari sxemani doim yopib turmasin: oddiy xabar ~5 s, ogohlantirish/xato ~9 s dan so‘ng yashirinadi; bosilsa — darhol.
let toastTaymer = 0;
function holatXabari(matn, daraja = 'info', ms) {
  $('holat').textContent = matn;
  const bar = $('m-bar');
  bar.dataset.daraja = daraja;
  bar.classList.remove('yashir');
  clearTimeout(toastTaymer);
  toastTaymer = setTimeout(() => bar.classList.add('yashir'), ms || (daraja === 'ogoh' || daraja === 'xato' ? 9000 : 5000));
}

function parametr(p) {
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

function panelniOch(och = true) {
  $('side').classList.toggle('open', och);
  $('ws').classList.toggle('yon-ochiq', och);
  $('b-topshiriq').setAttribute('aria-pressed', String(och));
  // Keng ekranda panel kanvasni toraytiradi — sxemani qayta sig‘diramiz (qo‘lda masshtab qilinmagan bo‘lsa)
  if (v2d && window.innerWidth > 1100 && !v2d.qolda) requestAnimationFrame(() => v2d.sigdir());
}

function natijalarniChiz() {
  const r = oxirgiTekshiruv;
  $('p-natija').hidden = !r;
  if (!r) return;
  if (r.togri) { $('natijalar').innerHTML = `<li class="xabar ok">${esc(t('chk.togri'))}</li>`; return; }
  $('natijalar').innerHTML = r.xatolar.map((x) => {
    const sub = x.joy ? t(x.joy.kalit, parametr(x.joy.p)) : x.qoshimcha ? t(x.qoshimcha) : '';
    return `<li class="xabar ${x.daraja}">${esc(t(x.kalit, parametr(x.p)))}${sub ? `<small>${esc(sub)}</small>` : ''}</li>`;
  }).join('') + (r.xatolar[0]?.tur !== 'bosh' && !lab.ball.tugadi ? `<li class="xabar ogoh"><small>${esc(t('chk.minus'))}</small></li>` : '');
}

function panelniYangila() {
  $('st-ball').textContent = lab.ballHisob();
  $('st-xato').textContent = lab.ball.xato;
  const q = lab.quvvatBormi();
  const b = $('b-quvvat');
  b.setAttribute('aria-pressed', String(q));
  b.innerHTML = `${q ? '■' : '▶'} <span data-i18n="${q ? 'btn.sim_off' : 'btn.sim_on'}">${esc(t(q ? 'btn.sim_off' : 'btn.sim_on'))}</span>`;
  $('ranglar').querySelectorAll('[data-rang]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.rang === lab.rang)));
  $('tb-del').disabled = !lab.tanlanganSim;
  $('tb-undo').disabled = !lab.tarix.orqa.length;
  $('tb-redo').disabled = !lab.tarix.oldinga.length;
  const ON = ['yonadi', 'ishlaydi', 'tortilgan', 'yoqilgan', 'ochiq', 'kuchlanish_bor', 'tok_bor', 'bosilgan', 'karta_bor', 'suv_yuqori'];
  $('el-holat').innerHTML = lab.els.map((e) => {
    let hol = lab.sim.natija[e.id]?.holatlar;
    if (!hol && 'yoqilgan' in (lab.holat[e.id] || {})) hol = [lab.holat[e.id].yoqilgan ? 'yoqilgan' : 'ochgan'];
    if (!hol?.length) return '';
    const on = ON.includes(hol[0]);
    const xato = hol.includes('kuydi') || hol.includes('faza_yetishmaydi') || hol.includes('ishladi');
    const qoldi = lab.sim.natija[e.id]?.kutmoqda ? ` ${lab.sim.natija[e.id].qoldi.toFixed(1)} s` : '';
    return `<li class="${on ? 'on' : ''}${xato ? ' xato' : ''}${hol[0] === 'yonadi' ? ' yonadi' : ''}"><span>${esc(e.id)} · ${esc(tx(e.def.nomi))}</span><span>${esc(hol.map((x) => t(`st.${x}`)).join(', '))}${qoldi}</span></li>`;
  }).join('');
  const list = lab.maslahatlarRoyxati();
  $('p-maslahat').hidden = !list.length;
  $('maslahatlar').innerHTML = list.map((m) => `<li>${esc(m)}</li>`).join('');
}

function matnlarniYangila() {
  const s = lab.sxema;
  $('m-nomi').textContent = tx(s.nomi);
  $('m-sarlavha').textContent = tx(s.nomi);
  document.title = `${tx(s.nomi)} | EnergyVibe`;
  $('m-topshiriq').textContent = tx(s.topshiriq);
  $('m-meta').innerHTML = `<span class="tag acc">${esc(t(`yon.${s.yonalish}`))}</span>${darajaHtml(s.daraja)}<span class="tag">${esc(t('karta.vaqt', { n: s.vaqt_min }))}</span>`;
  $('ranglar').innerHTML = `<span class="bb-lbl">${esc(t('bar.rang'))}</span>` + Object.entries(RANGLAR).map(([id, r]) => {
    const fon = r.hex2 ? `repeating-linear-gradient(135deg, ${r.hex} 0 4px, ${r.hex2} 4px 8px)` : r.hex;
    return `<button type="button" class="rang-btn" data-rang="${id}" aria-pressed="${lab.rang === id}" title="${esc(tx(r.nomi))}" aria-label="${esc(tx(r.nomi))}"><i style="background:${fon}"></i><span class="rang-nom">${esc(tx(r.nomi))}</span></button>`;
  }).join('');
  $('el-chips').innerHTML = `<span class="bb-lbl">${esc(t('bar.el'))}</span>` + lab.els.map((e) => `<button type="button" class="el-chip" data-fokus="${e.id}">${esc(e.id)}<small>${esc(tx(e.def.nomi))}</small></button>`).join('');
  panelniYangila();
  natijalarniChiz();
}

// <dialog>.showModal — Safari 15.4+. Yo‘q bo‘lsa (iOS 15.0–15.3): oddiy ochiq blok, tugmalar qo‘lda yopadi.
function dialogOch(d) {
  if (typeof d.showModal === 'function') { d.showModal(); return; }
  d.setAttribute('open', '');
  d.classList.add('dlg-zaxira');
  if (d.dataset.zaxira) return;
  d.dataset.zaxira = '1';
  d.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !d.contains(b)) return;
    e.preventDefault(); // form method="dialog" eski brauzerda sahifani yuborib yubormasin
    d.returnValue = b.value || '';
    d.removeAttribute('open');
    d.classList.remove('dlg-zaxira');
    d.dispatchEvent(new Event('close'));
  });
}

function sora(matn) {
  const d = $('dlg-tasdiq');
  $('tasdiq-matn').textContent = matn;
  return new Promise((res) => {
    d.addEventListener('close', () => res(d.returnValue === 'ha'), { once: true });
    d.returnValue = '';
    dialogOch(d);
  });
}

function natijaniKorsat(n) {
  $('n-ball').textContent = n.ball;
  const qator = (k, v) => `<div><span>${esc(t(k))}</span><span>${esc(v)}</span></div>`;
  $('n-jadval').innerHTML = qator('natija.vaqt', vaqtMatn(n.vaqt)) + qator('natija.xatolar', `${n.xatolar} (−${n.xatolar * JARIMA.xato})`) +
    qator('natija.maslahat', `${n.maslahat} (−${n.maslahat * JARIMA.maslahat})`) + (n.javob ? qator('natija.javob', `−${JARIMA.javob}`) : '');
  dialogOch($('dlg-natija'));
}

async function rejimniOrnat(r) {
  const ruxsat = lab.sxema.rejimlar || ['2d'];
  if (!ruxsat.includes(r)) r = r === 'vr' && ruxsat.includes('3d') ? '3d' : '2d'; // VR yo‘q sxemada — 3D
  rejim = r;
  // VR saqlanmaydi: keyingi safar sahifa 3D da ochiladi (VR ga ataylab kiriladi)
  try { localStorage.setItem(REJIM_KEY, r === 'vr' ? '3d' : r); } catch (e) { /* e’tiborsiz */ }
  document.querySelectorAll('#rejim [data-rejim]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rejim === r)));
  const uch = r === '3d' || r === 'vr'; // VR — o‘sha 3D sahna, stereo ko‘rinishda
  $('stage-2d').hidden = r !== '2d';
  $('stage-3d').hidden = !uch;
  ['tb-zoomout', 'tb-zoomin', 'tb-fit', 'tb-joy'].forEach((id) => { $(id).disabled = r !== '2d'; });
  $('zoom-suz').hidden = r !== '2d';
  v2d.korinsin(r === '2d');
  if (uch) {
    const birinchi = !v3d;
    if (!v3d) await uchOlchamYukla();
    v3d?.korinsin(true);
    // Tor ekranda umumiy 3D xona juda mayda — avto sxemada darhol shitga yaqinlashamiz
    if (birinchi && v3d && r === '3d' && window.innerWidth <= 700 && v3d.avto) setTimeout(() => v3d.fokus('__shit'), 300);
  } else v3d?.korinsin(false);
  if (r === 'vr' && v3d) {
    if (!vr) {
      try {
        const m = uchModul || await import('./engine/uch.min.js');
        vr = new m.VRRejim(v3d);
        window.__vr = vr;
        // VR menyusi uchun sahifa amallari (2D/3D tugmalari bilan bir xil natija)
        vr.amallar = {
          topshiriq: () => tx(lab.sxema.topshiriq),
          tekshir: () => { const r = lab.tekshir(); return r.togri ? t('vr.natija', { b: lab.ballHisob() }) : t(r.xatolar[0].kalit, parametr(r.xatolar[0].p)); },
          qayta: () => { oxirgiTekshiruv = null; natijalarniChiz(); lab.qayta(); v2d.sigdir(); },
        };
        // VR dan chiqish — 3D ga qaytadi (simlar va holat o‘sha Lab da — saqlanadi); VR ichida tugatilgan bo‘lsa — natija oynasi
        // (Boshqa rejim tanlanib VR yopilgan bo‘lsa — rejim allaqachon o‘sha, uni 3D ga qaytarib yubormaymiz)
        vr.chiqqanda = () => {
          if (rejim === 'vr') rejimniOrnat('3d');
          if (kutilayotganNatija) { const n = kutilayotganNatija; kutilayotganNatija = null; natijaniKorsat(n); }
        };
      } catch (e) { console.error(e); window.__xatoYoz?.(`VR xato: ${e && e.message}`); }
    }
    vr?.korsat(true);
  } else vr?.korsat(false);
}

function uchOlchamYukla() {
  if (v3dYuklanmoqda) return v3dYuklanmoqda;
  const root = $('stage-3d');
  root.innerHTML = `<div class="stage-xabar" data-i18n="3d.yuklanmoqda">${esc(t('3d.yuklanmoqda'))}</div>`;
  // 3D va VR — bitta yig‘ilgan fayl (three.js bilan; importmap kerak emas). Manba: engine/uch-kirish.js
  let bosqich = 'modul';
  v3dYuklanmoqda = import('./engine/uch.min.js').then((m) => {
    uchModul = m;
    if (m.MOSLIK?.length) window.__xatoYoz?.(`moslik polyfill: ${m.MOSLIK.join(', ')}`);
    bosqich = 'webgl';
    if (!m.webglBormi()) throw new Error('WebGL konteksti yaratilmadi (webgl/webgl2)');
    bosqich = 'ishga';
    v3d = new m.View3D(root, lab);
    window.__v3d = v3d; // sinovlar uchun
    v3d.korinsin(rejim === '3d' || rejim === 'vr');
    window.__xatoYoz?.(`3D tayyor (sifat: ${v3d.sifat?.nom}, ${v3d.sifat?.sabab})`);
  }).catch((e) => {
    console.error(e);
    // Xato turi: modul yuklanmadi / sintaksis — WebGL yo‘q — 3D qurishda xato
    const kalit = bosqich === 'webgl' ? '3d.webgl_yoq' : bosqich === 'ishga' ? '3d.ishga_tushmadi' : '3d.modul_xato';
    root.innerHTML = `<div class="stage-xabar" data-i18n="${kalit}">${esc(t(kalit))}</div>`;
    window.__xatoYoz?.(`3D xato [${bosqich}]: ${e && e.message}\n${String((e && e.stack) || '').split('\n').slice(0, 4).join('\n')}`);
  });
  return v3dYuklanmoqda;
}

// ---------- To‘liq ekran ----------
// Haqiqiy Fullscreen API (Android Chrome, kompyuter, iPad). Qo‘llab-quvvatlanmasa yoki rad etilsa (iPhone, iframe) —
// zaxira rejim: faqat sahifadagi panellar yashiriladi (body.fs), brauzer satri qoladi.
let haqiqiyFs = false;
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;

let fsOldinPanel = null; // to‘liq ekranga kirishdan oldin yon panel ochiqmidi
function fsHolat(on) {
  document.body.classList.toggle('fs', on);
  $('tb-full').setAttribute('aria-pressed', String(on));
  if (on) {
    // Diqqat faqat sxemada: yon panel yopiladi, chiqishda avvalgi holatiga qaytadi
    fsOldinPanel = $('side').classList.contains('open');
    if (fsOldinPanel) panelniOch(false);
    $('help').hidden = true;
  } else if (fsOldinPanel != null) {
    if (fsOldinPanel && window.innerWidth > 1100) panelniOch(true);
    fsOldinPanel = null;
  }
  kopniYop();
  document.querySelector('.toolbar').scrollLeft = 0;
  ilovaBalandligi();
  qaytaSigdir();
}

// Ish maydoni o‘lchami o‘zgargach (to‘liq ekran, burilish) sxemani qayta sig‘diramiz
function qaytaSigdir() {
  if (!v2d) return;
  setTimeout(() => { if (rejim === '2d') v2d.sigdir(); }, 260);
}

function kopniYop() { document.body.classList.remove('kop-ochiq'); $('tb-kop')?.setAttribute('aria-expanded', 'false'); }

// Telefon yotiq holatda (balandlik ≤ 520 px) — ixcham joylashuv: sarlavha va elementlar paneli yashiriladi
const IXCHAM_MQ = window.matchMedia ? window.matchMedia('(orientation: landscape) and (max-height: 520px)') : null;
function ixchamHolat() {
  const on = !!IXCHAM_MQ?.matches;
  if (document.body.classList.contains('ixcham') === on) return;
  document.body.classList.toggle('ixcham', on);
  ilovaBalandligi();
  qaytaSigdir();
}

function fsOzgardi() {
  if (haqiqiyFs && !fsElement()) { haqiqiyFs = false; fsHolat(false); } // foydalanuvchi brauzer orqali chiqdi
  else ilovaBalandligi();
}

async function tolaEkranAlmashtir() {
  if (document.body.classList.contains('fs')) {
    if (fsElement()) { try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* e’tiborsiz */ } }
    haqiqiyFs = false;
    fsHolat(false);
    return;
  }
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req) {
    try {
      await req.call(el);
      await new Promise((r) => setTimeout(r, 200)); // eski WebKit rad etishda xato bermasligi mumkin — haqiqatan yoqilganini tekshiramiz
      if (fsElement()) { haqiqiyFs = true; fsHolat(true); return; }
    } catch (e) { /* zaxira rejimga o‘tamiz */ }
  }
  haqiqiyFs = false;
  fsHolat(true);
  // Zaxira rejim haqidagi yo‘riqnoma faqat bir marta (har safar sxemani yopmasin)
  let korilgan = false;
  try { korilgan = localStorage.getItem('energyvibe-lab-fs-yoriq') === '1'; localStorage.setItem('energyvibe-lab-fs-yoriq', '1'); } catch (e) { /* e’tiborsiz */ }
  if (!korilgan) {
    const ios = /iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && window.innerWidth < 700);
    holatXabari(t(ios ? 'h.fs_ios' : 'h.fs_zaxira'), 'info', 10000);
  }
}

// Ilova balandligi: ba’zi mobil brauzerlarda 100dvh noto‘g‘ri bo‘lib, sahifa pastida bo‘sh joy qoladi — haqiqiy ko‘rinadigan balandlikni olamiz
function ilovaBalandligi() {
  document.documentElement.style.setProperty('--app-h', `${Math.round(window.innerHeight)}px`);
}
window.addEventListener('resize', ilovaBalandligi);
window.addEventListener('orientationchange', () => setTimeout(() => { ilovaBalandligi(); ixchamHolat(); qaytaSigdir(); }, 120));
IXCHAM_MQ?.addEventListener?.('change', ixchamHolat);
ilovaBalandligi();

function yozuvMaydonimi(e) { return /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable; }

async function boshlash() {
  sahifaBoshlash();
  const id = sxemaId();
  let sxema;
  try {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw new Error('id');
    const r = await fetch(`/laboratoriya/schemes/${id}.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    sxema = await r.json();
  } catch (e) {
    $('stage-2d').innerHTML = `<div class="stage-xabar">${esc(t('mashq.topilmadi'))}</div>`;
    holatXabari(t('mashq.topilmadi'), 'xato');
    document.querySelector('.toolbar').hidden = true;
    document.querySelector('.bottombar').hidden = true;
    return;
  }

  lab = new Lab(sxema);
  ixchamHolat();
  if (EMBED) {
    document.body.classList.add('embed');
    lab.yangidan(); // darsdagi topshiriq — eski qoralamasiz, noldan
  }
  window.__lab = lab; // sinovlar va o‘qituvchi uchun konsoldan ko‘rish
  v2d = new View2D($('stage-2d'), lab);
  if (!(sxema.rejimlar || []).includes('3d')) document.querySelector('#rejim [data-rejim="3d"]').hidden = true;
  if (!(sxema.rejimlar || []).includes('vr')) document.querySelector('#rejim [data-rejim="vr"]').hidden = true;

  lab.on((tur, d) => {
    if (tur === 'xabar') holatXabari(d.matn, d.daraja);
    if (tur === 'ozgardi') panelniYangila();
    if (tur === 'tekshiruv') { oxirgiTekshiruv = d; natijalarniChiz(); if (!d.togri) panelniOch(true); otaga('tekshiruv', { togri: !!d.togri }); }
    if (tur === 'tugadi') { if (vr?.faol) { kutilayotganNatija = d; vr.xabar(t('vr.natija', { b: d.ball }), 9000); } else natijaniKorsat(d); otaga('tugadi', { ball: d.ball, vaqt: d.vaqt, xatolar: d.xatolar, maslahat: d.maslahat, javob: !!d.javob }); }
  });

  // Asboblar paneli
  $('tb-zoomin').addEventListener('click', () => v2d.masshtab(1.25));
  $('tb-zoomout').addEventListener('click', () => v2d.masshtab(0.8));
  $('tb-fit').addEventListener('click', () => v2d.sigdir());
  $('tb-del').addEventListener('click', () => { if (lab.tanlanganSim) lab.simOchir(lab.tanlanganSim); });
  $('tb-undo').addEventListener('click', () => lab.qaytar());
  $('tb-redo').addEventListener('click', () => lab.takrorla());
  $('tb-joy').addEventListener('click', () => { lab.joylarniTikla(); v2d.sigdir(); });
  $('tb-full').addEventListener('click', tolaEkranAlmashtir);
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, fsOzgardi);
  $('tb-yordam').addEventListener('click', () => { $('help').hidden = !$('help').hidden; });
  $('tb-kop').addEventListener('click', () => {
    const on = !document.body.classList.contains('kop-ochiq');
    document.body.classList.toggle('kop-ochiq', on);
    $('tb-kop').setAttribute('aria-expanded', String(on));
  });
  $('side-yop').addEventListener('click', () => panelniOch(false));
  $('m-bar').addEventListener('click', () => { clearTimeout(toastTaymer); $('m-bar').classList.add('yashir'); });
  $('b-topshiriq').addEventListener('click', () => panelniOch(!$('side').classList.contains('open')));
  $('b-quvvat').addEventListener('click', () => lab.quvvatAlmashtir());
  $('b-tekshir').addEventListener('click', () => {
    const r = lab.tekshir();
    if (r.togri) holatXabari(t('chk.togri'), 'ok');
    else holatXabari(t(r.xatolar[0].kalit, parametr(r.xatolar[0].p)), r.xatolar[0].daraja);
  });
  $('b-maslahat').addEventListener('click', () => { const m = lab.maslahat(); holatXabari(m.matn, m.yangi ? 'ogoh' : 'info'); });
  $('b-javob').addEventListener('click', async () => { if (await sora(t('tasdiq.javob'))) { oxirgiTekshiruv = null; natijalarniChiz(); lab.javobniKorsat(); } });
  $('b-qayta').addEventListener('click', async () => { if (await sora(t('tasdiq.qayta'))) { oxirgiTekshiruv = null; natijalarniChiz(); lab.qayta(); v2d.sigdir(); } });
  document.querySelectorAll('#rejim [data-rejim]').forEach((b) => b.addEventListener('click', () => rejimniOrnat(b.dataset.rejim)));

  // Pastki panel
  $('ranglar').addEventListener('click', (e) => { const b = e.target.closest('[data-rang]'); if (b) lab.setRang(b.dataset.rang); });
  $('el-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fokus]');
    if (!b) return;
    if (rejim === '3d') v3d?.fokus(b.dataset.fokus); else v2d.fokus(b.dataset.fokus);
  });

  // Klaviatura
  document.addEventListener('keydown', (e) => {
    if (yozuvMaydonimi(e) || document.querySelector('dialog[open]')) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') { lab.bosh(); $('help').hidden = true; if (document.body.classList.contains('fs') && !fsElement()) tolaEkranAlmashtir(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && lab.tanlanganSim) { e.preventDefault(); lab.simOchir(lab.tanlanganSim); }
    else if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); lab.qaytar(); }
    else if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); lab.takrorla(); }
    else if (!ctrl && e.key.toLowerCase() === 'f' && rejim === '2d') v2d.sigdir();
  });

  tilniKuzat(() => { matnlarniYangila(); v2d.chiz(); vr?.matnlar(); });
  matnlarniYangila();
  holatXabari(t('h.boshla'), 'info', 8000);
  setInterval(() => { $('st-vaqt').textContent = vaqtMatn(lab.vaqt()); }, 1000);
  setInterval(() => lab.vaqtQadam(0.2), 200); // vaqt relesi va taymerlar uchun simulyatsiya vaqti
  $('st-vaqt').textContent = vaqtMatn(lab.vaqt());
  if (window.innerWidth > 1100) panelniOch(true);

  let saqlangan = null;
  try { saqlangan = localStorage.getItem(REJIM_KEY); } catch (e) { /* e’tiborsiz */ }
  const q = new URLSearchParams(location.search).get('rejim');
  await rejimniOrnat(q || (EMBED ? '2d' : null) || saqlangan || (sxema.rejimlar || ['2d'])[0]);
  otaga('tayyor', { nomi: tx(sxema.nomi) });
}

boshlash();
