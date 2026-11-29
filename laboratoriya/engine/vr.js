// VR rejimi: telefon VR ko‘zoynak (Shinecon turi) ichida — split-screen stereo, giroskop bilan qarash,
// ekran markazidagi nishon bilan tanlash. Mavjud 3D sahna (View3D) ustida ishlaydi: mantiq (Lab) o‘zgarmaydi.
//
// Boshqaruv:
//   qarash      — bosh (giroskop). Sensor yo‘q bo‘lsa — ekranni barmoq/sichqoncha bilan surish.
//   tanlash     — ekranga qisqa tegish (yoki ko‘zoynak tugmasi), pultda A (KeyE / KeyO).
//   markazlash  — ekranni uzoq bosib turish, pultda Menyu (KeyG / KeyM).
//   yurish      — pult joystick'i: W/S, I/K — oldinga/orqaga; A/D — yon qadam; J/L — yon qadam (giroskop yo‘q bo‘lsa burilish).
//   maslahat    — pultda C (KeyT / KeyH).   chiqish — «×» tugmasi yoki Esc.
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
import * as THREE from 'three';
import { t, tx } from './i18n.js';
import { Dwell, DWELL, dwellQirq, burchakFarqi, yoyBurchaklari } from './nazar.js';
import { EkranUygoq } from './uygoq.js';
import { stereoViewportlar, soyaBirMarta } from './render-sozlama.js';
import { iosmi, joriyKorinish, yoriqnomaTuri, korinadiganMaydon, menyuTorlimi, menyuHolati, MENYU_HISTEREZIS } from './vr-ekran.js';
import { qurilmaKvaternioni, yonalishBurchagi, markazlashBurchagi, sensorMalumotimi, IPD, ipdQirq } from './vr-matematika.js';

const IPD_KEY = 'energyvibe-vr-ipd';
const DWELL_KEY = 'energyvibe-vr-dwell';
const YORIQ_KEY = 'energyvibe-vr-yoriqnoma'; // iOS: «Bosh ekranga qo‘shish» yo‘riqnomasi ko‘rildi (Davom etish)
const D2R = Math.PI / 180;
const SNAP = 1.5 * D2R;                      // klemmaga yopishish: nishon atrofidagi qo‘shimcha qabul burchagi
const JOY_PITCH = -22 * D2R, JOY_ORALIQ = 20 * D2R, JOY_YAW_YARIM = 6.5 * D2R, JOY_PITCH_YARIM = 4.5 * D2R;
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
    let saqlangan = null;
    try { saqlangan = localStorage.getItem(IPD_KEY); } catch (e) { /* xotira yopiq — boshlang‘ich qiymat */ }
    this.ipdMm = saqlangan == null ? IPD.boshlangich : ipdQirq(saqlangan); // eski 55–75 qiymatlar ham oraliqqa qirqiladi
    let dw = null;
    try { dw = localStorage.getItem(DWELL_KEY); } catch (e) { /* e’tiborsiz */ }
    this.dwellVaqt = dw == null ? DWELL.boshlangich : dwellQirq(dw);
    this.dwell = new Dwell(this.dwellVaqt);
    this.menyuDwell = new Dwell(MENYU_HISTEREZIS.ochishS);
    this.menyuQurol = true;
    this.amallar = {}; // sahifadan: { topshiriq(), tekshir(), qayta() } — mashq.js beradi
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
      <p class="vr-xabar chap"></p><p class="vr-xabar ong"></p>
      <button type="button" class="vr-chiq" aria-label="×">×</button>`;
    ota.appendChild(this.qatlam);
    this.nishonlar = this.qatlam.querySelectorAll('.vr-nishon');
    this.halqalar = this.qatlam.querySelectorAll('.vr-halqa');
    this.kozlar = [...this.qatlam.querySelectorAll('.vr-koz')];
    this.qora = this.qatlam.querySelector('.vr-qora');
    this.xabarlar = this.qatlam.querySelectorAll('.vr-xabar');
    this.qatlam.querySelector('.vr-chiq').addEventListener('click', (e) => { e.stopPropagation(); this.chiq(); });
    if (this.v.sifat.debug) {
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
      try { localStorage.setItem(IPD_KEY, String(this.ipdMm)); } catch (e) { /* e’tiborsiz */ }
    });
    this.kirish.querySelector('.vr-kir').addEventListener('click', () => this.kirishSorov());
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
  async kir() {
    // 0) Ekran o‘chib qolmasin (ko‘zoynak ichida ekranga tegib bo‘lmaydi): wakeLock yoki ko‘rinmas video.
    //    Birinchi await'dan OLDIN — iOS video play() ga faqat foydalanuvchi bosishi ichida ruxsat beradi. Xato bo‘lsa ham VR ochiladi.
    try {
      if (!this.uygoq) this.uygoq = new EkranUygoq({ jurnal: (m) => window.__xatoYoz?.(m) });
      this.uygoq.yoq();
    } catch (e) { /* e’tiborsiz */ }
    // 1) iPhone: harakat sensoriga ruxsat — faqat tugma bosilganda so‘raladi
    let ruxsat = true;
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      try { ruxsat = (await DOE.requestPermission()) === 'granted'; } catch (e) { ruxsat = false; }
    }
    // 2) Sahna to‘liq ekranga, landshaftga qulflash, ekran o‘chmasin (har biri ishlamasa ham davom etamiz)
    document.body.classList.add('vr-faol');
    this.fsHaqiqiy = false;
    this.ios = iosmi(navigator.userAgent, navigator.maxTouchPoints || 0);
    if (!this.ios) {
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
  }

  chiq() {
    if (!this.faol) return;
    this.faol = false;
    window.removeEventListener('deviceorientation', this._ori);
    document.removeEventListener('keydown', this._kd);
    document.removeEventListener('keyup', this._ku);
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
    try { if (typeof screen.orientation?.unlock === 'function') screen.orientation.unlock(); } catch (e) { /* e’tiborsiz */ }
    try { this.uygoq?.ochir(); } catch (e) { /* e’tiborsiz */ }
    if (this.fsHaqiqiy && (document.fullscreenElement || document.webkitFullscreenElement)) {
      try { (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {}); } catch (e) { /* e’tiborsiz */ }
    }
    document.body.classList.remove('vr-faol');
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
    this.kirish.hidden = false;
    this.v.olcham();
    this.chiqqanda?.();
  }

  // ---------- kiritish ----------
  tugma(e, bosildi) {
    const k = e.code;
    const bor = Object.values(KALIT).some((x) => x.includes(k));
    if (k === 'Escape' && bosildi) { this.chiq(); return; }
    if (!bor) return;
    e.preventDefault();
    e.stopPropagation();
    if (bosildi) {
      if (this.bosilgan.has(k)) return; // avtomatik takrorlash
      this.bosilgan.add(k);
      if (KALIT.tanla.includes(k)) this.tanla();
      else if (KALIT.maslahat.includes(k)) this.xabar(this.lab.maslahat().matn);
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
    this.nazarYangila(rdt);
  }

  // ---------- nazar bilan boshqarish ----------
  joylarQur() {
    this.belgilarniTozala();
    const chiplar = [...this.v.root.querySelectorAll('.v3d-fokus [data-fokus]')];
    // Qisqa yorliq: «SHIT · Q1» → «SHIT» (belgilar bir-birini to‘smasin)
    this.joylar = chiplar.map((b) => ({ id: b.dataset.fokus, nom: b.textContent.replace(/\s+/g, ' ').trim().split(' · ')[0] }));
    this.joylar.forEach((j) => { j.dom = this.belgiDom(j.nom, 'joy'); });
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
      const r = k.hit.getWorldScale(this._s).x; // hit sferasi radiusi (jahon birligida)
      if (a < Math.atan2(r, L) + SNAP && a < engA) { engA = a; eng = full; }
    }
    return eng ? { tur: 'kl', full: eng } : null;
  }

  /** Dwell bilan bosiladigan sahna maqsadi kaliti (klemma yoki tugma/dastak). Simlar — yo‘q: nazar o‘tib ketganda tasodifan tanlanmasin. */
  bosKaliti(u) {
    if (!u) return null;
    if (u.tur === 'kl') return `kl:${u.full}`;
    if (u.tur !== 'bos') return null;
    const el = this.lab.elMap.get(u.el);
    if (this.v.avto && u.model?.amalTop && u.uv) { const amal = u.model.amalTop(u.uv); if (amal) return `bos:${u.el}:${amal}`; }
    return el?.def.bosiladi ? `bos:${u.el}` : null;
  }

  nazarYangila(rdt) {
    const cam = this.v.camera;
    const f = this._f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const gYaw = Math.atan2(-f.x, -f.z), gPitch = Math.asin(Math.max(-1, Math.min(1, f.y)));
    this.gYaw = gYaw; this.gPitch = gPitch;
    const yaws = yoyBurchaklari(this.joylar.length, this.boshYaw, JOY_ORALIQ);
    this.joylar.forEach((j, i) => { j.yaw = yaws[i]; j.pitch = JOY_PITCH; });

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
      let j = this.joylar.find((x) => x.id !== this.joriyJoy && Math.abs(burchakFarqi(gYaw, x.yaw)) < JOY_YAW_YARIM && Math.abs(gPitch - x.pitch) < JOY_PITCH_YARIM);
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
      if (!maqsad) this.keyinginiQulfla = false;
      else if (maqsad.tur === 'sahna') { this.dwell.qulfla(maqsad.kalit); this.keyinginiQulfla = false; }
    }
    this.maqsad = maqsad;
    const hover = maqsad?.tur === 'sahna' && maqsad.u.tur === 'kl' ? maqsad.u.full : null;
    if (hover !== this.v.hover) { this.v.hover = hover; this.v.holatYangila(); }

    const ishlaydi = this.faol && !this.otish && !this._barmoq && performance.now() >= (this.pauza || 0);
    let menyuP = 0;
    if (!this.menyu) {
      const h = menyuHolati({ ochiq: false, qurollangan: this.menyuQurol }, gPitch / D2R);
      this.menyuQurol = h.qurollangan;
      const r = this.menyuDwell.qadam(ishlaydi && h.sanash ? 'menyu' : null, rdt);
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

  faollashtir(m) {
    if (m.tur === 'sahna') this.v.markazniBos(m.u);
    else if (m.tur === 'joy') this.joygaOt(m.j.id);
    else if (m.tur === 'menyu') this.menyuBajar(m.it.k);
  }

  /** Belgilangan ko‘rinishga o‘tish: qisqa qorayish (~200 ms), uzluksiz harakatsiz — bosh aylanmasligi uchun. */
  joygaOt(id) {
    if (this.otish) return;
    const n = this.v.fokusNuqta(id, { vr: true, fov: this.fov, aspect: this.v.camera.aspect });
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

  menyuOch(elementlar = ['topshiriq', 'tekshir', 'markaz', 'qayta', 'chiqish']) {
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
    const cx = koz.left + koz.width / 2, cy = koz.top + koz.height / 2;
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
    this.menyuYop();
    if (k === 'topshiriq') this.xabar(this.amallar.topshiriq ? this.amallar.topshiriq() : tx(this.lab.sxema.topshiriq), 9000);
    else if (k === 'tekshir') this.xabar(this.amallar.tekshir ? this.amallar.tekshir() : t(this.lab.tekshir().togri ? 'chk.togri' : 'vr.m.xato'), 7000);
    else if (k === 'markaz') this.markazla();
    else if (k === 'qayta_ha') { if (this.amallar.qayta) this.amallar.qayta(); else this.lab.qayta(); }
    else if (k === 'chiqish_ha') this.chiq();
  }

  /** Belgilar va menyu: jahondagi nuqtani har bir ko‘z kamerasiga proyeksiya qilib, DOM'ni joylash. */
  belgilarJoyla() {
    if (!this.faol) return;
    const W = this.qatlam.clientWidth, H = this.qatlam.clientHeight, w = W / 2;
    const cam = this.v.camera;
    const kameralar = [this.stereo.cameraL, this.stereo.cameraR];
    kameralar.forEach((c) => c.matrixWorldInverse.copy(c.matrixWorld).invert());
    const m = this.maqsad;
    const joyla = (dom, yaw, pitch, holat, masofa = BELGI_MASOFA) => {
      const p = this._p.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(masofa).add(cam.position);
      dom.forEach((d, i) => {
        const q = this._p2.copy(p).project(kameralar[i]);
        const kor = q.z > -1 && q.z < 1 && Math.abs(q.x) < 1.3 && Math.abs(q.y) < 1.3;
        d.style.display = kor ? '' : 'none';
        if (kor) d.style.transform = `translate(${(((q.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - q.y) / 2) * H).toFixed(1)}px) translate(-50%, -50%)`;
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

  chiz() {
    const r = this.v.renderer, cam = this.v.camera, sah = this.v.scene;
    cam.updateMatrixWorld();
    this.stereo.eyeSep = this.ipdMm / 1000;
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
  }

  yoqot() {
    this.chiq();
    this.ochir?.();
    this.kirish.remove();
    this.qatlam.remove();
    this.v.vr = null;
  }
}
