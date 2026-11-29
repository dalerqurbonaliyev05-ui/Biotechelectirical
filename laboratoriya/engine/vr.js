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
// Belgilar va menyu DOM orqali, har bir ko‘zga proyeksiya qilib chiziladi — sahnaga mesh qo‘shilmaydi (draw call o‘zgarmaydi).
// Tugma kodlari: docs/vr-pult-spec.md, 4-bo‘lim (KeyboardEvent.code).
import * as THREE from 'three';
import { t, tx } from './i18n.js';
import { Dwell, DWELL, dwellQirq, burchakFarqi, yoyBurchaklari } from './nazar.js';
import { qurilmaKvaternioni, yonalishBurchagi, markazlashBurchagi, sensorMalumotimi, IPD, ipdQirq } from './vr-matematika.js';

const IPD_KEY = 'energyvibe-vr-ipd';
const DWELL_KEY = 'energyvibe-vr-dwell';
const D2R = Math.PI / 180;
const SNAP = 1.5 * D2R;                      // klemmaga yopishish: nishon atrofidagi qo‘shimcha qabul burchagi
const JOY_PITCH = -22 * D2R, JOY_ORALIQ = 20 * D2R, JOY_YAW_YARIM = 6.5 * D2R, JOY_PITCH_YARIM = 4.5 * D2R;
const MENYU_OCH = -35 * D2R, MENYU_OCH_S = 1.5;
const MENYU_OSTI = 6 * D2R, MENYU_QADAM = 6.5 * D2R, MENYU_YAW_YARIM = 12 * D2R, MENYU_PITCH_YARIM = 3 * D2R;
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
    this.fov = parseFloat(new URLSearchParams(location.search).get('vrfov')) || 80;
    let saqlangan = null;
    try { saqlangan = localStorage.getItem(IPD_KEY); } catch (e) { /* xotira yopiq — boshlang‘ich qiymat */ }
    this.ipdMm = saqlangan == null ? IPD.boshlangich : ipdQirq(saqlangan); // eski 55–75 qiymatlar ham oraliqqa qirqiladi
    let dw = null;
    try { dw = localStorage.getItem(DWELL_KEY); } catch (e) { /* e’tiborsiz */ }
    this.dwellVaqt = dw == null ? DWELL.boshlangich : dwellQirq(dw);
    this.dwell = new Dwell(this.dwellVaqt);
    this.menyuDwell = new Dwell(MENYU_OCH_S);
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
      </div>`;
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
    this.kirish.querySelector('.vr-kir').addEventListener('click', () => this.kir());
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
    // 1) iPhone: harakat sensoriga ruxsat — faqat tugma bosilganda va birinchi bo‘lib so‘raladi
    let ruxsat = true;
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      try { ruxsat = (await DOE.requestPermission()) === 'granted'; } catch (e) { ruxsat = false; }
    }
    // 2) Sahna to‘liq ekranga, landshaftga qulflash, ekran o‘chmasin (har biri ishlamasa ham davom etamiz)
    document.body.classList.add('vr-faol');
    this.fsHaqiqiy = false;
    try {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req && !(document.fullscreenElement || document.webkitFullscreenElement)) { await req.call(el); this.fsHaqiqiy = true; }
    } catch (e) { /* iPhone: to‘liq ekransiz ishlaymiz */ }
    try { await screen.orientation?.lock?.('landscape'); } catch (e) { /* qo‘llab-quvvatlanmasa — e’tiborsiz */ }
    try { this.wake = await navigator.wakeLock?.request('screen'); } catch (e) { this.wake = null; }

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
    this.v.olcham();
    this.xabar(t('vr.boshlandi'));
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
    this.bosilgan.clear();
    try { screen.orientation?.unlock?.(); } catch (e) { /* e’tiborsiz */ }
    try { this.wake?.release?.(); } catch (e) { /* e’tiborsiz */ }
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
      const dy = Math.abs(burchakFarqi(gYaw, m.yaw));
      const it = dy < MENYU_YAW_YARIM ? m.items.find((x) => Math.abs(gPitch - x.pitch) < MENYU_PITCH_YARIM) : null;
      if (it) maqsad = { kalit: `menyu:${it.k}`, tur: 'menyu', it };
      const ichida = dy < 2 * MENYU_YAW_YARIM && gPitch < m.items[0].pitch + 0.15 && gPitch > m.items[m.items.length - 1].pitch - 0.2;
      m.tashqarida = ichida ? 0 : m.tashqarida + rdt;
      if (m.tashqarida > 2.5) this.menyuYop(); // menyudan uzoq vaqt boshqa tomonga qaradi — yopiladi
    } else {
      let j = this.joylar.find((x) => x.id !== this.joriyJoy && Math.abs(burchakFarqi(gYaw, x.yaw)) < JOY_YAW_YARIM && Math.abs(gPitch - x.pitch) < JOY_PITCH_YARIM);
      // O‘tishdan keyin yoy yangi yo‘nalishga qayta joylashadi va nazar uning o‘rtasiga tushishi mumkin —
      // ketma-ket o‘tib ketmaslik uchun belgilar nazar ulardan bir marta chiqmaguncha faol emas
      if (!j) this.joyKutish = false;
      else if (this.joyKutish) j = null;
      if (j) maqsad = { kalit: `joy:${j.id}`, tur: 'joy', j };
      else {
        u = this.sahnaMaqsadi();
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
      const r = this.menyuDwell.qadam(ishlaydi && gPitch <= MENYU_OCH ? 'menyu' : null, rdt);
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
    const n = this.v.fokusNuqta(id);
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
    // Menyu nazar turgan joydan biroz yuqorida ochiladi: eng pastki element nazardan 6° yuqorida,
    // qolganlari undan yuqoriga — ochilgan zahoti hech biri tasodifan tanlanmaydi, ko‘zni ozgina ko‘tarib tanlanadi
    const pastki = Math.min((this.gPitch ?? 0) + MENYU_OSTI, 60 * D2R - (elementlar.length - 1) * MENYU_QADAM);
    const items = elementlar.map((k, i) => ({ k, pitch: pastki + (elementlar.length - 1 - i) * MENYU_QADAM }));
    items.forEach((it) => { it.dom = this.belgiDom(t(`vr.m.${it.k}`), 'menyu'); });
    this.menyu = { yaw: this.gYaw ?? this.boshYaw, items, tashqarida: 0 };
    this.joylar.forEach((j) => j.dom.forEach((d) => { d.style.display = 'none'; }));
    this.dwell.tozala();
  }

  menyuYop() {
    if (!this.menyu) return;
    this.menyu.items.forEach((it) => it.dom.forEach((d) => d.remove()));
    this.menyu = null;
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
    const joyla = (dom, yaw, pitch, holat) => {
      const p = this._p.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(BELGI_MASOFA).add(cam.position);
      dom.forEach((d, i) => {
        const q = this._p2.copy(p).project(kameralar[i]);
        const kor = q.z > -1 && q.z < 1 && Math.abs(q.x) < 1.3 && Math.abs(q.y) < 1.3;
        d.style.display = kor ? '' : 'none';
        if (kor) d.style.transform = `translate(${(((q.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - q.y) / 2) * H).toFixed(1)}px) translate(-50%, -50%)`;
        d.classList.toggle('faol', holat === 'faol');
        d.classList.toggle('xira', holat === 'xira');
      });
    };
    if (this.menyu) this.menyu.items.forEach((it) => joyla(it.dom, this.menyu.yaw, it.pitch, m?.it === it ? 'faol' : ''));
    else this.joylar.forEach((j) => joyla(j.dom, j.yaw, j.pitch, j.id === this.joriyJoy ? 'xira' : m?.j === j ? 'faol' : ''));
  }

  chiz() {
    const r = this.v.renderer, cam = this.v.camera, sah = this.v.scene;
    cam.updateMatrixWorld();
    this.stereo.eyeSep = this.ipdMm / 1000;
    this.stereo.update(cam);
    const s = r.getSize(this._v2);
    const w = Math.floor(s.x / 2), h = s.y;
    r.setScissorTest(true);
    r.setScissor(0, 0, w, h); r.setViewport(0, 0, w, h);
    r.render(sah, this.stereo.cameraL);
    // Ikki yarim ekran ekran o‘rtasiga nisbatan simmetrik: kenglik toq bo‘lsa, o‘rtadagi 1 px ustun bo‘sh qoladi (markaz chizig‘i ostida)
    r.setScissor(s.x - w, 0, w, h); r.setViewport(s.x - w, 0, w, h);
    r.render(sah, this.stereo.cameraR);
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
