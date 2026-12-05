// VR rejimi: telefon VR ko‘zoynak (Shinecon turi) ichida — split-screen stereo, giroskop bilan qarash,
// ekran markazidagi nishon bilan tanlash. Mavjud 3D sahna (View3D) ustida ishlaydi: mantiq (Lab) o‘zgarmaydi.
//
// Boshqaruv:
//   qarash      — bosh (giroskop). Sensor yo‘q bo‘lsa — ekranni barmoq/sichqoncha bilan surish.
//   tanlash     — ekranga qisqa tegish (yoki ko‘zoynak tugmasi), pultda A (KeyE / KeyO).
//   markazlash  — ekranni uzoq bosib turish, pultda Menyu (KeyG / KeyM).
//   yurish      — pult joystick'i: W/S, I/K — oldinga/orqaga; A/D — yon qadam; J/L — yon qadam (giroskop yo‘q bo‘lsa burilish).
//   maslahat    — pultda C (KeyT / KeyH).   chiqish — «✕» belgisi (nazar bilan, tasdiq bilan), menyu yoki Esc.
// Pultsiz (telefon qutida, ekranga tegib bo‘lmaydi) — nazar bilan:
//   dwell       — nishonni klemma/tugmaga ~1.2 s qaratib turish = tanlash (atrofida aylana to‘ladi).
//   o‘tish      — ko‘z sathidan pastroqda suzib turgan belgilar (UMUMIY, SHIT, QUTI, KALIT, LAMPA): qarab turish = o‘sha joyga o‘tish.
//   menyu       — pastga qarab turish (≤ −35°, 1.5 s): Topshiriq, Tekshirish, Qayta markazlash, Qaytadan boshlash, Chiqish.
//                 Panel ochilganda nazar turgan nuqtada — har bir ko‘z yarmining markazida. Yopilish: nazar ≥ −25° va panel ustida emas
//                 (histerezis — miltillamaydi); qayta ochilishi uchun nazar avval −25° dan yuqoriga chiqishi kerak.
// iPhone: requestFullscreen yo‘q — VR oldidan bir martalik yo‘riqnoma («Bosh ekranga qo‘shish», laboratoriya/manifest.webmanifest).
// Stereo o‘lchami ko‘rinadigan maydondan (visualViewport / window.inner*) — brauzer paneli ko‘rinib turganda ham ko‘z markazlari to‘g‘ri.
// Belgilar va menyu DOM orqali, har bir ko‘zga proyeksiya qilib chiziladi — sahnaga mesh qo‘shilmaydi (draw call o‘zgarmaydi).
// Tugma kodlari: docs/vr-pult-spec.md, 4-bo‘lim (KeyboardEvent.code).
//
// Stereo geometriya (?vr_center=lens — standart; engine/vr-geometriya.js, engine/vr-linza.js):
//   - har ko‘z kamerasi parallel o‘qli, orasi s·IPD (s — stereo kuchi, avtomatik: eng yaqin obyekt disparitet ≤ 1.5%);
//   - principal point (rasm markazi) yarim ekran markazida emas, LINZA O‘QIDA (IPD + ekran o‘lchami bo‘yicha);
//   - linza buzilishi (k1, k2) RT + to‘liq ekranli pass bilan tuzatiladi, linza doirasidan tashqarisi qora; FPS < 30 — o‘chadi;
//   - nishon va nazar nuqtasi — linza o‘qida (kameraning «oldinga» yo‘nalishi shu yerga proyeksiyalanadi);
//   - DOM belgilar yo‘nalish bo‘yicha (cheksizlikda) joylashadi — nol disparitet, nishon bilan bir tekislikda.
// ?vr_center=half&vr_stereo=1&vr_k1=0&vr_mask=0&vr_dark=0 — eski xulq (yarim markazi, to‘liq IPD, THREE.StereoCamera).
//
// Sxemadan mustaqil: bu fayl sxema nomi, qurilma id si yoki koordinatasini bilmaydi. Teleport stansiyalari, ularning nomlari,
// boshlang‘ich stansiya, o‘zaro ta’sir turlari va terminal yopishish radiusi — engine/vr-konfig.js (sxemadan avtomatik,
// ixtiyoriy "vr" bloki bilan tuzatiladi); C maslahati va panel qadamlari — engine/vr-maslahat.js.
import * as THREE from 'three';
import { t, tx } from './i18n.js';
import { Dwell, DWELL, dwellQirq, burchakFarqi, yoyBurchaklari } from './nazar.js';
import { EkranUygoq } from './uygoq.js';
import { stereoViewportlar, soyaBirMarta } from './render-sozlama.js';
import { iosmi, joriyKorinish, yoriqnomaTuri, korinadiganMaydon, menyuTorlimi, menyuHolati, MENYU_HISTEREZIS } from './vr-ekran.js';
import { vrParametrlar, ekranMm, ndcShift, sAuto, disparitetFoiz, diagonalOl, rtYarim, yostiqChegaralar, yostiqRt, yostiqIchida, gBuzilish, DIAGONALLAR, LINZA } from './vr-geometriya.js';
const LINZA_ZAXIRA = LINZA.rtZaxira;
import { LinzaRender } from './vr-linza.js';
import { vrKonfig, ozaroTuri, snapRadiuslari, OZARO } from './vr-konfig.js';
import { MaslahatC, guruhlarHolati } from './vr-maslahat.js';
import { qurilmaKvaternioni, yonalishBurchagi, markazlashBurchagi, sensorMalumotimi, IPD, ipdQirq } from './vr-matematika.js';

const IPD_KEY = 'vr.ipd', IPD_KEY_ESKI = 'energyvibe-vr-ipd';
const DIAG_KEY = 'vr.diag', STEREO_KEY = 'vr.stereo';
const oqi = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const yoz = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* xotira yopiq */ } };
const DWELL_KEY = 'energyvibe-vr-dwell';
const YORIQ_KEY = 'energyvibe-vr-yoriqnoma'; // iOS: «Bosh ekranga qo‘shish» yo‘riqnomasi ko‘rildi (Davom etish)
const D2R = Math.PI / 180;
const SNAP = 1.5 * D2R;                      // klemmaga yopishish: nishon atrofidagi qo‘shimcha qabul burchagi
const JOY_PITCH = -22 * D2R, JOY_ORALIQ = 20 * D2R, JOY_YAW_YARIM = 6.5 * D2R, JOY_PITCH_YARIM = 4.5 * D2R;
// Linza rejimi: belgilar linza doirasi ichida (≈ ±15°) — 2 qator × 3 ustun, ixcham
const JOY_L = { qatorlar: [-11 * D2R, -18 * D2R], ustunlar: [10 * D2R, 0, -10 * D2R], yawYarim: 4.8 * D2R, pitchYarim: 3.2 * D2R };
const CHIQISH_ID = '__chiqish', AMALLAR_ID = '__amallar';
// Linza rejimi menyusi: standart holatda chiplar yashirin, pastda faqat «MENYU» belgisi (nol disparitet).
// Ochilish: belgiga 0.8 s qarash yoki pastga (≤ −30°) 0.6 s; chiplar qarash pastidagi yoyda (stansiya pitch'i − 35°);
// 0.5 s inert; tanlangach yoki 1.5 s qaralmasa yopiladi; sim qo‘lda bo‘lsa ochilmaydi (belgi — «✕ bekor qilish»).
const CHIP_MENYU = { ochish: -30, ochishS: 0.6, yopish: -25 };
const MARKER_DWELL = 0.8, CHIP_INERT_MS = 500, CHIP_YOPISH_S = 1.5;
const MARKER_PAST = 0.85; // belgi doira radiusining shu ulushi pastda (≥ 0.75R)
// Chiplar to‘ri: 4 ustun, qatorlar soni stansiyalar soniga qarab (har qator 7° pastroq)
const CHIP_T = { ustun: [15 * D2R, 5 * D2R, -5 * D2R, -15 * D2R], qator0: 3.5 * D2R, qatorQadam: 7 * D2R, yaw: 4.8 * D2R, pitch: 3.2 * D2R, past: 35 * D2R };
// Jahon paneli (topshiriq qadamlari, vaqt, ball, xato): stansiya ishchi hududining chap chetidan tashqarida (kamida 20°) —
// boshni chapga burib o‘qiladi, ishchi hududni yopmaydi
const PANEL_YAW = 20 * D2R, PANEL_PITCH = 2 * D2R, PANEL_MS = 500;
const ISHCHI_CHET = 0.08; // HUD ishchi hududi ramkasi 8% kengaytiriladi
const ISHCHI_ULUSH = 0.7; // linza rejimi: stansiya ishchi hududi doira diametrining ~70% i (65–75%)
const ZMIN_QULAY = 0.4;   // m — stansiya kamida shu masofada (s ≥ 0.1 — disparitet byudjeti ichida)
const MENYU_MASOFA = 2.0; // menyu paneli (jahonda) — 2 m: ko‘zlar orasidagi siljish kichik (panel ko‘z markaziga yaqin)
const MENYU_CHET = 10;     // px: nazar panel chetidan shuncha tashqarida bo‘lsa ham «panel ustida» (yopilmaydi)
const BELGI_MASOFA = 1.0;
const PAUZA_MS = 1200; // menyu amali / o‘tishdan keyin dwell boshlanmaydigan vaqt (xabarni o‘qish, nazarni ko‘chirish uchun)
const Y = new THREE.Vector3(0, 1, 0);
const KALIT = {
  oldinga: ['KeyW', 'KeyI'], orqaga: ['KeyS', 'KeyK'], chap: ['KeyA'], ong: ['KeyD'], chap2: ['KeyJ'], ong2: ['KeyL'],
  tanla: ['KeyE', 'KeyO'], maslahat: ['KeyT', 'KeyH'], markaz: ['KeyG', 'KeyM'],
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class VRRejim {
  constructor(v3d) {
    this.v = v3d;
    this.lab = v3d.lab;
    this.faol = false;
    this.stereo = new THREE.StereoCamera();
    // Vertikal FOV: 75° — iPhone 7 da har ko‘z 750 fizik px → 10 px/° (80° da 9.4). Shinecon linzasi kattalashtiradi, 70° dan
    // kichigida masshtab «yaqinlashgan» his etiladi. ?vrfov= bilan (va ?debug=1 dagi tugmalar) 65/70/75/80 sinab ko‘rish mumkin.
    this.fov = parseFloat(new URLSearchParams(location.search).get('vrfov')) || 75;
    const saqlangan = oqi(IPD_KEY) ?? oqi(IPD_KEY_ESKI);
    this.ipdMm = saqlangan == null ? IPD.boshlangich : ipdQirq(saqlangan); // eski 55–75 qiymatlar ham oraliqqa qirqiladi
    // Stereo parametrlari: URL (?vr_center, vr_stereo, vr_k1, vr_mask, vr_dark, vr_f, vr_r, vr_ca) > localStorage > standart
    this.prm = vrParametrlar(location.search, { stereo: oqi(STEREO_KEY) });
    this.eski = this.prm.center === 'half';
    const d0 = parseFloat(oqi(DIAG_KEY));
    this.diag = d0 >= 3.5 && d0 <= 8 ? d0 : diagonalOl(screen.width, screen.height, window.devicePixelRatio || 1); // UY-PATCH (QA-021): noma’lum telefon — taxmin, 4.7″ emas
    this.fovQolda = new URLSearchParams(location.search).has('vrfov');
    this.buzilishAvtoOchiq = false; // FPS < 30 bo‘lsa buzilish pass'i o‘chiriladi (to‘g‘ridan-to‘g‘ri yo‘l, markaz siljishi saqlanadi)
    this.zMin = 2; this.sJoriy = null; this._sT = 0;
    let dw = null;
    try { dw = localStorage.getItem(DWELL_KEY); } catch (e) { /* e’tiborsiz */ }
    this.dwellVaqt = dw == null ? DWELL.boshlangich : dwellQirq(dw);
    this.dwell = new Dwell(this.dwellVaqt);
    this.menyuDwell = new Dwell(MENYU_HISTEREZIS.ochishS);
    this.menyuQurol = true;
    this.amallar = {}; // sahifadan: { topshiriq(), tekshir(), qayta() } — mashq.js beradi
    // Sxemadan avtomatik konfiguratsiya (stansiyalar, boshlang‘ich, snap); "vr" blokidagi xatolar — ogohlantirish, avtomatik ishlaydi
    this.konfig = vrKonfig(this.lab.sxema, this.lab.els, { stansiyaIdlar: v3d.stansiyaIdlar || [''], avto: !!v3d.avto });
    if (this.konfig.xatolar.length) console.warn(`VR konfig (${this.lab.sxema.id}): ${this.konfig.xatolar.join('; ')}`);
    this.mc = new MaslahatC();
    this.joylar = [];
    this.menyu = null;
    this.maqsad = null;
    this._f = new THREE.Vector3(); this._p = new THREE.Vector3(); this._p2 = new THREE.Vector3(); this._s = new THREE.Vector3();
    this.bosilgan = new Set();
    this._q = new THREE.Quaternion();
    this._yq = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector2();
    this.qur();
    v3d.vr = this;
  }

  // ---------- DOM ----------
  qur() {
    const ota = this.v.root.querySelector('.v3d');
    this.kirish = document.createElement('div');
    this.kirish.className = 'vr-kirish';
    this.kirish.hidden = true;
    ota.appendChild(this.kirish);
    this.qatlam = document.createElement('div');
    this.qatlam.className = 'vr-qatlam';
    this.qatlam.hidden = true;
    this.qatlam.innerHTML = `
      <div class="vr-koz chap"></div><div class="vr-koz ong"></div>
      <div class="vr-orta"></div>
      <i class="vr-halqa chap"></i><i class="vr-halqa ong"></i>
      <i class="vr-nishon chap"></i><i class="vr-nishon ong"></i>
      <div class="vr-qora"></div>
      <i class="vr-maska chap"></i><i class="vr-maska ong"></i>
      <p class="vr-xabar chap"></p><p class="vr-xabar ong"></p>`;
    this.qatlam.classList.toggle('vr-linza', !this.eski);
    ota.appendChild(this.qatlam);
    this.nishonlar = this.qatlam.querySelectorAll('.vr-nishon');
    this.halqalar = this.qatlam.querySelectorAll('.vr-halqa');
    this.kozlar = [...this.qatlam.querySelectorAll('.vr-koz')];
    this.qora = this.qatlam.querySelector('.vr-qora');
    this.xabarlar = this.qatlam.querySelectorAll('.vr-xabar');
    this.maskalar = this.qatlam.querySelectorAll('.vr-maska');
    if (this.v.sifat.debug) {
      // ?debug=1: geometriya paneli (chap yarim ichida) va principal point markerlari (qizil +)
      this.dbgEl = document.createElement('pre');
      this.dbgEl.className = 'vr-dbg';
      this.qatlam.appendChild(this.dbgEl);
      this.ppMarker = ['chap', 'ong'].map((k) => { const m = document.createElement('i'); m.className = `vr-pp ${k}`; this.qatlam.appendChild(m); return m; });
    }
    if (this.v.sifat.debug && this.eski) {
      // ?debug=1: FOV tez almashtirgichi (A/B; standart 75)
      const fb = document.createElement('div');
      fb.className = 'vr-fov-tugmalar';
      fb.innerHTML = [65, 70, 75, 80].map((f) => `<button type="button" data-fov="${f}">${f}°</button>`).join('');
      fb.addEventListener('pointerdown', (e) => e.stopPropagation());
      fb.addEventListener('pointerup', (e) => e.stopPropagation());
      fb.addEventListener('click', (e) => {
        const f = +e.target.dataset?.fov;
        if (!f) return;
        e.stopPropagation();
        this.fov = f;
        if (this.faol) { this.v.camera.fov = f; this.v.camera.updateProjectionMatrix(); }
        fb.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.fov === f));
      });
      this.qatlam.appendChild(fb);
      fb.querySelector(`[data-fov="${this.fov}"]`)?.classList.add('on');
    }
    this.matnlar();
    this.ochir = this.lab.on((tur, d) => { if (tur === 'xabar' && this.faol) this.xabar(d.matn); });
    this.qatlamHodisalari();
  }

  matnlar() {
    this.kirish.innerHTML = `
      <div class="vr-karta">
        <span class="eyebrow acc">// VR</span>
        <h3>${esc(t('vr.sarlavha'))}</h3>
        <button type="button" class="btn yashil vr-kir">${esc(t('vr.kirish'))}</button>
        <p>${esc(t('vr.matn'))}</p>
        <ul>
          <li>${esc(t('vr.q1'))}</li><li>${esc(t('vr.q2'))}</li><li>${esc(t('vr.q3'))}</li><li>${esc(t('vr.q4'))}</li>
          <li>${esc(t('vr.chiziq'))}</li>
          <li>${esc(t('vr.q6'))}</li>
        </ul>
        <label class="vr-ipd">${esc(t('vr.ipd'))}: <b>${this.ipdMm.toFixed(1)}</b> mm
          <input type="range" min="${IPD.min}" max="${IPD.max}" step="${IPD.qadam}" value="${this.ipdMm}">
        </label>
        <p class="vr-ipd-izoh">${esc(t('vr.ipd_izoh'))}</p>
        <label class="vr-ipd vr-diag">${esc(t('vr.diag'))}: <b>${this.diag.toFixed(1)}″</b>
          <select>${DIAGONALLAR.map((x) => `<option value="${x.d}">${esc(x.nom)} — ${x.d}″</option>`).join('')}<option value="qolda">${esc(t('vr.diag_boshqa'))}</option></select>
          <input type="number" min="3.5" max="8" step="0.1" value="${this.diag}" hidden>
        </label>
        <label class="vr-ipd vr-stereo">${esc(t('vr.stereo'))}:
          <select><option value="auto">${esc(t('vr.stereo_avto'))}</option>${[0, 0.1, 0.2, 0.3, 0.5, 0.75, 1].map((x) => `<option value="${x}">${Math.round(x * 100)}%</option>`).join('')}</select>
        </label>
        <p class="vr-ipd-izoh">${esc(t('vr.stereo_izoh'))}</p>
        <label class="vr-ipd vr-dwell">${esc(t('vr.dwell'))}: <b>${this.dwellVaqt.toFixed(1)}</b> s
          <input type="range" min="${DWELL.min}" max="${DWELL.max}" step="${DWELL.qadam}" value="${this.dwellVaqt}">
        </label>
      </div>
      <div class="vr-yoriq" hidden role="dialog" aria-modal="true">
        <div class="vr-karta">
          <span class="eyebrow acc">// VR</span>
          <h3 class="vr-yoriq-s"></h3>
          <p class="vr-yoriq-m"></p>
          <p class="vr-yoriq-u"></p>
          <p class="vr-ipd-izoh vr-yoriq-i"></p>
          <button type="button" class="btn yashil vr-davom"></button>
        </div>
      </div>`;
    this.yoriq = this.kirish.querySelector('.vr-yoriq');
    this.yoriq.querySelector('.vr-davom').addEventListener('click', () => {
      try { localStorage.setItem(YORIQ_KEY, '1'); } catch (e) { /* xotira yopiq — keyingi safar yana ko‘rsatiladi */ }
      this.yoriq.hidden = true;
      this.kir(); // shu bosishning o‘zida — iPhone sensor ruxsati foydalanuvchi harakati ichida so‘ralsin
    });
    const dinp = this.kirish.querySelector('.vr-dwell input');
    dinp.addEventListener('input', () => {
      this.dwellVaqt = dwellQirq(dinp.value);
      this.dwell.vaqt = this.dwellVaqt;
      this.kirish.querySelector('.vr-dwell b').textContent = this.dwellVaqt.toFixed(1);
      try { localStorage.setItem(DWELL_KEY, String(this.dwellVaqt)); } catch (e) { /* e’tiborsiz */ }
    });
    const inp = this.kirish.querySelector('.vr-ipd:not(.vr-dwell) input');
    inp.addEventListener('input', () => {
      this.ipdMm = ipdQirq(inp.value);
      this.kirish.querySelector('.vr-ipd b').textContent = this.ipdMm.toFixed(1);
      yoz(IPD_KEY, this.ipdMm);
    });
    this.kirish.querySelector('.vr-kir').addEventListener('click', () => this.kirishSorov());
    // Ekran diagonali: ro‘yxatdan yoki qo‘lda (fizik o‘lcham → linza o‘qi va principal point)
    const dsel = this.kirish.querySelector('.vr-diag select'), dinp2 = this.kirish.querySelector('.vr-diag input');
    const mos = DIAGONALLAR.find((x) => Math.abs(x.d - this.diag) < 0.01);
    dsel.value = mos ? String(mos.d) : 'qolda';
    dinp2.hidden = !!mos;
    const diagQoy = (v) => {
      const d = parseFloat(v);
      if (!(d >= 3.5 && d <= 8)) return;
      this.diag = d;
      yoz(DIAG_KEY, d);
      this.kirish.querySelector('.vr-diag b').textContent = `${d.toFixed(1)}″`;
    };
    dsel.addEventListener('change', () => { dinp2.hidden = dsel.value !== 'qolda'; if (dsel.value !== 'qolda') diagQoy(dsel.value); });
    dinp2.addEventListener('input', () => diagQoy(dinp2.value));
    // Stereo kuchi: Avto (disparitet byudjeti) yoki qo‘lda
    const ssel = this.kirish.querySelector('.vr-stereo select');
    ssel.value = this.prm.stereo === 'auto' ? 'auto' : String(this.prm.stereo);
    if (ssel.value === '' || ssel.selectedIndex < 0) ssel.value = 'auto';
    ssel.addEventListener('change', () => {
      this.prm.stereo = ssel.value === 'auto' ? 'auto' : +ssel.value;
      yoz(STEREO_KEY, ssel.value);
    });
  }

  /** «VR ga kirish»: iPhone brauzerida (bosh ekran ikonkasidan emas) avval bir martalik yo‘riqnoma, keyin VR. */
  kirishSorov() {
    let korilgan = false;
    try { korilgan = localStorage.getItem(YORIQ_KEY) === '1'; } catch (e) { /* e’tiborsiz */ }
    const nav = navigator;
    const tur = yoriqnomaTuri({ ua: nav.userAgent, touch: nav.maxTouchPoints || 0, korinish: joriyKorinish(window), korilgan });
    if (!tur) { this.kir(); return; }
    this.yoriq.querySelector('.vr-yoriq-s').textContent = t('vr.yoriq_sarlavha');
    this.yoriq.querySelector('.vr-yoriq-m').textContent = t(`vr.yoriq_${tur}`);
    this.yoriq.querySelector('.vr-yoriq-u').textContent = t('vr.yoriq_uygoq');
    this.yoriq.querySelector('.vr-yoriq-i').textContent = t('vr.yoriq_izoh');
    this.yoriq.querySelector('.vr-davom').textContent = t('vr.yoriq_davom');
    this.yoriq.dataset.tur = tur;
    this.yoriq.hidden = false;
  }

  /** VR rejimi tanlanganda kirish oynasini ko‘rsatish (hali stereo emas). */
  korsat(on) {
    if (!on && this.faol) this.chiq();
    this.kirish.hidden = !on || this.faol;
  }

  xabar(matn, ms = 3500) {
    this.xabarlar.forEach((x) => { x.textContent = matn; });
    clearTimeout(this._xt);
    this._xt = setTimeout(() => this.xabarlar.forEach((x) => { x.textContent = ''; }), ms);
  }

  // ---------- kirish / chiqish ----------
  // UY-PATCH: o.otish — uy xonalari orasida o‘tish: oldingi xonaning VR holati ({ uygoq, fsHaqiqiy }) uzatiladi.
  // To‘liq ekran, ekranni uyg‘oq tutish va sensor ruxsati qayta so‘ralmaydi (foydalanuvchi bosishisiz iOS/Android rad etadi).
  async kir(o = {}) {
    const otish = o.otish || null;
    // 0) Ekran o‘chib qolmasin (ko‘zoynak ichida ekranga tegib bo‘lmaydi): wakeLock yoki ko‘rinmas video.
    //    Birinchi await'dan OLDIN — iOS video play() ga faqat foydalanuvchi bosishi ichida ruxsat beradi. Xato bo‘lsa ham VR ochiladi.
    if (otish) this.uygoq = otish.uygoq || this.uygoq;
    else try {
      if (!this.uygoq) this.uygoq = new EkranUygoq({ jurnal: (m) => window.__xatoYoz?.(m) });
      this.uygoq.yoq();
    } catch (e) { /* e’tiborsiz */ }
    // 1) iPhone: harakat sensoriga ruxsat — faqat tugma bosilganda so‘raladi
    let ruxsat = true;
    const DOE = window.DeviceOrientationEvent;
    if (!otish && DOE && typeof DOE.requestPermission === 'function') {
      try { ruxsat = (await DOE.requestPermission()) === 'granted'; } catch (e) { ruxsat = false; }
    }
    // 2) Sahna to‘liq ekranga, landshaftga qulflash, ekran o‘chmasin (har biri ishlamasa ham davom etamiz)
    document.body.classList.add('vr-faol');
    this.fsHaqiqiy = otish ? !!otish.fsHaqiqiy : false;
    this.ios = iosmi(navigator.userAgent, navigator.maxTouchPoints || 0);
    if (!this.ios && !otish) {
      // Android/kompyuter: haqiqiy to‘liq ekran va landshaft qulfi (bor bo‘lsa). iPhone'da bu API'lar yo‘q — chaqirilmaydi.
      try {
        const el = document.documentElement;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (typeof req === 'function' && !(document.fullscreenElement || document.webkitFullscreenElement)) { await req.call(el); this.fsHaqiqiy = true; }
      } catch (e) { /* to‘liq ekransiz ishlaymiz */ }
      try { if (typeof screen.orientation?.lock === 'function') await screen.orientation.lock('landscape'); } catch (e) { /* qo‘llab-quvvatlanmasa — e’tiborsiz */ }
    }

    const cam = this.v.camera;
    this.eskiFov = cam.fov;
    cam.fov = this.fov;
    // Qorong‘i fon va past ekspozitsiya (?vr_dark=1): linza chetlarida «arvoh» va qo‘shilmaslik kamayadi
    if (this.prm.dark) {
      this._eskiFon = this.v.scene.background;
      this._eskiExp = this.v.renderer.toneMappingExposure;
      this.v.scene.background = new THREE.Color(0x0b0b10);
      this.v.renderer.toneMappingExposure = this.v.sifat.exp ?? 0.6;
    }
    this._fps = null;
    this._kirT = performance.now();
    if (!this.eski) {
      // Tiniqlik: VR da canvas qurilmaning o‘z piksel zichligida (kompozitor kattalashtirmasin), 3D moslashuvchan pr to‘xtatiladi —
      // VR o‘zining vr_res moslashuvini yuritadi (faqat FPS < 30 da, ≥ 2 s). Chiqishda tiklanadi.
      const r = this.v.renderer;
      this._eskiPr = r.getPixelRatio();
      this._eskiMoslash = this.v.moslash;
      this.v.moslash = null;
      this.vrResMax = this.prm.res ?? (r.capabilities.isWebGL2 ? 1 : 1.25); // WebGL1: RT MSAA yo‘q — FPS yetsa 1.25× supersampling
      this.vrRes = this.prm.res ?? 1;
      this.fill = this.prm.fill;
      this.resJurnal = [];
      this._yaxshiOyna = 0;
      this.prQoy();
    }
    this.sJoriy = null; this._sT = 0; this._zT = 0; // stereo kuchi yangi joyda qaytadan hisoblanadi
    this.chipM = { ochiq: false }; this.stPitch = 0; this.stansiya = null;
    this.boshYaw = yonalishBurchagi(THREE, cam.quaternion);
    const eu = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    this.yaw = eu.y; this.pitch = eu.x; // sensor yo‘q bo‘lsa — surish bilan qarash shu nuqtadan boshlanadi
    this.markazlashKerak = true;
    // Ruxsat javobi 'granted' bo‘lmasa ham (ba’zi brauzerlar 'prompt' qaytaradi) hodisalarni kutamiz: qaror — 1.2 s ichida haqiqiy ma’lumot kelishiga qarab
    this.sensor = 'kutilmoqda';
    this.oxirgi = null;
    this.v.controls.enabled = false;
    this.v.tween = null;
    this.joriyJoy = null;
    this.otish = false;
    this._oldT = 0;
    this.dwell.tozala();
    this.menyuDwell.tozala();
    this.menyuQurol = true;
    this.joylarQur();
    this.faol = true;
    this.kirish.hidden = true;
    this.qatlam.hidden = false;

    this._ori = (e) => { if (sensorMalumotimi(e)) { this.oxirgi = { a: e.alpha, b: e.beta, g: e.gamma }; this.sensor = 'bor'; } };
    window.addEventListener('deviceorientation', this._ori);
    clearTimeout(this._st);
    this._st = setTimeout(() => {
      if (this.faol && this.sensor !== 'bor') { this.sensor = 'yoq'; this.xabar(t(ruxsat ? 'vr.sensor_yoq' : 'vr.ruxsat_yoq')); }
    }, 1200);
    this._kd = (e) => this.tugma(e, true);
    this._ku = (e) => this.tugma(e, false);
    document.addEventListener('keydown', this._kd);
    document.addEventListener('keyup', this._ku);
    // UY-PATCH (QA-051): oyna fokusni yo‘qotsa keyup kelmaydi — bosilgan tugmalar tozalanadi (yurish «tiqilib» qolmasin)
    this._blur = () => this.bosilgan.clear();
    window.addEventListener('blur', this._blur);
    document.addEventListener('visibilitychange', this._blur);
    this._fs = () => { if (this.faol && this.fsHaqiqiy && !(document.fullscreenElement || document.webkitFullscreenElement)) this.chiq(); };
    document.addEventListener('fullscreenchange', this._fs);
    document.addEventListener('webkitfullscreenchange', this._fs);
    // Ko‘rinadigan maydon o‘zgarsa (panel chiqdi/yashirindi, burildi) — stereo qayta hisoblanadi
    this._ekran = () => this.ekranMoslash();
    this._ekranKech = () => { this.ekranMoslash(); clearTimeout(this._et); this._et = setTimeout(() => this.ekranMoslash(), 350); }; // iOS o‘lchamni kech beradi
    window.addEventListener('resize', this._ekran);
    window.addEventListener('orientationchange', this._ekranKech);
    window.visualViewport?.addEventListener('resize', this._ekran);
    window.visualViewport?.addEventListener('scroll', this._ekran);
    this.ekranMoslash();
    // Boshlang‘ich stansiya (avto sahna — shit, kadr shit o‘lchamidan; "vr".boshlangich bilan o‘zgartiriladi)
    if (this.konfig.boshlangich != null) this.joygaOt(this.konfig.boshlangich);
    this.xabar(t('vr.boshlandi'));
  }

  wsEl() { return this.v.root.closest('.ws') || this.v.root.parentElement; }

  /** VR sahnasi = ko‘rinadigan maydon (visualViewport / window.inner*), nominal ekran o‘lchami emas. */
  ekranMoslash() {
    if (!this.faol) return;
    const m = korinadiganMaydon(window);
    if (!m.w || !m.h) return;
    const ws = this.wsEl();
    if (ws) {
      ws.style.left = `${m.x}px`; ws.style.top = `${m.y}px`;
      ws.style.width = `${m.w}px`; ws.style.height = `${m.h}px`;
      ws.style.right = 'auto'; ws.style.bottom = 'auto';
    }
    this.maydon = m;
    this.qatlam.classList.toggle('vr-past', menyuTorlimi(m.h)); // ≤ 260 px — menyu ikki ustunli
    this.v.olcham();
    this.joylashuvYangila();
  }

  /** Linza rejimi: buzilish pass'i ishlaydimi (k1 > 0, FPS bo‘yicha avtomatik o‘chirilmagan). */
  buzilishYoqmi() { return !this.eski && this.prm.k1 > 0 && !this.buzilishAvtoOchiq; }

  /** Joriy fizik geometriya (CSS px va mm). */
  geom() {
    const W = this.qatlam.clientWidth || 1, H = this.qatlam.clientHeight || 1;
    const sv = stereoViewportlar(W, H);
    const e = ekranMm(this.diag, screen.width || W, screen.height || H);
    const ppm = e.L / e.Wmm;
    const ns = ndcShift(e.Wmm, this.ipdMm);
    const ndc = this.eski ? [0, 0] : [ns.chap, ns.ong];
    const hw = sv.chap[2];
    const ox = ndc.map((n) => (hw / 2) * (1 + n));
    const shape = this.prm.shape, fill = this.fill ?? this.prm.fill;
    // Yostiq chegaralari (mm, linza o‘qiga nisbatan): yarim ekran eni va balandligi — haqiqiy ko‘rinadigan viewport bo‘yicha
    const yostiq = yostiqChegaralar({ yarimEn: hw / ppm, balandlik: Math.min(e.Hmm, H / ppm), axisMm: ox[0] / ppm, f: this.prm.f, k1: this.prm.k1, fill });
    return {
      W, H, hw, vh: H, vp: [sv.chap, sv.ong], Wmm: e.Wmm, Hmm: e.Hmm, ppm, ndc, ox, cy: H / 2,
      f: this.prm.f, R: this.prm.r, k1: this.prm.k1, mask: this.prm.mask, ca: this.prm.ca,
      dpr: this.dprV(), vrRes: this.vrRes ?? 1, ndcShift: ns.chap, shape, fill, yostiq,
    };
  }

  /** Ekranda doira radiusining `ulush` qismi (linza o‘qidan) qaysi tan burchakka mos: RT yo‘lida d·g(d/f)/f (buzilish), aks holda d/f. */
  ulushTan(ulush, g = this.g || this.geom()) {
    const d = ulush * g.R;
    return (this.buzilishYoqmi() ? d * (1 + g.k1 * (d / g.f) ** 2 + LINZA.k2k1 * g.k1 * (d / g.f) ** 4) : d) / g.f;
  }

  /** VR uchun qurilma piksel zichligi (≤ 3): canvas va RT shu bo‘yicha — ekran fizik pikseli bilan 1:1. */
  dprV() { return Math.min(3, window.devicePixelRatio || 1); }

  /** Linza doirasi chetining tan burchagi (buzilmagan fazoda): RT yo‘li — R·g(R/f)/f, to‘g‘ridan-to‘g‘ri — R/f. */
  doiraTan(g = this.g || this.geom()) {
    return (this.buzilishYoqmi() ? rtYarim(g.R, g.f, g.k1, undefined, 1) : g.R) / g.f;
  }

  /** Ekranda linza o‘qidan d mm — qaysi tan (RT yo‘lida buzilish bilan: d·g(d/f)/f). */
  ekranMmTan(d, g = this.g || this.geom()) {
    return (this.buzilishYoqmi() ? d * gBuzilish(d / g.f, g.k1) : d) / g.f;
  }

  /** MENYU belgisi o‘qdan qancha pastda (tan): yostiq — pastki chetidan 8% ichkarida (0.92·Vv), doira — 0.85R. */
  markerTan(g = this.g || this.geom()) {
    if (g.shape === 'pillow') return this.ekranMmTan(0.92 * g.yostiq.Vv - 1.2, g); // belgi yarim balandligi ~1.2 mm
    return Math.tan(MARKER_PAST * Math.atan(this.doiraTan(g)));
  }

  /** Linza rejimida fizik vertikal FOV (gradus): to‘g‘ridan-to‘g‘ri yo‘l — viewport balandligi / f, RT yo‘li — 2·atan(S/f). */
  fizikFov(g = this.geom()) {
    if (this.buzilishYoqmi()) return (2 * Math.atan((g.shape === 'pillow' ? g.yostiq.Sy : rtYarim(g.R, g.f, g.k1)) / g.f)) / D2R;
    return (2 * Math.atan(g.vh / 2 / (g.ppm * g.f))) / D2R;
  }

  /** Nishon, aylana, xabarlar va maska — linza o‘qiga (eski rejimda CSS: yarim markazlari). */
  joylashuvYangila() {
    if (!this.faol) return;
    const g = this.geom();
    this.g = g;
    if (!this.eski) {
      if (!this.fovQolda) { this.v.camera.fov = this.fizikFov(g); this.v.camera.updateProjectionMatrix(); }
      const Rpx = g.R * g.ppm;
      [0, 1].forEach((i) => {
        const x = g.vp[i][0] + g.ox[i];
        for (const el of [this.nishonlar[i], this.halqalar[i]]) { el.style.left = `${x}px`; el.style.top = `${g.cy}px`; }
        const xb = this.xabarlar[i];
        xb.style.left = `${x - Rpx * 0.82}px`; xb.style.width = `${Rpx * 1.64}px`; xb.style.top = `${Math.max(4, g.cy - Rpx * 0.92)}px`;
        const mk = this.maskalar[i];
        mk.style.background = `radial-gradient(circle ${Rpx.toFixed(1)}px at ${g.ox[i].toFixed(1)}px ${g.cy.toFixed(1)}px, transparent ${(Rpx - 1).toFixed(1)}px, #000 ${Rpx.toFixed(1)}px)`;
      });
    }
    this.maskaYangila();
    this.prQoy();
  }

  /** CSS maska faqat to‘g‘ridan-to‘g‘ri linza yo‘lida (RT yo‘lida qora doira shader'da). */
  maskaYangila() {
    const kor = !this.eski && this.prm.mask && this.prm.shape === 'circle' && !this.buzilishYoqmi(); // yostiqda doira maskasi yo‘q
    this.maskalar.forEach((m) => { m.hidden = !kor; });
  }

  /** Stereo kuchi s: qo‘lda (0..1) yoki avtomatik (eng yaqin interaktiv obyekt Zmin bo‘yicha, yumshoq o‘zgaradi). */
  stereoKuchi(g = this.g || this.geom()) {
    if (this.prm.stereo !== 'auto') return this.prm.stereo;
    const maqsad = sAuto(g.Wmm, this.zMin, g.f, this.ipdMm / 1000);
    // Vaqtga bog‘liq yumshatish (τ ≈ 0.3 s): FPS dan qat’i nazar bir xil tezlikda; birinchi qiymat — darhol
    const now = performance.now(), dt = this._sT ? Math.min(1, (now - this._sT) / 1000) : 1;
    this._sT = now;
    this.sJoriy = this.sJoriy == null ? maqsad : this.sJoriy + (maqsad - this.sJoriy) * (1 - Math.exp(-dt / 0.3));
    return this.sJoriy;
  }

  // UY-PATCH: o.otish — boshqa xonaga o‘tish: to‘liq ekran, ekran uyg‘oqligi va landshaft qulfi YOPILMAYDI,
  // chiqqanda chaqirilmaydi; qaytaradi { uygoq, fsHaqiqiy } — yangi xonaning kir({ otish }) iga beriladi.
  chiq(o = {}) {
    if (!this.faol) return null;
    const otish = !!o.otish;
    this.faol = false;
    window.removeEventListener('deviceorientation', this._ori);
    document.removeEventListener('keydown', this._kd);
    document.removeEventListener('keyup', this._ku);
    window.removeEventListener('blur', this._blur); // UY-PATCH (QA-051)
    document.removeEventListener('visibilitychange', this._blur);
    document.removeEventListener('fullscreenchange', this._fs);
    document.removeEventListener('webkitfullscreenchange', this._fs);
    clearTimeout(this._st);
    clearTimeout(this._et);
    window.removeEventListener('resize', this._ekran);
    window.removeEventListener('orientationchange', this._ekranKech);
    window.visualViewport?.removeEventListener('resize', this._ekran);
    window.visualViewport?.removeEventListener('scroll', this._ekran);
    const ws = this.wsEl();
    if (ws) ['left', 'top', 'width', 'height', 'right', 'bottom'].forEach((k) => ws.style.removeProperty(k));
    this.qatlam.classList.remove('vr-past');
    this.bosilgan.clear();
    if (!otish) {
      try { if (typeof screen.orientation?.unlock === 'function') screen.orientation.unlock(); } catch (e) { /* e’tiborsiz */ }
      try { this.uygoq?.ochir(); } catch (e) { /* e’tiborsiz */ }
      if (this.fsHaqiqiy && (document.fullscreenElement || document.webkitFullscreenElement)) {
        try { (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {}); } catch (e) { /* e’tiborsiz */ }
      }
      document.body.classList.remove('vr-faol');
    }
    if (this._eskiPr != null) {
      this.v.renderer.setPixelRatio(this._eskiPr);
      this.v.moslash = this._eskiMoslash;
      this._eskiPr = null;
    }
    if (this._eskiExp != null) {
      this.v.scene.background = this._eskiFon;
      this.v.renderer.toneMappingExposure = this._eskiExp;
      this._eskiExp = null; this._eskiFon = null;
    }
    const cam = this.v.camera;
    cam.fov = this.eskiFov || 48;
    // OrbitControls kamera qarab turgan nuqtadan davom etsin (sakrab ketmasin)
    this.v.controls.target.copy(cam.position).add(this._v.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(0.6));
    this.v.controls.enabled = true;
    this.v.hover = null;
    this.v.holatYangila();
    this.menyuYop();
    this.belgilarniTozala();
    this.qora.classList.remove('on');
    this.halqalar.forEach((h) => h.classList.remove('on'));
    this.qatlam.hidden = true;
    this.kirish.hidden = otish;
    this.v.olcham();
    if (otish) { const h = { uygoq: this.uygoq, fsHaqiqiy: this.fsHaqiqiy }; this.uygoq = null; return h; }
    this.chiqqanda?.();
    return null;
  }

  // ---------- kiritish ----------
  tugma(e, bosildi) {
    const k = e.code;
    const bor = Object.values(KALIT).some((x) => x.includes(k));
    if (k === 'Escape' && bosildi) { this.chiq(); return; }
    if (!bor) return;
    if (bosildi && (e.ctrlKey || e.metaKey || e.altKey)) return; // UY-PATCH (QA-050): Ctrl/Cmd/Alt+… — brauzer yorlig‘i, VR pulti emas
    e.preventDefault();
    e.stopPropagation();
    if (bosildi) {
      if (this.bosilgan.has(k)) return; // avtomatik takrorlash
      this.bosilgan.add(k);
      if (KALIT.tanla.includes(k)) this.tanla();
      else if (KALIT.maslahat.includes(k)) this.maslahatC();
      else if (KALIT.markaz.includes(k)) this.markazla();
    } else this.bosilgan.delete(k);
  }

  qatlamHodisalari() {
    let bosh = null;
    this.qatlam.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.vr-chiq')) return; // «×» — o‘z bosilishi bilan ishlaydi, qatlam ushlab olmasin
      bosh = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: this.yaw, pitch: this.pitch };
      this._barmoq = true; // barmoq ekranda (surish) — dwell to‘xtaydi
      this.qatlam.setPointerCapture?.(e.pointerId);
    });
    this.qatlam.addEventListener('pointermove', (e) => {
      if (!bosh || this.sensor === 'bor') return;
      // Sensor yo‘q: surish bilan qarash
      const k = 0.005;
      this.yaw = bosh.yaw + (e.clientX - bosh.x) * k;
      this.pitch = Math.max(-1.45, Math.min(1.45, bosh.pitch + (e.clientY - bosh.y) * k));
    });
    const tugat = (e) => {
      this._barmoq = false;
      if (!bosh) return;
      const siljish = Math.hypot(e.clientX - bosh.x, e.clientY - bosh.y), vaqt = performance.now() - bosh.t;
      bosh = null;
      if (siljish > 10) return;
      if (vaqt > 700) this.markazla();
      else this.tanla();
    };
    this.qatlam.addEventListener('pointerup', tugat);
    this.qatlam.addEventListener('pointercancel', () => { bosh = null; this._barmoq = false; });
  }

  /** Tegish yoki pult A: nishon ostidagi maqsad (belgi, menyu, klemma — yopishish bilan). Dwell o‘sha maqsadni qayta bosmaydi. */
  tanla() {
    const m = this.maqsad;
    if (m) { this.dwell.qulfla(m.kalit); this.faollashtir(m); return; }
    if (this.menyu) { this.menyuYop(); return; }
    this.v.markazniBos(this.sahnaMaqsadi() || null); // simlar ham shu yerda (dwell ularni tanlamaydi)
  }

  markazla() {
    if (this.sensor === 'bor') { this.markazlashKerak = true; }
    else { this.yaw = this.boshYaw; this.pitch = 0; }
    this.xabar(t('vr.markazlandi'));
  }

  // ---------- har kadr ----------
  yangila(dt) {
    const cam = this.v.camera;
    if (this.sensor === 'bor' && this.oxirgi) {
      const orient = screen.orientation?.angle ?? window.orientation ?? 0;
      qurilmaKvaternioni(THREE, this.oxirgi.a, this.oxirgi.b, this.oxirgi.g, orient, this._q);
      if (this.markazlashKerak) { this.yawOff = markazlashBurchagi(THREE, this._q, this.boshYaw); this.markazlashKerak = false; }
      this._yq.setFromAxisAngle(Y, this.yawOff || 0);
      cam.quaternion.copy(this._yq).multiply(this._q);
    } else {
      cam.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    }
    // Yurish (pult joystick'i — klaviatura rejimi)
    const b = this.bosilgan;
    const has = (nom) => KALIT[nom].some((k) => b.has(k));
    let old = 0, yon = 0;
    if (has('oldinga')) old += 1;
    if (has('orqaga')) old -= 1;
    if (has('chap')) yon -= 1;
    if (has('ong')) yon += 1;
    if (has('chap2') || has('ong2')) {
      const s = has('chap2') ? -1 : 1;
      if (this.sensor === 'bor') yon += s;
      else this.yaw -= s * 1.6 * dt; // giroskopsiz — burilish
    }
    if (old || yon) {
      const yaw = yonalishBurchagi(THREE, cam.quaternion);
      const tez = 1.1 * dt;
      cam.position.x += (-Math.sin(yaw) * old + Math.cos(yaw) * yon) * tez;
      cam.position.z += (-Math.cos(yaw) * old - Math.sin(yaw) * yon) * tez;
      this.v.chegarala();
    }
    // Nazar: maqsadni topish, yoritish, dwell (haqiqiy vaqt bo‘yicha — sekin kadrlarda ham 1.2 s)
    const now = performance.now();
    const rdt = this._oldT ? Math.min(0.25, (now - this._oldT) / 1000) : 0;
    this._oldT = now;
    this.zMinYangila(now);
    this.fpsNazorat(now, rdt);
    this.nazarYangila(rdt);
  }

  /** Eng yaqin interaktiv obyekt (klemma, bosiladigan qurilma) gacha chuqurlik — ko‘rish markazi atrofida (≤ 30°). ~4 Hz. */
  zMinYangila(now) {
    if (this._zT && now - this._zT < 250) return;
    this._zT = now;
    const cam = this.v.camera;
    const f = this._f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let eng = Infinity;
    const tekshir = (p) => {
      const d = p.sub(cam.position);
      const z = d.dot(f);
      if (z > 0.05 && f.angleTo(d) < 30 * D2R && z < eng) eng = z;
    };
    for (const k of this.v.kl.values()) tekshir(k.hit.getWorldPosition(this._p));
    for (const m of this.v.bosiladigan) tekshir(m.getWorldPosition(this._p));
    this.zMin = Number.isFinite(eng) ? Math.max(0.2, eng) : 2;
  }

  /**
   * Buzilish pass'i FPS nazorati: 4 s kutishdan keyin 3 s davomida o‘rtacha kadr > 33.3 ms (FPS < 30) bo‘lsa — buzilish
   * avtomatik o‘chiriladi va to‘g‘ridan-to‘g‘ri (scissor) yo‘lga qaytiladi; principal point siljishi saqlanadi.
   */
  fpsNazorat(now, rdt) {
    if (!rdt) return;
    const f = this._fps || (this._fps = { t0: now, yig: 0, n: 0, ort: 0 });
    f.yig += rdt * 1000; f.n++;
    if (now - f.t0 < 2000) return; // 2 s oyna
    f.ort = f.yig / f.n;
    f.t0 = now; f.yig = 0; f.n = 0;
    if (this.eski || !this.prm.fpsNazorat || now - this._kirT < 3000) return; // kirish silkinishi hisobga kirmaydi
    if (f.ort > 1000 / 30) {
      this._yaxshiOyna = 0;
      if (this.vrRes > 0.75 + 1e-6) {
        // 1-qadam: piksel zichligini pasaytirish (0.85 qadam, eng kami 0.75)
        this.resQoy(Math.max(0.75, this.vrRes * 0.85), `FPS ${(1000 / f.ort).toFixed(0)} < 30`);
      } else if (this.buzilishYoqmi() && this.prm.shape === 'pillow' && (this.fill ?? this.prm.fill) > 0.9 + 1e-6) {
        // 2-qadam (yostiq): ko‘rinish balandligi (vr_fill) 0.9 gacha — RT kichrayadi
        const eski = this.fill ?? this.prm.fill;
        this.fill = 0.9;
        this.resJurnal.push(`${((now - this._kirT) / 1000).toFixed(0)}s: fill ${eski.toFixed(2)}→0.90 (FPS ${(1000 / f.ort).toFixed(0)} < 30)`);
        if (this.resJurnal.length > 3) this.resJurnal.shift();
        window.__xatoYoz?.(`VR fill ${eski.toFixed(2)} → 0.90 (FPS < 30)`);
        this.joylashuvYangila();
      } else if (this.buzilishYoqmi()) {
        // 3-qadam (zichlik va fill eng kamida): buzilish pass'ini o‘chirish — to‘g‘ridan-to‘g‘ri yo‘l, markaz siljishi saqlanadi
        this.buzilishAvtoOchiq = true;
        window.__xatoYoz?.(`VR: FPS ${(1000 / f.ort).toFixed(0)} < 30 — linza buzilishi o‘chirildi (to‘g‘ridan-to‘g‘ri yo‘l)`);
        this.joylashuvYangila();
      }
    } else if (f.ort < 1000 / 45 && this.vrRes < this.vrResMax - 1e-6) {
      // Zarurat o‘tdi: 2 ta ketma-ket oyna ≥ 45 FPS — qayta ko‘tarish (30…45 oralig‘i — histerezis, tebranmaydi)
      if (++this._yaxshiOyna >= 2) { this._yaxshiOyna = 0; this.resQoy(Math.min(this.vrResMax, this.vrRes / 0.85), `FPS ${(1000 / f.ort).toFixed(0)} ≥ 45`); }
    } else this._yaxshiOyna = 0;
  }

  /** vr_res o‘zgarishi: RT yo‘lida RT o‘lchami (keyingi kadr), to‘g‘ridan-to‘g‘ri yo‘lda renderer pixelRatio. Debug jurnaliga yoziladi. */
  resQoy(v, sabab) {
    const eski = this.vrRes;
    this.vrRes = +v.toFixed(3);
    this.resJurnal.push(`${((performance.now() - this._kirT) / 1000).toFixed(0)}s: ${eski.toFixed(2)}→${this.vrRes.toFixed(2)} (${sabab})`);
    if (this.resJurnal.length > 3) this.resJurnal.shift();
    window.__xatoYoz?.(`VR res ${eski.toFixed(2)} → ${this.vrRes.toFixed(2)} (${sabab})`);
    this.prQoy();
  }

  /** Renderer pixelRatio VR da: RT yo‘li — qurilma dpr (canvas native, RT o‘lchami vrRes bilan); to‘g‘ridan-to‘g‘ri — dpr·vrRes. */
  prQoy() {
    if (this.eski || !this.faol || this._eskiPr == null) return; // eski (half) rejim — pixelRatio o‘zgarmaydi
    const pr = this.dprV() * (this.buzilishYoqmi() ? 1 : Math.min(1, this.vrRes));
    if (Math.abs(this.v.renderer.getPixelRatio() - pr) > 1e-3) { this.v.renderer.setPixelRatio(pr); this.v.olcham(); }
  }

  // ---------- nazar bilan boshqarish ----------
  joylarQur() {
    this.belgilarniTozala();
    // Stansiyalar — sxemadan (vr-konfig.js): qisqa nom («Shit», «Kalit»; bir turda bir nechta — «Motor M2»)
    const nom = (s) => (s.matn ? (typeof s.matn === 'string' ? s.matn : tx(s.matn)) : `${t(s.kalit)}${s.qoshimcha ? ` ${s.qoshimcha}` : ''}`);
    this.joylar = this.konfig.stansiyalar.map((s) => ({ id: s.id, nom: nom(s) }));
    // Terminal yopishish radiusi (9–13 mm) — terminallar orasidagi masofadan (yoki "vr".snap_mm)
    const p = new THREE.Vector3();
    this.snapR = snapRadiuslari([...this.v.kl].map(([f, k]) => [f, k.hit.getWorldPosition(p).toArray()]), this.konfig.snapMm);
    // Chiqish — o‘rta chiziqdagi «×» o‘rniga: belgilar qatorida, nazar bilan (tasdiq menyusi orqali)
    if (!this.eski) this.joylar.push({ id: AMALLAR_ID, nom: '☰' }); // amallar menyusi (Topshiriq, Tekshirish…) — linza rejimida shu orqali
    this.joylar.push({ id: CHIQISH_ID, nom: '✕' });
    this.joylar.forEach((j) => { j.dom = this.belgiDom(j.nom, j.id === CHIQISH_ID ? 'joy chiqish' : 'joy'); });
    this.marker = this.eski ? null : { dom: this.belgiDom(t('vr.menyu'), 'marker') };
    this.panel = this.eski ? null : { dom: this.belgiDom('', 'panel'), t: 0 };
    if (!this.eski) {
      this.ishchiDbg = this.v.sifat.debug ? this.kozlar.map((k) => { const d = document.createElement('i'); d.className = 'vr-ishchi'; k.appendChild(d); return d; }) : null;
    }
  }

  belgiDom(matn, tur) {
    return this.kozlar.map((k) => {
      const d = document.createElement('span');
      d.className = `vr-belgi ${tur}`;
      d.textContent = matn;
      k.appendChild(d);
      return d;
    });
  }

  belgilarniTozala() { this.kozlar.forEach((k) => { k.textContent = ''; }); }

  /** Nazar uchun raycast ~20 Hz (har kadr emas): bosh harakati sekin, dwell 1.2 s — 50 ms kechikish sezilmaydi. */
  sahnaMaqsadiKesh() {
    const t = performance.now();
    if (!this._smK || t - this._smK.t > 50) this._smK = { t, u: this.sahnaMaqsadi() };
    return this._smK.u;
  }

  /** Markaziy nur ostidagi narsa; klemma kichik bo‘lgani uchun nishon atrofida yopishish ham bor. */
  sahnaMaqsadi() {
    const u = this.v.tanlaNdc(0, 0);
    if (u?.tur === 'kl') return u;
    return this.yopishish() || u;
  }

  yopishish() {
    const cam = this.v.camera;
    const f = this._f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let eng = null, engA = Infinity;
    for (const [full, k] of this.v.kl) {
      k.hit.getWorldPosition(this._p);
      const d = this._p.sub(cam.position);
      const L = d.length();
      if (L < 0.05 || L > 2.5) continue;
      const a = f.angleTo(d);
      const r = Math.max(k.hit.getWorldScale(this._s).x, this.snapR?.get(full) || 0); // hit sferasi yoki yopishish radiusi (9–13 mm)
      if (a < Math.atan2(r, L) + SNAP && a < engA) { engA = a; eng = full; }
    }
    return eng ? { tur: 'kl', full: eng } : null;
  }

  /** Dwell bilan bosiladigan sahna maqsadi kaliti (klemma yoki tugma/dastak). Simlar — yo‘q: nazar o‘tib ketganda tasodifan tanlanmasin. */
  bosKaliti(u) {
    if (!u) return null;
    if (u.tur === 'eshik') return `eshik:${u.to}`; // UY-PATCH: eshikka nazar (dwell) — o‘sha xonaga o‘tish
    // UY-PATCH v2/v3: stansiya halqasi, 3D tugma; panel — UV dagi vidjet (vidjet yo‘q joy — nishon emas); dwellYoq — modal fon
    if (u.tur === 'uy') { if (u.panel) { const w = u.uv ? u.vidjet?.(u.uv) : null; return w ? `uy:${u.id}:${w}` : null; } return u.dwellYoq ? null : `uy:${u.id}`; }
    if (u.tur === 'kl') return `kl:${u.full}`;
    if (u.tur !== 'bos') return null;
    const el = this.lab.elMap.get(u.el);
    // O‘zaro ta’sir turi umumiy ro‘yxatdan (vr-konfig.js OZARO): dwell bilan bosiladigani — kalit qaytariladi
    if (this.v.avto && u.model?.amalTop && u.uv) { const amal = u.model.amalTop(u.uv); if (amal) return OZARO[ozaroTuri(el, amal)]?.dwell ? `bos:${u.el}:${amal}` : null; }
    return el?.def.bosiladi && OZARO[ozaroTuri(el)]?.dwell ? `bos:${u.el}` : null;
  }

  nazarYangila(rdt) {
    const cam = this.v.camera;
    const f = this._f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const gYaw = Math.atan2(-f.x, -f.z), gPitch = Math.asin(Math.max(-1, Math.min(1, f.y)));
    this.gYaw = gYaw; this.gPitch = gPitch;
    if (!this.eski) { this.nazarYangilaLinza(rdt, gYaw, gPitch); return; }
    let yawY = JOY_YAW_YARIM, pitchY = JOY_PITCH_YARIM;
    if (this.eski) {
      const yaws = yoyBurchaklari(this.joylar.length, this.boshYaw, JOY_ORALIQ);
      this.joylar.forEach((j, i) => { j.yaw = yaws[i]; j.pitch = JOY_PITCH; });
    } else {
      // Linza doirasi ichida: 2 qator × 3 ustun (−11° va −18°; ±10°)
      const u = JOY_L.ustunlar.length;
      this.joylar.forEach((j, i) => { j.yaw = this.boshYaw + JOY_L.ustunlar[i % u]; j.pitch = JOY_L.qatorlar[Math.min(JOY_L.qatorlar.length - 1, Math.floor(i / u))]; });
      yawY = JOY_L.yawYarim; pitchY = JOY_L.pitchYarim;
    }

    let maqsad = null, u = null;
    if (this.menyu) {
      const m = this.menyu;
      const n = this.menyuNishon();
      // Ochilgandan keyingi birinchi kadr: nishon ostidagi tugma qulflanadi (ochilish kadrida dwell hali eski maqsadni ko‘rgan —
      // qulfni o‘sha yerda qo‘yilsa, u darhol yechilib, markazdagi tugma 1.2 s dan keyin o‘z-o‘zidan bajarilardi)
      if (m.yangi) { m.yangi = false; if (n.it) this.dwell.qulfla(`menyu:${n.it.k}`); }
      if (n.it) maqsad = { kalit: `menyu:${n.it.k}`, tur: 'menyu', it: n.it };
      m.tashqarida = n.ustida ? 0 : m.tashqarida + rdt;
      const h = menyuHolati({ ochiq: true }, gPitch / D2R, n.ustida);
      const yosh = performance.now() - m.ochildi < 300; // ochilgan zahoti joylashuv hali yangilanmagan bo‘lishi mumkin
      // Yopiladi: yuqoriga qaradi (≥ −25°) va panel ustida emas; yoki panel ko‘rinmay qolgancha uzoq (2.5 s) boshqa tomonga qaradi
      if (!yosh && (h.yopildi || m.tashqarida > 2.5)) { this.menyuYop(); maqsad = null; }
    } else {
      let j = this.joylar.find((x) => x.id !== this.joriyJoy && Math.abs(burchakFarqi(gYaw, x.yaw)) < yawY && Math.abs(gPitch - x.pitch) < pitchY);
      // O‘tishdan keyin yoy yangi yo‘nalishga qayta joylashadi va nazar uning o‘rtasiga tushishi mumkin —
      // ketma-ket o‘tib ketmaslik uchun belgilar nazar ulardan bir marta chiqmaguncha faol emas
      if (!j) this.joyKutish = false;
      else if (this.joyKutish) j = null;
      if (j) maqsad = { kalit: `joy:${j.id}`, tur: 'joy', j };
      else {
        u = this.sahnaMaqsadiKesh();
        const k = this.bosKaliti(u);
        if (k) maqsad = { kalit: k, tur: 'sahna', u };
      }
    }
    // Menyu amali / menyu yopilishi / o‘tishdan keyin nazar ostida turgan narsa tasodifan bosilmasin:
    // birinchi duch kelgan sahna maqsadi qulflanadi — tanlash uchun nazarni olib, qayta qaratish kerak
    if (this.keyinginiQulfla) {
      // Pauza davomida qulf doim nazar ostidagi JORIY sahna maqsadiga ko‘chadi (teleportdan keyingi oraliq kadrlarda kamera
      // yo‘nalishi hali eski — nur boshqa klemmaga tegadi; faqat birinchisini qulflash markazdagi klemmani qulfsiz qoldirib,
      // u o‘z-o‘zidan tanlanib qolardi). Pauza tugagach nazar ostidagi maqsad qulfli qoladi va flag yechiladi.
      const pauzada = performance.now() < (this.pauza || 0);
      if (maqsad?.tur === 'sahna') this.dwell.qulfla(maqsad.kalit);
      if (!pauzada && (!maqsad || maqsad.tur === 'sahna')) this.keyinginiQulfla = false;
    }
    this.maqsad = maqsad;
    const hover = maqsad?.tur === 'sahna' && maqsad.u.tur === 'kl' ? maqsad.u.full : null;
    if (hover !== this.v.hover) { this.v.hover = hover; this.v.holatYangila(); }

    const ishlaydi = this.faol && !this.otish && !this._barmoq && performance.now() >= (this.pauza || 0);
    let menyuP = 0;
    if (!this.menyu) {
      const h = menyuHolati({ ochiq: false, qurollangan: this.menyuQurol }, gPitch / D2R);
      this.menyuQurol = h.qurollangan;
      const r = this.menyuDwell.qadam(ishlaydi && h.sanash && !maqsad?.kalit?.startsWith('uy:') ? 'menyu' : null, rdt); // UY-PATCH v2: pol halqasiga qaralganda menyu ochilmaydi
      menyuP = r.progress;
      if (r.bajar) this.menyuOch();
    }
    const r = this.dwell.qadam(ishlaydi && maqsad ? maqsad.kalit : null, rdt);
    if (r.bajar && maqsad) this.faollashtir(maqsad);
    const p = Math.max(r.bajar ? 0 : r.progress, menyuP);
    this.halqalar.forEach((h) => {
      h.style.setProperty('--p', p.toFixed(3));
      h.classList.toggle('on', p > 0.02);
      h.classList.toggle('menyu', menyuP > r.progress);
    });
    this.nishonlar.forEach((n) => n.classList.toggle('faol', !!maqsad || !!u));
  }

  /** Linza rejimi: nazar — MENYU belgisi, ochiq chiplar, amallar paneli, sahna (klemma/tugma). */
  nazarYangilaLinza(rdt, gYaw, gPitch) {
    const now = performance.now();
    const cm = this.chipM || (this.chipM = { ochiq: false });
    const simQolda = !!this.lab.tanlangan; // sim ulash jarayoni (birinchi klemma tanlangan)
    this.markerPitch = (this.stPitch ?? 0) - Math.atan(this.markerTan());
    if (simQolda && cm.ochiq) this.chipYop();
    let maqsad = null, u = null;
    if (this.menyu) {
      const m = this.menyu;
      const n = this.menyuNishon();
      if (m.yangi) { m.yangi = false; if (n.it) this.dwell.qulfla(`menyu:${n.it.k}`); }
      if (n.it) maqsad = { kalit: `menyu:${n.it.k}`, tur: 'menyu', it: n.it };
      m.tashqarida = n.ustida ? 0 : m.tashqarida + rdt;
      const h = menyuHolati({ ochiq: true }, gPitch / D2R, n.ustida);
      if (now - m.ochildi >= 300 && (h.yopildi || m.tashqarida > 2.5)) { this.menyuYop(); maqsad = null; }
    } else if (cm.ochiq) {
      const j = this.joylar.find((x) => Math.abs(burchakFarqi(gYaw, x.yaw)) < CHIP_T.yaw && Math.abs(gPitch - x.pitch) < CHIP_T.pitch);
      if (j && j.id !== this.joriyJoy) maqsad = { kalit: `joy:${j.id}`, tur: 'joy', j };
      // menyu hududida (chiplar to‘ri + chet) qaralmasa — 1.5 s dan keyin yopiladi
      const pastki = cm.pitch - CHIP_T.qatorQadam * Math.max(0, (cm.qatorlar || 2) - 2); // ko‘p qatorli to‘r — hudud pastga cho‘ziladi
      const ichida = Math.abs(burchakFarqi(gYaw, cm.yaw)) < 22 * D2R && gPitch < cm.pitch + 10 * D2R && gPitch > pastki - 10 * D2R;
      cm.tashqarida = ichida ? 0 : cm.tashqarida + rdt;
      if (cm.tashqarida > CHIP_YOPISH_S) this.chipYop();
    } else if (Math.abs(gPitch - this.markerPitch) < 3.2 * D2R) {
      maqsad = { kalit: simQolda ? 'marker:bekor' : 'marker:menyu', tur: 'marker' }; // belgi nigoh ostida (yaw bo‘yicha ergashadi)
    } else {
      u = this.sahnaMaqsadiKesh();
      const k = this.bosKaliti(u);
      if (k) maqsad = { kalit: k, tur: 'sahna', u };
    }
    if (this.keyinginiQulfla) {
      // Pauza davomida qulf doim nazar ostidagi JORIY sahna maqsadiga ko‘chadi (teleportdan keyingi oraliq kadrlarda kamera
      // yo‘nalishi hali eski — nur boshqa klemmaga tegadi; faqat birinchisini qulflash markazdagi klemmani qulfsiz qoldirib,
      // u o‘z-o‘zidan tanlanib qolardi). Pauza tugagach nazar ostidagi maqsad qulfli qoladi va flag yechiladi.
      const pauzada = performance.now() < (this.pauza || 0);
      if (maqsad?.tur === 'sahna') this.dwell.qulfla(maqsad.kalit);
      if (!pauzada && (!maqsad || maqsad.tur === 'sahna')) this.keyinginiQulfla = false;
    }
    this.maqsad = maqsad;
    const hover = maqsad?.tur === 'sahna' && maqsad.u.tur === 'kl' ? maqsad.u.full : null;
    if (hover !== this.v.hover) { this.v.hover = hover; this.v.holatYangila(); }
    const inert = cm.ochiq && now - cm.t0 < CHIP_INERT_MS; // yangi ochilgan menyu — tasodifiy tanlov bo‘lmasin
    const ishlaydi = this.faol && !this.otish && !this._barmoq && now >= (this.pauza || 0) && !inert;
    let menyuP = 0;
    if (!this.menyu && !cm.ochiq && !simQolda) {
      // pastga qarash (≤ −30°, 0.6 s) — menyu; yopilgach qayta ochilishi uchun avval −25° dan yuqoriga (histerezis)
      const h = menyuHolati({ ochiq: false, qurollangan: this.menyuQurol }, gPitch / D2R, false, CHIP_MENYU);
      this.menyuQurol = h.qurollangan;
      this.menyuDwell.vaqt = CHIP_MENYU.ochishS;
      const r = this.menyuDwell.qadam(ishlaydi && h.sanash && maqsad?.tur !== 'marker' && !maqsad?.kalit?.startsWith('uy:') ? 'menyu' : null, rdt); // UY-PATCH v2
      menyuP = r.progress;
      if (r.bajar) this.chipOch();
    }
    const dwS = maqsad?.tur === 'sahna' && typeof maqsad.u?.dwellS === 'function' && maqsad.u.uv ? maqsad.u.dwellS(maqsad.u.uv) : null; // UY-PATCH v3: vidjetning o‘z dwell vaqti
    this.dwell.vaqt = maqsad?.tur === 'marker' ? MARKER_DWELL : dwS ?? this.dwellVaqt;
    const r = this.dwell.qadam(ishlaydi && maqsad ? maqsad.kalit : null, rdt);
    if (r.bajar && maqsad) this.faollashtir(maqsad);
    const p = Math.max(r.bajar ? 0 : r.progress, menyuP);
    this.halqalar.forEach((h) => {
      h.style.setProperty('--p', p.toFixed(3));
      h.classList.toggle('on', p > 0.02);
      h.classList.toggle('menyu', menyuP > r.progress || maqsad?.tur === 'marker');
    });
    this.nishonlar.forEach((n) => n.classList.toggle('faol', !!maqsad || !!u));
  }

  /** Chiplar menyusini ochish: qarash pastidagi yoyda (stansiya pitch'i − 35°, yoki undan ham pastda qaralsa — o‘sha yerda). */
  chipOch() {
    if (this.lab.tanlangan) return;
    const cm = this.chipM;
    cm.ochiq = true; cm.t0 = performance.now(); cm.tashqarida = 0;
    cm.yaw = this.gYaw ?? this.boshYaw;
    cm.pitch = Math.min(this.gPitch ?? 0, (this.stPitch ?? 0) - CHIP_T.past);
    const u = CHIP_T.ustun.length;
    cm.qatorlar = Math.ceil(this.joylar.length / u);
    this.joylar.forEach((j, i) => { j.yaw = cm.yaw + CHIP_T.ustun[i % u]; j.pitch = cm.pitch + CHIP_T.qator0 - CHIP_T.qatorQadam * Math.floor(i / u); });
    this.dwell.tozala();
    this.menyuDwell.tozala();
  }

  chipYop() {
    const cm = this.chipM;
    if (!cm?.ochiq) return;
    cm.ochiq = false;
    this.menyuQurol = false; // pastga qarab turaversa qayta ochilmasin
    this.dwell.tozala();
    this.pauza = performance.now() + 400;
  }

  faollashtir(m) {
    if (m.tur === 'sahna') this.v.markazniBos(m.u, { impulsMs: OZARO.lahzali.impulsMs });
    else if (m.tur === 'marker') {
      if (this.lab.tanlangan) { this.lab.bosh(); this.xabar(t('vr.bekor_qilindi')); } else this.chipOch();
    } else if (m.tur === 'joy') {
      if (!this.eski) this.chipYop(); // tanlangach darhol yopiladi
      if (m.j.id === CHIQISH_ID) this.menyuOch(['chiqish_ha', 'bekor']);
      else if (m.j.id === AMALLAR_ID) this.menyuOch();
      else this.joygaOt(m.j.id);
    }
    else if (m.tur === 'menyu') this.menyuBajar(m.it.k);
  }

  /** Belgilangan ko‘rinishga o‘tish: qisqa qorayish (~200 ms), uzluksiz harakatsiz — bosh aylanmasligi uchun. */
  joygaOt(id) {
    if (this.otish) return;
    // Linza rejimi: stansiya ≥ 1.0 m (eng yaqin obyekt disparitet byudjetiga sig‘sin); FOV — fizik (linza)
    // Linza rejimi: stansiya ishchi hududi (klemmalar, qurilmalar) linza doirasi diametrining ~70% ini egallasin;
    // yaqinlashganda stereo kuchi s avtomatik qayta hisoblanadi (disparitet byudjeti saqlanadi), qulaylik chegarasi 0.4 m
    const n = this.v.fokusNuqta(id, this.eski ? { vr: true, fov: this.fov, aspect: this.v.camera.aspect }
      : { vr: true, fov: this.v.camera.fov, aspect: this.v.camera.aspect, tanMaqsad: this.ulushTan(ISHCHI_ULUSH), min: ZMIN_QULAY, max: 1.8 });
    this.otish = true;
    this.qora.classList.add('on');
    setTimeout(() => {
      if (!this.faol) { this.otish = false; return; }
      const cam = this.v.camera;
      cam.position.copy(n.pos);
      this.v.chegarala();
      const d = n.nishon.clone().sub(cam.position);
      const yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      this.boshYaw = yaw; // yangi joyda «oldinga» — maqsad tomoni; belgilar yoyi ham shu tomonga
      this.stPitch = pitch; this.stansiya = id; // MENYU belgisi va chiplar yoyi shu qarash bo‘yicha
      this.ishchiChap = this.ishchiChapBurchak(id, yaw);
      if (this.sensor === 'bor') this.markazlashKerak = true;
      else { this.yaw = yaw; this.pitch = pitch; }
      this.joriyJoy = id;
      this.joyKutish = true;
      this.dwell.tozala();
      this.keyinginiQulfla = true;
      this.pauza = performance.now() + PAUZA_MS;
      setTimeout(() => { this.qora.classList.remove('on'); this.otish = false; }, 30);
    }, 110);
  }

  /** Stansiya ishchi hududining chap cheti — qarash yo‘nalishidan necha radian chapda (jahon paneli shundan tashqarida turadi). */
  ishchiChapBurchak(id, yaw) {
    const q = this.v.ishchiQutilar?.get(id);
    if (!q) return 0;
    const c = this.v.camera.position, v = new THREE.Vector3();
    let m = 0;
    for (let k = 0; k < 8; k++) {
      v.set(k & 1 ? q.max.x : q.min.x, k & 2 ? q.max.y : q.min.y, k & 4 ? q.max.z : q.min.z).sub(c);
      m = Math.max(m, burchakFarqi(Math.atan2(-v.x, -v.z), yaw));
    }
    return m;
  }

  menyuOch(elementlar = ['topshiriq', 'maslahat', 'tekshir', 'markaz', 'qayta', 'chiqish']) {
    this.menyuYop();
    // Panel nazar turgan nuqtada ochiladi — har bir ko‘z yarmining markazida. Ochilgan zahoti nishon ostidagi tugma
    // qulflanadi (tasodifan tanlanmasin; nazarYangila, m.yangi): tanlash uchun nazarni boshqa tugmaga olib, qaytib kelish kerak.
    const panellar = this.kozlar.map((k) => {
      const d = document.createElement('div');
      d.className = 'vr-menyu';
      k.appendChild(d);
      return d;
    });
    const items = elementlar.map((k) => ({
      k,
      dom: panellar.map((p) => {
        const b = document.createElement('span');
        b.className = 'vr-mt';
        b.dataset.k = k;
        b.textContent = t(`vr.m.${k}`);
        p.appendChild(b);
        return b;
      }),
    }));
    this.menyu = { yaw: this.gYaw ?? this.boshYaw, pitch: this.gPitch ?? 0, panellar, items, tashqarida: 0, ochildi: performance.now(), yangi: true };
    this.joylar.forEach((j) => j.dom.forEach((d) => { d.style.display = 'none'; }));
    this.dwell.tozala();
    this.belgilarJoyla();
  }

  /** Nishon (chap ko‘z yarmi markazi) qaysi menyu tugmasi ustida — ekrandagi haqiqiy joylashuv bo‘yicha (grid/ustun farqi yo‘q). */
  menyuNishon() {
    const m = this.menyu;
    if (!m || !this.faol) return { it: null, ustida: false };
    const koz = this.kozlar[0].getBoundingClientRect();
    // Nishon nuqtasi: eski rejimda yarim markazi, linza rejimida — linza o‘qi (principal point)
    const g = this.g;
    const cx = koz.left + (this.eski || !g ? koz.width / 2 : g.ox[0]), cy = koz.top + (this.eski || !g ? koz.height / 2 : g.cy);
    const ichi = (r, chet = 0) => r.width > 0 && cx >= r.left - chet && cx <= r.right + chet && cy >= r.top - chet && cy <= r.bottom + chet;
    const ustida = ichi(m.panellar[0].getBoundingClientRect(), MENYU_CHET);
    const it = ustida ? m.items.find((x) => ichi(x.dom[0].getBoundingClientRect())) || null : null;
    return { it, ustida };
  }

  menyuYop() {
    if (!this.menyu) return;
    this.menyu.panellar.forEach((p) => p.remove());
    this.menyu = null;
    this.menyuQurol = false; // qayta ochilishi uchun nazar avval −25° dan yuqoriga chiqsin (histerezis)
    this.dwell.tozala();
    this.keyinginiQulfla = true;
    this.pauza = performance.now() + PAUZA_MS;
  }

  menyuBajar(k) {
    // Qaytadan boshlash va chiqish — tasdiq bilan (telefon qutida: tasodifiy chiqish noqulay)
    if (k === 'qayta') { this.menyuOch(['qayta_ha', 'bekor']); return; }
    if (k === 'chiqish') { this.menyuOch(['chiqish_ha', 'bekor']); return; }
    if (k === 'maslahat') { this.menyuYop(); this.maslahatC(); return; }
    this.menyuYop();
    if (k === 'topshiriq') this.xabar(this.amallar.topshiriq ? this.amallar.topshiriq() : tx(this.lab.sxema.topshiriq), 9000);
    else if (k === 'tekshir') this.xabar(this.amallar.tekshir ? this.amallar.tekshir() : t(this.lab.tekshir().togri ? 'chk.togri' : 'vr.m.xato'), 7000);
    else if (k === 'markaz') this.markazla();
    else if (k === 'qayta_ha') { if (this.amallar.qayta) this.amallar.qayta(); else this.lab.qayta(); }
    else if (k === 'chiqish_ha') this.chiq();
    else if (k === 'javob_ha') { this.lab.javobniKorsat(); this.mc.tozala(); this.xabar(t('h.javob'), 5000); }
    else this.amallar.boshqa?.(k); // UY-PATCH: sahifaning o‘z menyu amallari (masalan «Keyingi xona», «Zalga»)
  }

  /**
   * C maslahati (pult C yoki ☰ → Maslahat): 1 — yo‘nalish (qurilmadan qurilmaga), 2 — aniq klemmalar (3D da belgilanadi),
   * 3 — to‘g‘ri javob (tasdiq bilan). 1–2 ham maslahat sifatida hisoblanadi (ball kamayadi). Keyingi sim ulangach — yana 1.
   */
  maslahatC() {
    const yoq = this.amallar?.maslahatYoq?.(); // UY-PATCH v3: imtihon rejimida maslahat yo‘q
    if (yoq) { this.xabar(yoq, 3000); return; }
    const lab = this.lab;
    const r = this.mc.bos(lab.sxema, lab.els, lab.simlar);
    if (!r.sim) { this.xabar(t('vr.mc.tayyor'), 6000); return; }
    if (r.daraja >= 3) { this.menyuOch(['javob_ha', 'bekor']); return; }
    const m = lab.maslahat(); // ball.maslahat +1 (sxema maslahatlari tugagan bo‘lsa — qo‘lda)
    if (!m.yangi) { lab.ball.maslahat++; lab.qoralamaniSaqla(); lab.emit('ozgardi', { sabab: 'maslahat' }); }
    const q = r.sim.orqali ? t('vr.mc.orqali', { q: r.sim.orqali }) : '';
    if (r.daraja === 1) {
      const qurilma = (full) => { const id = full.split('.')[0]; const j = this.joylar.find((x) => x.id === id); return j && !j.nom.includes(id) ? `${j.nom} ${id}` : id; };
      this.xabar(t('vr.mc.yonalish', { a: qurilma(r.sim.a), b: qurilma(r.sim.b), q }), 8000);
    } else {
      lab.belgilangan = { simlar: new Set(), klemmalar: new Set([r.sim.a, r.sim.b]) };
      lab.emit('ozgardi', { sabab: 'tanlov' });
      this.xabar(t('vr.mc.terminal', { a: lab.klemmaNomi(r.sim.a), b: lab.klemmaNomi(r.sim.b), q }), 9000);
    }
  }

  /** Jahon paneli matni: topshiriq qadamlari (simlar k/N, tok, tekshiruv), vaqt, ball, xato. */
  panelMatni() {
    const lab = this.lab, g = guruhlarHolati(lab.sxema, lab.els, lab.simlar);
    const tok = lab.quvvatBormi(), tamom = !!lab.ball.tugadi;
    const v = lab.vaqt(), vaqt = `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
    const q = (ok, matn) => `<li class="${ok ? 'ok' : ''}">${ok ? '✓' : '•'} ${esc(matn)}</li>`;
    return `<ol>${q(g.tayyor === g.jami, `${t('vr.p.qadam_ula')} ${g.tayyor}/${g.jami}`)}${q(tok, t('vr.p.qadam_tok'))}${q(tamom, t('vr.p.qadam_tekshir'))}</ol>`
      + `<p>${vaqt} · ${esc(t('vr.p.ball'))} ${lab.ballHisob()} · ${esc(t('vr.p.xato'))} ${lab.ball.xato}</p>`;
  }

  /** Belgilar va menyu: jahondagi nuqtani har bir ko‘z kamerasiga proyeksiya qilib, DOM'ni joylash. */
  belgilarJoyla() {
    if (!this.faol) return;
    if (!this.eski) { this.belgilarJoylaLinza(); return; }
    const W = this.qatlam.clientWidth, H = this.qatlam.clientHeight, w = W / 2;
    const cam = this.v.camera;
    const kameralar = [this.stereo.cameraL, this.stereo.cameraR];
    kameralar.forEach((c) => c.matrixWorldInverse.copy(c.matrixWorld).invert());
    const m = this.maqsad;
    const joyla = (dom, yaw, pitch, holat, masofa = BELGI_MASOFA) => {
      const p = this._p.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(masofa).add(cam.position);
      dom.forEach((d, i) => {
        const q = this._p2.copy(p).project(kameralar[i]);
        const x = ((q.x + 1) / 2) * w, y = ((1 - q.y) / 2) * H;
        // Yarim chetida qirqilib ko‘rinmasin: butunlay sig‘masa — yashiriladi
        const kor = q.z > -1 && q.z < 1 && this.sigadimi(d, x, y, w, H);
        d.style.display = kor ? '' : 'none';
        if (kor) d.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
        d.classList.toggle('faol', holat === 'faol');
        d.classList.toggle('xira', holat === 'xira');
      });
    };
    if (this.menyu) {
      const mn = this.menyu;
      joyla(mn.panellar, mn.yaw, mn.pitch, '', MENYU_MASOFA);
      mn.items.forEach((it) => it.dom.forEach((d) => d.classList.toggle('faol', m?.it === it)));
    } else this.joylar.forEach((j) => joyla(j.dom, j.yaw, j.pitch, j.id === this.joriyJoy ? 'xira' : m?.j === j ? 'faol' : ''));
  }

  /** Belgi (markazi x, y) o‘z ko‘z yarmiga (w × h) va — maska bo‘lsa — linza doirasiga to‘liq sig‘adimi. O‘lcham keshlanadi. */
  sigadimi(d, x, y, w, h, doira = null) {
    if (!d._olcham || !d._olcham[0] || d._matn !== d.textContent) { d._olcham = [d.offsetWidth, d.offsetHeight]; d._matn = d.textContent; }
    const [bw, bh] = d._olcham;
    // Hali o‘lchanmagan (display:none yoki matn yangilandi): bir kadr ko‘rinmas holda joylanadi — o‘lchab, keyin ko‘rsatiladi
    if (!bw && !bh) { d.style.visibility = 'hidden'; return true; }
    if (d.style.visibility) d.style.visibility = '';
    if (x - bw / 2 < 1 || x + bw / 2 > w - 1 || y - bh / 2 < 1 || y + bh / 2 > h - 1) return false;
    if (doira) {
      for (const [dx, dy] of [[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [-bw / 2, bh / 2], [bw / 2, bh / 2]]) {
        if (typeof doira === 'function' ? !doira(x + dx, y + dy) : Math.hypot(x + dx - doira.x, y + dy - doira.y) > doira.r) return false;
      }
    }
    return true;
  }

  /** Element burchaklari qayerda ko‘rinishi shart: yostiq — qora burchaklardan tashqarida (o‘rta chiziq/tashqi chetda qirqilmaydi), doira — R ichida. */
  korinishChegara(g, i, buz) {
    if (g.shape === 'pillow') {
      if (!buz) return null; // buzilishsiz — butun yarim ekran ko‘rinadi
      const k2 = LINZA.k2k1 * g.k1;
      return (px, py) => yostiqIchida((px - g.ox[i]) / g.ppm, (g.cy - py) / g.ppm, g.yostiq, g.f, g.k1, k2, i === 0, 0.02);
    }
    return g.mask ? { x: g.ox[i], y: g.cy, r: g.R * g.ppm } : null;
  }

  /** Linza rejimi: belgilar YO‘NALISH bo‘yicha (cheksizlikda, nol disparitet), har ko‘z kamerasi + buzilish orqali; doiradan tashqarisi yashirin. */
  belgilarJoylaLinza() {
    const g = this.g, L = this.linza;
    if (!g || !L) return;
    const buz = this.buzilishYoqmi();
    const m = this.maqsad;
    const dbg = !!this.v.sifat.debug;
    const ishchi = this.ishchiRamka(g, buz); // har ko‘zda ishchi hudud ramkasi (px), 8% kengaytirilgan
    this.ishchiDbg?.forEach((d, i) => {
      const r = ishchi[i];
      d.hidden = !r;
      if (r) Object.assign(d.style, { left: `${r.x0}px`, top: `${r.y0}px`, width: `${r.x1 - r.x0}px`, height: `${r.y1 - r.y0}px` });
    });
    // HUD qoidasi: element ramkasi ishchi hudud ramkasi bilan kesishmasin — kesishsa yashiriladi (debug: qizil, ko‘rinib turadi)
    const tekshir = (d, x, y, i) => {
      const r = ishchi[i];
      if (!r || !d._olcham) return true;
      const [bw, bh] = d._olcham;
      const kes = x + bw / 2 > r.x0 && x - bw / 2 < r.x1 && y + bh / 2 > r.y0 && y - bh / 2 < r.y1;
      d.classList.toggle('kesish', kes && dbg);
      return !kes || dbg;
    };
    // langar 'ong' — nuqta elementning O‘NG cheti (eni o‘lchanmaguncha ham joyi o‘zgarmaydi), aks holda markazi
    const joyla = (dom, yaw, pitch, holat, hud = true, langar = 'markaz') => {
      const dir = this._p.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const e = dom.map((d, i) => { const p = L.ekranda(dir, i, g, buz); return p && langar === 'ong' ? { x: p.x - (d._olcham?.[0] || 0) / 2, y: p.y } : p; });
      // Ikkala ko‘zda BIR XIL qaror: biror ko‘zga sig‘masa yoki ishchi hudud bilan kesishsa — ikkalasidan ham yashiriladi
      // (bitta ko‘zda ko‘rinib, ikkinchisida yo‘q element — binokulyar raqobat, ko‘z charchaydi). map — ikkalasi ham o‘lchansin.
      const kor = dom.map((d, i) => !!e[i] && this.sigadimi(d, e[i].x, e[i].y, g.hw, g.vh, this.korinishChegara(g, i, buz)) && (!hud || tekshir(d, e[i].x, e[i].y, i))).every(Boolean);
      dom.forEach((d, i) => {
        d.style.display = kor ? '' : 'none';
        if (kor) d.style.transform = `translate(${e[i].x.toFixed(1)}px, ${e[i].y.toFixed(1)}px) translate(-50%, -50%)`;
        d.classList.toggle('faol', holat === 'faol');
        d.classList.toggle('xira', holat === 'xira');
      });
    };
    const yashir = (dom) => dom.forEach((d) => { d.style.display = 'none'; });
    const cm = this.chipM || {};
    if (this.menyu) {
      // amallar paneli — faol muloqot yuzasi (nazar turgan joyda ochiladi, chiplar yoyi pastida); HUD qoidasidan tashqari
      const mn = this.menyu;
      joyla(mn.panellar, mn.yaw, mn.pitch, '', false);
      mn.items.forEach((it) => it.dom.forEach((d) => d.classList.toggle('faol', m?.it === it)));
    }
    // Chiplar faqat menyu ochiq bo‘lganda (standart holatda yashirin — ishchi hududni yopmaydi)
    this.joylar.forEach((j) => { if (cm.ochiq && !this.menyu) joyla(j.dom, j.yaw, j.pitch, m?.j === j ? 'faol' : j.id === this.joriyJoy ? 'xira' : ''); else yashir(j.dom); });
    // MENYU belgisi (sim qo‘lda — «✕» bekor qilish): nigoh ostida, doira pastida
    if (this.marker) {
      const sim = !!this.lab.tanlangan;
      const matn = sim ? '✕' : t('vr.menyu');
      this.marker.dom.forEach((d) => { if (d.textContent !== matn) d.textContent = matn; d.classList.toggle('bekor', sim); });
      if (cm.ochiq || this.menyu) yashir(this.marker.dom);
      else joyla(this.marker.dom, this.gYaw ?? 0, this.markerPitch ?? -0.4, m?.tur === 'marker' ? 'faol' : '');
    }
    // Jahon paneli: stansiyadan chapda (boshni burib o‘qiladi); HUD qoidasi — ishchi hudud bilan kesishsa yashirinadi
    if (this.panel) {
      const now = performance.now();
      if (now - this.panel.t > PANEL_MS) { this.panel.t = now; const h = this.panelMatni(); if (h !== this.panel.h) { this.panel.h = h; this.panel.dom.forEach((d) => { d.innerHTML = h; d._olcham = null; }); } }
      if (cm.ochiq || this.menyu) yashir(this.panel.dom);
      else {
        // Burchak bo‘yicha ishchi hududning chap chetidan tashqarida: panelning O‘NG cheti chetdan 2° chapda (kamida 20°)
        this.panelYaw = this.boshYaw + Math.max(PANEL_YAW, (this.ishchiChap ?? 0) + 2 * D2R);
        joyla(this.panel.dom, this.panelYaw, (this.stPitch ?? 0) + PANEL_PITCH, '', true, 'ong');
      }
    }
    // Xabarlar: ishchi hududdan yuqorida (pastki cheti ramka tepasida)
    [0, 1].forEach((i) => {
      const xb = this.xabarlar[i], r = ishchi[i];
      const Rpx = g.R * g.ppm;
      const past = Math.max(18, Math.min(g.cy - Rpx * 0.55, r ? r.y0 - 4 : Infinity));
      xb.style.top = 'auto';
      xb.style.bottom = `${(g.vh - past).toFixed(1)}px`;
    });
  }

  /**
   * Joriy stansiya ishchi hududining har ko‘zdagi ramkasi (px, ko‘z viewport'i ichida), ISHCHI_CHET (8%) kengaytirilgan.
   * Ishchi hudud — view3d.ishchiQutilar (klemmalar). Ulush — doira diametriga nisbatan (debug va sinov uchun).
   */
  ishchiRamka(g, buz) {
    const q = this.stansiya != null ? this.v.ishchiQutilar?.get(this.stansiya) : null;
    if (!q) { this.ishchiUlush = null; return [null, null]; }
    const L = this.linza, p = new THREE.Vector3();
    const natija = [0, 1].map((i) => {
      const c = L.kozlar[i];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        p.set(k & 1 ? q.max.x : q.min.x, k & 2 ? q.max.y : q.min.y, k & 4 ? q.max.z : q.min.z).sub(c.position).normalize();
        const e = L.ekranda(p, i, { ...g, mask: false }, buz);
        if (!e) return null;
        x0 = Math.min(x0, e.x); x1 = Math.max(x1, e.x); y0 = Math.min(y0, e.y); y1 = Math.max(y1, e.y);
      }
      return { x0, y0, x1, y1 };
    });
    const r0 = natija[0];
    this.ishchiUlush = r0 ? Math.max(r0.x1 - r0.x0, r0.y1 - r0.y0) / (2 * g.R * g.ppm) : null;
    return natija.map((r) => {
      if (!r) return null;
      const dx = ((r.x1 - r.x0) * ISHCHI_CHET) / 2, dy = ((r.y1 - r.y0) * ISHCHI_CHET) / 2;
      return { x0: r.x0 - dx, x1: r.x1 + dx, y0: r.y0 - dy, y1: r.y1 + dy };
    });
  }

  chiz() {
    const r = this.v.renderer, cam = this.v.camera, sah = this.v.scene;
    cam.updateMatrixWorld();
    if (!this.eski) {
      const g = this.g || this.geom();
      if (!this.linza) this.linza = new LinzaRender(r);
      const tikla = soyaBirMarta(r.shadowMap); // soya xaritasi bir kadrda bir marta
      this.sKadr = this.stereoKuchi(g);
      this.yolKadr = this.linza.chiz(sah, cam, g, this.sKadr * (this.ipdMm / 1000), this.buzilishYoqmi());
      tikla();
      r.setViewport(0, 0, g.W, g.H);
      this.belgilarJoyla();
      this.debugYangila(g);
      return;
    }
    // Eski yo‘l (?vr_center=half): THREE.StereoCamera, principal point — yarim markazida, kameralar orasi s·IPD
    this.sKadr = this.stereoKuchi();
    this.stereo.eyeSep = this.sKadr * (this.ipdMm / 1000);
    this.stereo.update(cam);
    const s = r.getSize(this._v2); // CSS px; setViewport/setScissor ularni joriy pixelRatio ga o‘zi ko‘paytiradi
    // Ikki yarim ekran ekran o‘rtasiga nisbatan simmetrik: kenglik toq bo‘lsa, o‘rtadagi 1 px ustun bo‘sh qoladi (markaz chizig‘i ostida)
    const vp = stereoViewportlar(s.x, s.y);
    const tikla = soyaBirMarta(r.shadowMap); // soya xaritasi faqat chap ko‘zda (bir marta) chiziladi, o‘ng ko‘z qayta ishlatadi
    r.setScissorTest(true);
    r.setScissor(...vp.chap); r.setViewport(...vp.chap);
    r.render(sah, this.stereo.cameraL);
    r.setScissor(...vp.ong); r.setViewport(...vp.ong);
    r.render(sah, this.stereo.cameraR);
    tikla();
    r.setScissorTest(false);
    r.setViewport(0, 0, s.x, s.y);
    this.belgilarJoyla(); // DOM belgilar (render chaqiruvlari o‘zgarmaydi)
    this.debugYangila(this.g || this.geom());
  }

  /** ?debug=1: geometriya va disparitet; principal point markerlari (kamera «oldinga» proyeksiyasi). */
  debugYangila(g) {
    if (!this.dbgEl) return;
    const t0 = performance.now();
    if (this._dbgT && t0 - this._dbgT < 250) return;
    this._dbgT = t0;
    const s = this.sKadr ?? 0, b = s * this.ipdMm; // mm
    const dFoiz = this.disparitetFoizi(g, s);
    const pp = [0, 1].map((i) => (this.eski ? null : this.linza?.oldingaEkranda(this.v.camera, i, g, this.buzilishYoqmi())));
    pp.forEach((p, i) => {
      const m = this.ppMarker[i];
      m.hidden = !p;
      if (p) { m.style.left = `${g.vp[i][0] + p.x}px`; m.style.top = `${p.y}px`; }
    });
    const ppNdc = pp[0] ? ((pp[0].x / g.hw) * 2 - 1).toFixed(3) : '–';
    this.dbgEl.textContent = [
      `rejim ${this.eski ? 'half (eski)' : 'lens'}  yo‘l ${this.yolKadr?.yol || 'stereo'}${this.yolKadr?.N ? ` RT ${this.yolKadr.RW}×${this.yolKadr.RH}` : ''}${this.buzilishAvtoOchiq ? ' (FPS<30: buzilish o‘chirildi)' : ''}`,
      `diag ${this.diag}″  Wmm ${g.Wmm.toFixed(1)}  ppm ${g.ppm.toFixed(2)}  IPD ${this.ipdMm}`,
      `ndcShift ${g.ndcShift.toFixed(3)}  pp ${ppNdc}  fov ${this.v.camera.fov.toFixed(1)}°`,
      `s ${this.prm.stereo === 'auto' ? 'auto ' : ''}${s.toFixed(3)}  b ${b.toFixed(1)} mm  Zmin ${this.zMin.toFixed(2)} m`,
      `disparitet ${dFoiz.toFixed(2)}% (yarim eni)`,
      `f ${g.f}  R ${g.R}  k1 ${g.k1}  mask ${+g.mask}  dark ${+this.prm.dark}  ca ${g.ca}`,
      this._fps ? `kadr ${this._fps.ort.toFixed(1)} ms` : '',
      ...this.tiniqlikQatorlar(g),
    ].join('\n');
  }

  /** ?debug=1: tiniqlik o‘lchovlari (pixelRatio, drawing buffer, RT haqiqiy/kerakli, filtr, MSAA, tekstura, vr_res jurnali). */
  tiniqlikQatorlar(g) {
    if (this.eski) return [];
    const r = this.v.renderer, gl = r.getContext(), rt = this.linza?.rt;
    const S = rtYarim(g.R, g.f, g.k1, undefined, LINZA_ZAXIRA);
    const yq = g.shape === 'pillow' ? yostiqRt(g.yostiq, g.ppm, g.dpr, 1) : null;
    const kerakli = yq ? yq.w : Math.ceil(2 * S * g.ppm * g.dpr);
    const N = this.yolKadr?.N || 0;
    const c = g.yostiq;
    const bosqich = this.buzilishAvtoOchiq ? 'buzilish o‘chiq' : (this.fill ?? this.prm.fill) < this.prm.fill - 1e-6 ? 'fill pasaytirilgan' : (this.vrRes ?? 1) < (this.prm.res ?? 1) - 1e-6 ? 'vr_res pasaytirilgan' : 'to‘liq';
    if (!this._texOlcham) {
      const t = [];
      this.v.scene.traverse((o) => { const mp = o.material?.map; if (mp?.image?.width && o.isMesh) t.push(mp.image.width * mp.image.height > 300000 ? `${mp.image.width}×${mp.image.height}` : null); });
      this._texOlcham = [...new Set(t.filter(Boolean))].slice(0, 4).join(' ');
    }
    return [
      `shakl ${g.shape}  fill ${(this.fill ?? g.fill).toFixed(2)}  bosqich: ${bosqich}  FPS ${this._fps?.ort ? (1000 / this._fps.ort).toFixed(0) : '–'}`,
      g.shape === 'pillow' ? `Vv ${c.Vv.toFixed(1)} Vo ${c.Vo.toFixed(1)} Vi ${c.Vi.toFixed(1)}  Sy ${c.Sy.toFixed(1)} So ${c.So.toFixed(1)} Si ${c.Si.toFixed(1)} mm` : '',
      g.shape === 'pillow' ? `o‘q: Vo ${c.Vo.toFixed(2)} mm = ndcShift'dan ${(g.ox[0] / g.ppm).toFixed(2)} mm` : '',
      `pr ${r.getPixelRatio()}  dpr ${window.devicePixelRatio}  buf ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}  ${this.v.sifat.nom}`,
      N ? `RT ${this.yolKadr.RW}×${this.yolKadr.RH} / kerakli ${kerakli}${yq ? `×${yq.h}` : ''} = ${(N / kerakli).toFixed(2)}  ${rt?.samples ? `MSAA ${rt.samples}×` : 'MSAA yo‘q'}  ${this.linza?.hdr ? 'HDR' : 'RGBA8'}  LINEAR, mipmap yo‘q`
        : `to‘g‘ridan-to‘g‘ri yo‘l: pr ${r.getPixelRatio()} / dpr ${g.dpr} = ${(r.getPixelRatio() / g.dpr).toFixed(2)}`,
      `vr_res ${(this.vrRes ?? 1).toFixed(2)} (max ${(this.vrResMax ?? 1).toFixed(2)})  aniso ${Math.min(8, r.capabilities.getMaxAnisotropy())}  tekstura ${this._texOlcham}`,
      ...(this.resJurnal || []).map((x) => `  ${x}`),
      this.ishchiUlush != null ? `ishchi hudud: ${(this.ishchiUlush * 100).toFixed(0)}% markaziy ko‘rinish (2R = ${2 * g.R} mm)` : '',
    ];
  }

  /** Eng yaqin obyekt (Zmin) disparitetining yarim ekran eniga nisbati (%), haqiqiy proyeksiya bo‘yicha. */
  disparitetFoizi(g, s = this.sKadr ?? 0) {
    const b = s * (this.ipdMm / 1000);
    if (!this.eski) return disparitetFoiz((g.f * b) / this.zMin, g.Wmm); // mm / tan = f
    // eski: StereoCamera (focus 10 m), FOV — kamera; P00 · b · (1/Z − 1/10) · 50
    const tanY = Math.tan((this.v.camera.fov * D2R) / 2), asp = this.v.camera.aspect;
    return (1 / (tanY * asp)) * b * (1 / this.zMin - 1 / 10) * 50;
  }

  yoqot() {
    this.chiq();
    this.linza?.yoqot();
    this.ochir?.();
    this.kirish.remove();
    this.qatlam.remove();
    this.v.vr = null;
  }
}
