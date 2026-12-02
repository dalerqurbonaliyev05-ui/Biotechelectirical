// /uy/yurish-testi — yurish sinov sahifasi: lab-standard xonasi (sxemasiz), S1–S5 bo‘ylab glide, FPS hisoblagich,
// yurish tezligi, split-screen VR (lab-v1 VRRejim), «Joyida yurish» sinovi (DeviceMotion — ruxsat tugma bosilganda).
import { ORNATILGAN as MOSLIK } from '../vendor/lab-v1/engine/moslik.js';
import { View3D, webglBormi } from '../vendor/lab-v1/engine/view3d.js';
import { VRRejim } from '../vendor/lab-v1/engine/vr.js';
import { Lab } from '../vendor/lab-v1/engine/state.js';
import { i18nBoshlash, lugatQosh } from '../vendor/lab-v1/engine/i18n.js';
import { UY_MATNLAR } from './matnlar.js';
import { XONA_TURLARI } from './xona-turlari.js';
import { layoutOl } from './rooms/layout.js';
import { layoutOpsiyalar, uySifat } from './rooms/sahna.js';
import { Yurish } from './rooms/yurish.js';
import { Sozlamalar } from './sozlamalar.js';
import { gsapYukla, gsapQadam } from './animatsiya.js';

void MOSLIK;
lugatQosh(UY_MATNLAR);
const $ = (id) => document.getElementById(id);
const L = layoutOl(new URLSearchParams(location.search).get('layout') || 'lab-standard');

async function boshla() {
  i18nBoshlash();
  if (!webglBormi()) { $('yt-xabar').textContent = 'WebGL yo‘q'; return; }
  await gsapYukla().catch(() => null);
  const sozlama = new Sozlamalar();
  // Sxemasiz bo‘sh xona (zal turidagi soxta sxema) — faqat yurish sinovi
  const lab = new Lab(XONA_TURLARI.hall.sxema({ id: 'yurish-testi', title: 'Yurish testi' }));
  const root = document.createElement('div');
  root.className = 'stage';
  $('yt-xabar').remove();
  $('ws').appendChild(root);
  let yur = null;
  const fps = { t0: performance.now(), n: 0, qiymat: 0 };
  const v = new View3D(root, lab, {
    ...layoutOpsiyalar(L),
    sifat: uySifat,
    kadrOldi: (dt, now) => {
      gsapQadam(now / 1000);
      yur?.kadr(dt, now);
      fps.n++;
      if (now - fps.t0 >= 1000) { fps.qiymat = Math.round((fps.n * 1000) / (now - fps.t0)); fps.t0 = now; fps.n = 0; $('yt-fps').textContent = `FPS ${fps.qiymat} · ${v.sifat.nom}`; }
    },
    uyBosildi: (u) => yur?.bosildi(u.id),
    yoqotishda: () => yur?.yoqot(),
  });
  const vr = new VRRejim(v);
  vr.amallar = { topshiriq: () => 'Halqalarga qarab yuring', tekshir: () => '', qayta: () => {}, boshqa: () => {} };
  yur = new Yurish(v, L, sozlama, () => vr);
  // Stansiya tugmalari (kompyuter): qo‘shni bo‘lmasa ham to‘g‘ridan-to‘g‘ri glide (sinov)
  const st = $('yt-st');
  for (const s of L.stansiyalar) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = s.id; b.dataset.st = s.id; b.title = s.nom;
    b.addEventListener('click', () => yur.bor(s.id));
    st.appendChild(b);
  }
  const holat = () => {
    for (const b of st.children) b.classList.toggle('on', b.dataset.st === yur.joriy);
    const c = v.camera.position;
    $('yt-holat').textContent = `Joriy: ${yur.joriy} · kamera (${c.x.toFixed(2)}; ${c.y.toFixed(2)}; ${c.z.toFixed(2)})${yur.glide ? ' · glide…' : ''}`;
  };
  setInterval(holat, 200);
  const g = $('yt-glide');
  g.value = sozlama.get().glide;
  g.addEventListener('change', () => sozlama.set('glide', g.value));
  $('yt-vr').addEventListener('click', () => vr.korsat(true));
  let qadamlar = 0;
  const asl = yur.oldingaYur.bind(yur);
  yur.oldingaYur = () => { qadamlar++; $('yt-qadam').textContent = `Qadamlar (juft): ${qadamlar}`; asl(); };
  $('yt-joyida').addEventListener('click', async (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    if (on) {
      const r = await Yurish.harakatRuxsati(); // iOS 13+: ruxsat aynan shu bosishda so‘raladi
      if (r !== 'bor') { $('yt-qadam').textContent = 'Harakat sensori ruxsati berilmadi'; return; }
    }
    e.currentTarget.setAttribute('aria-pressed', String(on));
    yur.joyidaYurishYoq(on);
  });
  window.__yt = { v, vr, yur, sozlama, fps };
}

boshla();
