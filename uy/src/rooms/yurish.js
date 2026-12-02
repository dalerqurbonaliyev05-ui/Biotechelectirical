// Qarash bilan yurish: layout stansiyalari grafi (S1↔S2↔S3, S2↔S4, S2↔S5), pol halqalari (Ø 0.5 m) + nom yozuvi,
// halqaga nazar (MAVJUD Dwell, `uy:halqa:<id>` kaliti) → kamera «rig»i GSAP bilan siljiydi (glide: 0.8 s power2.inOut,
// balandlik doimiy 1.60 m, burilish YO‘Q, vinyetka 0 → 0.35 → 0). Dwell yoyi (3D) — faqat ko‘rinish: progress Dwell'dan
// o‘qiladi, nazar chiqsa GSAP bilan 0.2 s da bo‘shaydi. Kadr — View3D.kadr() ichida (bitta render sikli), onUpdate'siz,
// har kadr xotira ajratilmaydi. Tajriba (standart o‘chiq): «Joyida yurish» (DeviceMotion qadamlari), «bosh egish bilan yurish».
import * as THREE from 'three';
import { qoshnilar, stansiyaNuqta, engYaqinStansiya, sahnaX } from './layout.js';
import { gsapTayyor, tweenlarniOchir } from '../animatsiya.js';

const HALQA_R = 0.25; // Ø 0.5 m
const YOZUV_Y = 1.12; // nom yozuvi balandligi — unga qarash pastga −30° dan kam (MENYU ishorasi bilan to‘qnashmaydi)
const HALQA_PREFIKS = 'halqa:';
const QADAM = { chegara: 2.2, oraliq: 380, juft: 1300 }; // m/s², ms

/** Qarash yo‘nalishiga eng mos qo‘shni (yaw farqi < 40°), yo‘q bo‘lsa null. Sof. */
export function yonalishdagiQoshni(L, joriy, x, z, yaw) {
  let eng = null, engA = 40 * Math.PI / 180;
  for (const id of qoshnilar(L, joriy)) {
    const p = stansiyaNuqta(L, id);
    const a = Math.atan2(-(p.x - x), -(p.z - z));
    const d = Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)));
    if (d < engA) { engA = d; eng = id; }
  }
  return eng;
}

function yozuvKanvas(matn, rang) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 384;
  const x = c.getContext('2d');
  // yuqori 256×128 — yozuv
  x.fillStyle = 'rgba(16,21,27,0.88)';
  x.beginPath(); x.roundRect ? x.roundRect(6, 14, 244, 100, 18) : x.rect(6, 14, 244, 100); x.fill();
  x.strokeStyle = rang; x.lineWidth = 5; x.stroke();
  x.fillStyle = '#fff'; x.textAlign = 'center';
  x.font = 'bold 40px system-ui, sans-serif'; x.fillText(String(matn[0]), 128, 58);
  x.font = '30px system-ui, sans-serif'; x.fillText(String(matn[1]).slice(0, 14), 128, 98);
  // pastki 256×256 — halqa rasmi (markazi shaffof)
  x.strokeStyle = rang; x.lineWidth = 26;
  x.beginPath(); x.arc(128, 256, 112, 0, Math.PI * 2); x.stroke();
  x.fillStyle = `${rang}33`; x.beginPath(); x.arc(128, 256, 98, 0, Math.PI * 2); x.fill();
  return c;
}

/** Bitta stansiya belgisi: pol halqasi (disk, nazar nishoni) + tik nom yozuvi — BITTA mesh, bitta draw call. */
function belgiQur(L, s, rang) {
  const c = yozuvKanvas([s.id, s.nom], rang);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
  const p = [], uv = [], ix = [];
  // disk (pol, y = 0.012): uv pastki kvadratga (v ∈ [0, 2/3])
  const seg = 32;
  p.push(0, 0.012, 0); uv.push(0.5, 1 / 3);
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI * 2, cx = Math.cos(t), cz = Math.sin(t);
    p.push(cx * HALQA_R, 0.012, cz * HALQA_R); uv.push(0.5 + cx * 0.5, 1 / 3 - cz * (1 / 3));
  }
  for (let i = 1; i <= seg; i++) ix.push(0, i + 1, i);
  // yozuv (tik, +z ga qaragan; mesh y bo‘yicha buriladi): 0.5 × 0.25 m, uv yuqori 1/3
  const b = p.length / 3, w = 0.5, h = 0.25;
  p.push(-w / 2, YOZUV_Y - h / 2, 0, w / 2, YOZUV_Y - h / 2, 0, w / 2, YOZUV_Y + h / 2, 0, -w / 2, YOZUV_Y + h / 2, 0);
  uv.push(0, 2 / 3, 1, 2 / 3, 1, 1, 0, 1);
  ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tx, transparent: true, alphaTest: 0.04, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  m.position.set(sahnaX(L, s.x), 0, s.z);
  m.renderOrder = 2;
  m.userData = { tur: 'uy', id: `${HALQA_PREFIKS}${s.id}` };
  m.name = `uy-halqa-${s.id}`;
  return { m, c, tx };
}

export class Yurish {
  /**
   * v — View3D, L — layout, sozlama — Sozlamalar, vrOl — () => VRRejim (View3D dan keyin yaratiladi).
   */
  constructor(v, L, sozlama, vrOl) {
    this.v = v; this.L = L; this.sozlama = sozlama; this.vrOl = vrOl;
    this.koz = L.koz ?? 1.6;
    this.rig = new THREE.Group(); // kamera rig'i: GSAP faqat shuni siljitadi, kamera kadr() da ergashadi (VR runtime kamerani jahon fazosida ishlatadi)
    this.rig.name = 'uy-rig';
    this.rig.position.copy(v.camera.position);
    this._oldin = new THREE.Vector3().copy(this.rig.position);
    this._d = new THREE.Vector3();
    this.vin = { o: 0 }; // vinyetka (0…0.35)
    this.yoy = { p: 0 }; // dwell yoyi (0…1)
    this.glide = null;
    this.belgilar = new Map();
    const rang = L.palitra.hud;
    for (const s of L.stansiyalar) {
      const b = belgiQur(L, s, rang);
      this.belgilar.set(s.id, b);
      v.scene.add(b.m);
      v.bosiladigan.push(b.m);
    }
    // Dwell yoyi: halqa atrofida, drawRange bilan to‘ladi (geometriya qayta yaratilmaydi)
    const yg = new THREE.RingGeometry(HALQA_R + 0.01, HALQA_R + 0.055, 48, 1, Math.PI / 2, -Math.PI * 2);
    yg.rotateX(-Math.PI / 2);
    this.yoyMesh = new THREE.Mesh(yg, new THREE.MeshBasicMaterial({ color: L.palitra.aksent, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.yoyMesh.position.y = 0.016;
    this.yoyMesh.renderOrder = 3;
    this.yoyMesh.visible = false;
    this.yoyMesh.name = 'uy-dwell-yoyi';
    this.yoyN = yg.index.count;
    v.scene.add(this.yoyMesh, this.rig);
    this.joriy = engYaqinStansiya(L, v.camera.position.x, v.camera.position.z) || L.boshlangich;
    this.korinishYangila();
    this._tekT = 0;
    this.vinDom = [];
    this.qadamlar = [];
    this._harakat = (e) => this.harakatHodisa(e);
  }

  /** Ko‘rinadigan halqalar: joriy stansiyaning qo‘shnilari (+ stansiyadan uzoqda bo‘lsa — joriy ham). Yashirinlari 2-qatlamga (nur ham tegmaydi). */
  korinishYangila() {
    const cam = this.v.camera.position;
    const q = new Set(qoshnilar(this.L, this.joriy));
    const jp = stansiyaNuqta(this.L, this.joriy);
    if (jp && Math.hypot(jp.x - cam.x, jp.z - cam.z) > 0.35) q.add(this.joriy);
    for (const [id, b] of this.belgilar) {
      const kor = q.has(id);
      b.m.visible = kor;
      b.m.layers.set(kor ? 0 : 2);
      if (kor) b.m.rotation.y = Math.atan2(cam.x - b.m.position.x, cam.z - b.m.position.z); // yozuv kameraga qaraydi
    }
  }

  /** Halqa (yoki 3D nishon) bosildi / dwell bajarildi. */
  bosildi(id) {
    if (!id.startsWith(HALQA_PREFIKS)) return false;
    this.bor(id.slice(HALQA_PREFIKS.length));
    return true;
  }

  /** Stansiyaga GSAP glide. Qaytaradi: Promise (tugaganda). */
  bor(id) {
    const to = stansiyaNuqta(this.L, id);
    if (!to || this.glide) return Promise.resolve(false);
    const cam = this.v.camera.position;
    this.rig.position.copy(cam);
    this._oldin.copy(cam);
    const d = this.sozlama.glideS();
    const vr = this.vrOl?.();
    if (vr) { vr.dwell.tozala(); vr.keyinginiQulfla = true; vr.pauza = performance.now() + d * 1000 + 250; } // glide paytida tasodifiy tanlov yo‘q
    this.yoy.p = 0; this.yoyMesh.visible = false;
    const vinyetka = this.sozlama.get().vinyetka && d > 0.05;
    if (vinyetka) this.vinTayyorla();
    return new Promise((ok) => {
      const tugadi = () => {
        this.glide = null;
        this.harakatQadam(); // oxirgi nuqta aniq
        this.vin.o = 0; this.vinQoy();
        this.joriy = id;
        this.korinishYangila();
        ok(true);
      };
      const g = gsapTayyor();
      if (!g) { this.rig.position.set(to.x, to.y, to.z); this.glide = { tl: null }; tugadi(); return; }
      const tl = g.timeline({ onComplete: tugadi });
      tl.to(this.rig.position, { x: to.x, y: to.y, z: to.z, duration: d, ease: 'power2.inOut' }, 0);
      if (vinyetka) tl.to(this.vin, { o: 0.35, duration: d * 0.35, ease: 'power1.out' }, 0).to(this.vin, { o: 0, duration: d * 0.35, ease: 'power1.in' }, d * 0.65);
      this.glide = { tl, to: id };
    });
  }

  /** Rig → kamera: farq qo‘shiladi (OrbitControls nishoni ham — kompyuterda burilish saqlanadi). */
  harakatQadam() {
    const d = this._d.subVectors(this.rig.position, this._oldin);
    if (d.lengthSq() === 0) return;
    this.v.camera.position.add(d);
    if (!this.vrOl?.()?.faol) this.v.controls.target.add(d);
    this._oldin.copy(this.rig.position);
  }

  vinTayyorla() {
    const vr = this.vrOl?.();
    const joylar = vr?.faol ? vr.kozlar : [this.v.root.querySelector('.v3d')];
    this.vinDom = joylar.filter(Boolean).map((k, i) => {
      let el = k.querySelector(':scope > .uy-vin');
      if (!el) { el = document.createElement('i'); el.className = 'uy-vin'; k.appendChild(el); }
      // VR: vinyetka markazi — linza o‘qi (har ko‘z)
      if (vr?.faol && vr.g && k.clientWidth) el.style.setProperty('--vx', `${((vr.g.ox[i] / k.clientWidth) * 100).toFixed(1)}%`);
      else el.style.removeProperty('--vx');
      return el;
    });
  }

  vinQoy() {
    const o = this.vin.o;
    if (o === this._vinO) return;
    this._vinO = o;
    for (const el of this.vinDom) el.style.opacity = o > 0.001 ? o.toFixed(3) : '0';
  }

  /** Har kadr (View3D.kadr → kadrOldi). */
  kadr(dt, now) {
    if (this.glide) { this.harakatQadam(); this.vinQoy(); }
    const vr = this.vrOl?.();
    // Dwell yoyi: progress — VR ning o‘sha Dwell'idan (bitta mexanizm), GSAP faqat bo‘shatishda
    const k = vr?.faol ? vr.maqsad?.kalit : null;
    const halqa = k && k.startsWith(`uy:${HALQA_PREFIKS}`) ? this.belgilar.get(k.slice(3 + HALQA_PREFIKS.length)) : null;
    if (halqa && !this.glide) {
      tweenlarniOchir(this.yoy);
      this.yoy.p = Math.min(1, vr.dwell.t / Math.max(0.05, vr.dwell.vaqt));
      this.yoyMesh.position.x = halqa.m.position.x; this.yoyMesh.position.z = halqa.m.position.z;
    } else if (this.yoy.p > 0 && !this.yoy.bosh) {
      const g = gsapTayyor();
      if (g) { this.yoy.bosh = true; g.to(this.yoy, { p: 0, duration: 0.2, ease: 'power1.out', onComplete: () => { this.yoy.bosh = false; } }); } else this.yoy.p = 0;
    }
    if (halqa) this.yoy.bosh = false;
    const n = Math.round((this.yoy.p * this.yoyN) / 6) * 6;
    this.yoyMesh.visible = n > 0;
    this.yoyMesh.geometry.setDrawRange(0, n);
    // Teleport (chiplar) yoki kompyuterda sichqoncha bilan surilgandan keyin joriy stansiya — eng yaqini (~4 Hz)
    if (!this.glide && now - this._tekT > 250) {
      this._tekT = now;
      const c = this.v.camera.position;
      const yaqin = engYaqinStansiya(this.L, c.x, c.z);
      if (yaqin && yaqin !== this.joriy) { this.joriy = yaqin; this.korinishYangila(); } else if (vr?.faol || this._oxKor !== this.joriy) { this.korinishYangila(); this._oxKor = this.joriy; }
      if (this.sozlama.get().boshEgish && vr?.faol) this.boshEgishQadam(now);
    }
  }

  // ---------- tajriba rejimlari (standart o‘chiq) ----------
  /** «Joyida yurish»: iOS ruxsati tugma bosilganda so‘raladi (DeviceMotionEvent.requestPermission). */
  static async harakatRuxsati() {
    const D = typeof DeviceMotionEvent !== 'undefined' ? DeviceMotionEvent : null;
    if (!D) return 'yoq';
    if (typeof D.requestPermission === 'function') {
      try { return (await D.requestPermission()) === 'granted' ? 'bor' : 'rad'; } catch (e) { return 'rad'; }
    }
    return 'bor';
  }

  joyidaYurishYoq(on) {
    window.removeEventListener('devicemotion', this._harakat);
    this.qadamlar = [];
    this._qBaza = null;
    if (on) window.addEventListener('devicemotion', this._harakat);
  }

  /** Qadam aniqlash: tezlanish moduli bazadan (sekin o‘rtacha) chegaradan oshib, qaytsa — bitta qadam; 1.3 s ichida 2 qadam — yurish. */
  harakatHodisa(e) {
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a || a.x == null) return;
    const m = Math.hypot(a.x, a.y, a.z);
    this._qBaza = this._qBaza == null ? m : this._qBaza * 0.96 + m * 0.04;
    const t = performance.now();
    const ust = m - this._qBaza > QADAM.chegara;
    if (ust && !this._qUst && t - (this._qOxirgi || 0) > QADAM.oraliq) {
      this._qOxirgi = t;
      this.qadamlar = this.qadamlar.filter((x) => t - x < QADAM.juft);
      this.qadamlar.push(t);
      if (this.qadamlar.length >= 2) { this.qadamlar = []; this.oldingaYur(); }
    }
    this._qUst = ust;
  }

  /** «Bosh egish»: boshni yonga ≥ 15° egib 0.8 s ushlab turish — qarash yo‘nalishidagi qo‘shniga. */
  boshEgishQadam(now) {
    const q = this.v.camera.quaternion;
    const yuqori = this._yu || (this._yu = new THREE.Vector3());
    yuqori.set(0, 1, 0).applyQuaternion(q);
    const ong = this._on || (this._on = new THREE.Vector3());
    ong.set(1, 0, 0).applyQuaternion(q);
    const roll = Math.atan2(ong.y, yuqori.y);
    if (Math.abs(roll) > 15 * Math.PI / 180) {
      this._egT = this._egT || now;
      if (now - this._egT > 800) { this._egT = now + 1500; this.oldingaYur(); }
    } else this._egT = 0;
  }

  oldingaYur() {
    if (this.glide) return;
    const c = this.v.camera;
    const f = this._d.set(0, 0, -1).applyQuaternion(c.quaternion);
    const id = yonalishdagiQoshni(this.L, this.joriy, c.position.x, c.position.z, Math.atan2(-f.x, -f.z));
    if (id) this.bor(id);
  }

  yoqot() {
    tweenlarniOchir(this.rig.position, this.vin, this.yoy);
    this.glide?.tl?.kill();
    this.glide = null;
    this.joyidaYurishYoq(false);
    for (const el of this.vinDom) el.remove();
    for (const b of this.belgilar.values()) { b.c.width = b.c.height = 0; }
  }
}
