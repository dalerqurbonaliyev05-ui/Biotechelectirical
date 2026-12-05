// Real (hajmli) qurilma modellari — uy xonalari shiti va stendi uchun (View3D `o.realModel` hook'i, nusxadagi view3d-avto.js UY-PATCH).
// Laboratoriyaning avto rejimida shit/devor qurilmasi — quti + old yuziga yopishtirilgan 2D rasm («naqsh»). Bu yerda esa har tur
// real qurilma ko‘rinishida quriladi: DIN profil (yelka va old panel), vintli klemma quduqlari, dastak/tugma/linza/disk, bosma
// markirovka (C16, 230V, NO/NC…). Ranglar real katalog qurilmalaridan: modulli qurilmalar — oq-kulrang termoplastik, kontaktor va
// issiqlik relesi — och kulrang korpus, tugmalar — xrom halqa va rangli qopqoq, kirish klemmalari — faza markerlari (sariq/yashil/
// qizil), N — ko‘k, PE — sariq-yashil; motor — bo‘yalgan quyma korpus, bo‘ylama qovurg‘alar, ventilyator qopqog‘i.
//
// Shartnoma (naqshModel bilan bir xil): koordinatalar 2D rasmidagi px (x o‘ngga, y pastga) × j.K; klemmalar 2D joyida (simlar,
// VR stansiyalari, ishchi qutilar o‘zgarmaydi). Bosish — 1-qatlamdagi ko‘rinmas tekislik (uv → 2D amal, naqsh bilan bir xil).
// Statik qismlar `statikQism` da — View3D ularni sahna bo‘yicha birlashtiradi (draw call); holatga qarab o‘zgaradiganlar alohida.
import * as THREE from 'three';
import { KLEMMA_RANG, klemmaTuri } from '../../vendor/lab-v1/engine/elements/_umumiy.js';

const Z = { yelka: 0.034, old: 0.048 }; // m: klemmalar yelkasi va old panel (simlar shit ichida z ≈ 0.064 dan yuradi)
const RANG = {
  modul: 0xe9e9e4, modulOld: 0xf3f3ef, dastak: 0x2b2f35, quduq: 0x24272c, metall: 0xc6cad0, qora: 0x17191c,
  kontaktor: 0x9da5ae, kontaktorOld: 0xd3d7dc, kontaktorYelka: 0x5d636b, tugmaQuti: 0xd2d6da, xrom: 0xd9dde2,
  latun: 0xc8a046, mis: 0xb87333, vfd: 0x2c2f34, vfdOld: 0x3a3e45, sariqYashil: 0x8dbf2e,
};
const TUGMA_RANG = { yashil: 0x1f9a4a, qizil: 0xd0302a, sariq: 0xe7b416, kok: 0x2363c4, qora: 0x24272b, oq: 0xf1f1ee, moviy: 0x1fb3c9 };
const MARKER = { L1: '#e0b400', L2: '#1f9a4a', L3: '#d93a32', N: '#1f6fd6' }; // faza markerlari (2D bilan bir xil: A sariq, B yashil, C qizil)

const holatlar = (n) => n?.holatlar || [];

/** Qurilma quruvchisi: 2D px koordinatalarida (x o‘ngga, y pastga) qismlar; z — metr. */
class Q {
  constructor(v, el, j, F, T) {
    this.v = v; this.el = el; this.K = j.K; this.F = F; this.T = T;
    this.g = new THREE.Group();
    this.din = new Set();
    this.kl = {};
    this.plitalar = [];
  }

  m(hex, r = 0.55, mt = 0) { return this.v.mat(hex, { roughness: r, metalness: mt }); }
  /** Holatga qarab rangi o‘zgaradigan qism uchun alohida material (keshlanmaydi). */
  dm(hex, o = {}) { return new THREE.MeshStandardMaterial({ color: hex, roughness: o.r ?? 0.45, metalness: o.mt ?? 0, emissive: o.em ?? 0x000000, emissiveIntensity: o.ei ?? 1, envMapIntensity: 0.55 }); }
  qosh(mesh, din = false, ota = this.g) { ota.add(mesh); if (din) mesh.traverse((o) => this.din.add(o)); return mesh; }

  /** To‘rtburchak qism (px) z0..z1 (m); r — burchak radiusi (px), 0 — oddiy quti. */
  quti(x0, y0, x1, y1, z0, z1, mat, o = {}) {
    const K = this.K, w = (x1 - x0) * K, h = (y1 - y0) * K, d = Math.max(0.0004, z1 - z0);
    let geo;
    if (o.r > 0) {
      const r = Math.min(o.r * K, w / 2 - 1e-5, h / 2 - 1e-5);
      const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
      s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
      geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 3 });
    } else {
      geo = new THREE.BoxGeometry(w, h, d); geo.translate(0, 0, d / 2);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(((x0 + x1) / 2) * K, -((y0 + y1) / 2) * K, z0);
    return this.qosh(mesh, o.din, o.ota);
  }

  /** Silindr (o‘qi z bo‘ylab): markaz (px), radius (px), z0..z1 (m). */
  sil(cx, cy, r, z0, z1, mat, o = {}) {
    const K = this.K, d = Math.max(0.0004, z1 - z0);
    const geo = new THREE.CylinderGeometry((o.r2 ?? r) * K, r * K, d, o.seg ?? 18);
    geo.rotateX(Math.PI / 2); geo.translate(0, 0, d / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx * this.K, -cy * this.K, z0);
    return this.qosh(mesh, o.din, o.ota);
  }

  vint(cx, cy, z, r = 5, ota = this.g) {
    const v = this.v.vint(r * this.K);
    v.position.set(cx * this.K, -cy * this.K, z);
    ota.add(v);
    return v;
  }

  /** Vintli klemma: quduq, metall qisqich, vint; sim kirish teshigi tashqi tomonda. z — sirt (m). */
  klemma(k, z, o = {}) {
    const [x, y] = k.xy, [dx, dy] = k.dir2d;
    const a = o.a ?? 8; // quduq yarim o‘lchami (px)
    // Quduq (qorong‘i chuqurcha ko‘rinishi), ichida qalaylangan qisqich va krest vint — old tomondan ko‘rinadi
    this.quti(x - a, y - a, x + a, y + a, z + 0.0001, z + 0.0005, this.m(RANG.quduq, 0.85));
    this.quti(x - a * 0.78, y - a * 0.78, x + a * 0.78, y + a * 0.78, z + 0.0005, z + 0.0009, this.m(RANG.metall, 0.32, 0.85));
    this.vint(x, y, z + 0.0009, a * 0.62);
    if (o.teshik !== false) { // sim kirish teshigi (klemma yo‘nalishida, chetda)
      const tx = x + dx * (a + 3), ty = y + dy * (a + 3);
      const gor = dx !== 0;
      this.quti(tx - (gor ? 2.5 : a * 0.7), ty - (gor ? a * 0.7 : 2.5), tx + (gor ? 2.5 : a * 0.7), ty + (gor ? a * 0.7 : 2.5), z + 0.0001, z + 0.0004, this.m(RANG.quduq, 0.9));
    }
    this.kl[k.id] = { pos: [x * this.K, -y * this.K, z + 0.003], dir: [dx * 0.55, -dy * 0.55, 0.84], r: 0.0075 };
  }

  /** Klemma nomlari (oq plashka, klemma turiga mos rang — 2D dagidek). zf(k) — plashka sirti. */
  nomlar(kl, zf, masofa = 16) {
    for (const k of kl) {
      const [x, y] = k.xy, [dx, dy] = k.dir2d;
      const s = String(k.yorliq), w = s.length * 6.4 + 6;
      let cx, cy;
      if (dy === 0 && dx !== 0) { cx = x + dx * (9 + w / 2); cy = y - 13; } else { cx = x; cy = y - dy * Math.max(14, Math.abs(masofa)); }
      const rang = KLEMMA_RANG[klemmaTuri(k.yorliq)];
      this.plita(cx - w / 2, cy - 6.5, cx + w / 2, cy + 6.5, zf(k, cx, cy) + 0.0005, '#ffffff', (c) => {
        c.strokeStyle = rang; c.lineWidth = 0.9; c.strokeRect(cx - w / 2 + 0.6, cy - 5.9, w - 1.2, 11.8);
        yoz(c, s, cx, cy + 0.4, { o: 9.6, w: 800, r: rang });
      });
    }
  }

  /** Bosma plastina (bitta umumiy kanvas atlasida): px to‘rtburchak, z (m), fon rangi, chiz(ctx) — px koordinatalarida. */
  plita(x0, y0, x1, y1, z, fon, chiz, o = {}) {
    this.plitalar.push({ x0, y0, x1, y1, z, fon, chiz, din: o.din, ota: o.ota });
  }

  /** Qurilma belgisi (QF1, KM1…) — markirovka yorlig‘i qurilma ostida. */
  belgi(y, x = 0) {
    const s = this.el.id, w = Math.max(30, s.length * 9 + 12);
    this.plita(x - w / 2, y - 8, x + w / 2, y + 8, 0.0016, '#ffffff', (c) => {
      c.strokeStyle = '#9aa0a8'; c.lineWidth = 0.8; c.strokeRect(x - w / 2 + 0.5, y - 7.5, w - 1, 15);
      yoz(c, s, x, y + 0.5, { o: 11, w: 800, r: '#111318' });
    });
  }

  /** Dinamik ekran (LCD, displey): alohida kanvas; chiz(ctx, w, h) — mahalliy px. */
  ekran(x0, y0, x1, y1, z, o = {}) {
    const s = o.s ?? 5, W = Math.round((x1 - x0) * s), H = Math.round((y1 - y0) * s);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: !!o.shaffof, depthWrite: !o.shaffof });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * this.K, (y1 - y0) * this.K), mat);
    mesh.position.set(((x0 + x1) / 2) * this.K, -((y0 + y1) / 2) * this.K, z);
    mesh.userData.soyasiz = true;
    this.qosh(mesh, true);
    let oxirgi = null;
    return {
      chiz: (f, kalit) => {
        if (kalit !== undefined && kalit === oxirgi) return;
        oxirgi = kalit;
        const x = c.getContext('2d'); x.setTransform(s, 0, 0, s, 0, 0); x.clearRect(0, 0, x1 - x0, y1 - y0);
        f(x, x1 - x0, y1 - y0); tex.needsUpdate = true;
      },
    };
  }

  /** Yakun: plastinalar atlasi, bosish tekisligi (1-qatlam), statik qismlar ro‘yxati. */
  yakun(model, amalF) {
    const F = this.F, K = this.K, S = 3; // atlas: 2D px ga 3 kanvas px
    if (this.plitalar.length) {
      // Polka usulida zich joylash (bo‘sh joy tekstura xotirasini yemasin — iPhone 7)
      const W = 1024; let px = 0, py = 0, qatorH = 0;
      for (const p of this.plitalar) {
        const w = Math.ceil((p.x1 - p.x0) * S) + 2, h = Math.ceil((p.y1 - p.y0) * S) + 2;
        if (px + w > W) { px = 0; py += qatorH; qatorH = 0; }
        p.ax = px + 1; p.ay = py + 1; p.aw = w - 2; p.ah = h - 2;
        px += w; qatorH = Math.max(qatorH, h);
      }
      const H = py + qatorH;
      const c = document.createElement('canvas'); c.width = W; c.height = Math.max(4, H);
      const x = c.getContext('2d');
      for (const p of this.plitalar) {
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.save(); x.beginPath(); x.rect(p.ax - 1, p.ay - 1, p.aw + 2, p.ah + 2); x.clip();
        x.setTransform(S, 0, 0, S, p.ax - p.x0 * S, p.ay - p.y0 * S);
        x.fillStyle = p.fon; x.fillRect(p.x0 - 1, p.y0 - 1, p.x1 - p.x0 + 2, p.y1 - p.y0 + 2);
        p.chiz?.(x); x.restore();
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, envMapIntensity: 0.5 });
      // Statik plastinalar — bitta geometriyaga (bitta draw call); harakatlanadiganlari alohida
      const statik = this.plitalar.filter((p) => !p.din && !p.ota);
      const uv = (p) => [p.ax / W, (p.ax + p.aw) / W, 1 - p.ay / c.height, 1 - (p.ay + p.ah) / c.height];
      if (statik.length) {
        const pos = [], uvs = [], idx = [];
        statik.forEach((p, i) => {
          const [u0, u1, vt, vb] = uv(p);
          pos.push(p.x0 * K, -p.y1 * K, p.z, p.x1 * K, -p.y1 * K, p.z, p.x1 * K, -p.y0 * K, p.z, p.x0 * K, -p.y0 * K, p.z);
          uvs.push(u0, vb, u1, vb, u1, vt, u0, vt);
          idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(idx);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData.soyasiz = true;
        this.g.add(mesh);
      }
      for (const p of this.plitalar.filter((pp) => pp.din || pp.ota)) {
        const geo = new THREE.PlaneGeometry((p.x1 - p.x0) * K, (p.y1 - p.y0) * K);
        const [u0, u1, vt, vb] = uv(p);
        const a = geo.attributes.uv;
        for (let i = 0; i < a.count; i++) a.setXY(i, u0 + a.getX(i) * (u1 - u0), vb + a.getY(i) * (vt - vb));
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(((p.x0 + p.x1) / 2) * K, -((p.y0 + p.y1) / 2) * K, p.z);
        mesh.userData.soyasiz = true;
        this.qosh(mesh, p.din, p.ota);
      }
    }
    let zMax = 0;
    this.g.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); zMax = Math.max(zMax, o.position.z + o.geometry.boundingBox.max.z); } });
    const T = this.T;
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(T.w * K, T.h * K), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.set((T.x + T.w / 2) * K, -(T.y + T.h / 2) * K, Math.min(0.056, zMax + 0.002));
    hit.layers.set(1);
    this.g.add(hit);
    this.din.add(hit);
    const statikQism = new Set();
    this.g.traverse((o) => { if (o.isMesh && !this.din.has(o)) statikQism.add(o); });
    const m = { obj: this.g, klemmalar: this.kl, bosish: [hit], statikQism, ...model };
    if (amalF) {
      m.amalTop = (uv) => {
        const sx = T.x + uv.x * T.w, sy = T.y + (1 - uv.y) * T.h;
        const a = amalF().find((b) => sx >= b.x - 4 && sx <= b.x + b.w + 4 && sy >= b.y - 4 && sy <= b.y + b.h + 4);
        return a?.amal || null;
      };
    }
    return m;
  }
}

function yoz(c, s, x, y, o = {}) {
  c.font = `${o.w ?? 700} ${o.o ?? 10}px Inter, Manrope, Arial, sans-serif`;
  c.fillStyle = o.r ?? '#16181b'; c.textAlign = o.a ?? 'center'; c.textBaseline = 'middle';
  c.fillText(s, x, y);
}

// ---------------------------------------------------------------- modulli (DIN) qurilmalar
/** DIN modul korpusi: yelkalar (klemmalar), o‘rta ko‘tarilgan old panel, modul ariqchalari. */
function dinKorpus(q, x0, y0, x1, y1, o = {}) {
  const h = y1 - y0, b0 = y0 + h * (o.bel ?? 0.21), b1 = y1 - h * (o.bel ?? 0.21);
  const mat = q.m(o.rang ?? RANG.modul, 0.5);
  q.quti(x0, y0, x1, y1, 0, Z.yelka, mat, { r: 3 });
  q.quti(x0 + 1, b0 - 6, x1 - 1, b1 + 6, Z.yelka, Z.yelka + 0.006, mat, { r: 2 }); // qiya o‘tish
  q.quti(x0 + 1, b0, x1 - 1, b1, Z.yelka + 0.006, Z.old, q.m(o.old ?? RANG.modulOld, 0.45), { r: 2 });
  const n = o.modul ?? 1;
  for (let i = 1; i < n; i++) { // modullar orasidagi ariqcha
    const x = x0 + ((x1 - x0) * i) / n;
    q.quti(x - 0.6, y0 + 2, x + 0.6, y1 - 2, Z.yelka - 0.0002, Z.yelka + 0.0004, q.m(0xb9bab5, 0.7));
    q.quti(x - 0.6, b0, x + 0.6, b1, Z.old - 0.0002, Z.old + 0.0003, q.m(0xc9cac5, 0.7));
  }
  return { b0, b1 };
}

/** Avtomat dastagi: uya (qora), dastak (pivot atrofida aylanadi). Qaytaradi pivot. */
function dastak(q, x0, x1, cy, o = {}) {
  q.quti(x0, cy - 17, x1, cy + 17, Z.old - 0.004, Z.old + 0.0004, q.m(RANG.quduq, 0.9));
  const pivot = new THREE.Group();
  pivot.position.set(((x0 + x1) / 2) * q.K, -cy * q.K, Z.old - 0.003);
  q.g.add(pivot);
  const w = (x1 - x0 - 4) * q.K;
  const mat = q.m(o.rang ?? RANG.dastak, 0.4);
  const d = new THREE.Mesh(new THREE.BoxGeometry(w, 9 * q.K, 0.017), mat); d.position.z = 0.0085;
  const uch = new THREE.Mesh(new THREE.BoxGeometry(w + 0.0006, 11 * q.K, 0.0035), mat); uch.position.z = 0.0165;
  pivot.add(d, uch);
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.0008, 0.0012), q.m(0x40454c, 0.5)); r.position.set(0, 5 * q.K, 0.005 + i * 0.004); pivot.add(r); }
  q.qosh(pivot, true);
  return pivot;
}

function holatOyna(q, cx, cy, w = 12) {
  const mat = q.dm(0x2fa35a, { r: 0.3 });
  q.quti(cx - w / 2, cy - 3, cx + w / 2, cy + 3, Z.old - 0.0006, Z.old + 0.0006, mat, { din: true });
  return (on) => mat.color.set(on ? 0xd8312b : 0x2fa35a);
}

function avtomatMcb(q, el, p, { qutb, tana }) {
  const x0 = tana.x, x1 = tana.x + tana.w, y0 = -78, y1 = 78;
  const { b0, b1 } = dinKorpus(q, x0, y0, x1, y1, { modul: qutb });
  const pivot = dastak(q, x0 + 6, x1 - 6, -6);
  const oyna = holatOyna(q, 0, 20, Math.min(16, (x1 - x0) * 0.3));
  q.plita(x0 + 2, b0 + 2, x1 - 2, -24, Z.old + 0.0003, '#f3f3ef', (c) => { yoz(c, 'I ON', 0, b0 + 9, { o: 8, w: 800 }); });
  q.plita(x0 + 2, 26, x1 - 2, b1 - 2, Z.old + 0.0003, '#f3f3ef', (c) => {
    yoz(c, `${p.xarakteristika ?? 'C'}${p.nominal}`, 0, 38, { o: 16, w: 900 });
    c.strokeStyle = '#16181b'; c.lineWidth = 0.8; c.strokeRect(-11, 47, 22, 9); yoz(c, '4500', 0, 51.8, { o: 6.4, w: 800 });
  });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka);
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 12);
  q.belgi(y1 + 14);
  return q.yakun({ yangila(h) { pivot.rotation.x = h.yoqilgan ? -0.6 : 0.6; oyna(h.yoqilgan); } });
}

function avtomatMccb(q, el, p, { qutb, tana }) {
  const x0 = tana.x, x1 = tana.x + tana.w, y0 = -82, y1 = 82;
  const korpus = q.m(0x3a3e44, 0.6);
  q.quti(x0, y0, x1, y1, 0, Z.yelka, korpus, { r: 5 });
  q.quti(x0 + 4, -46, x1 - 4, 46, Z.yelka, Z.old, q.m(0x464a51, 0.55), { r: 4 });
  q.quti(-22, -36, 22, 32, Z.old, Z.old + 0.002, q.m(0x2a2d32, 0.7), { r: 3 });
  q.quti(-9, -30, 9, 26, Z.old + 0.0015, Z.old + 0.0025, q.m(RANG.quduq, 0.9));
  const pivot = new THREE.Group(); pivot.position.set(0, 2 * q.K, Z.old); q.g.add(pivot);
  const d = new THREE.Mesh(new THREE.BoxGeometry(14 * q.K, 12 * q.K, 0.02), q.m(0x15171a, 0.45)); d.position.z = 0.01; pivot.add(d);
  q.qosh(pivot, true);
  q.quti(16, 10, 22, 16, Z.old + 0.002, Z.old + 0.004, q.m(0xd0302a, 0.4)); // PUSH TO TRIP
  q.plita(x0 + 6, -44, -24, -10, Z.old + 0.0003, '#464a51', (c) => { yoz(c, 'I-ON', (x0 + 6 - 24) / 2, -36, { o: 7, w: 800, r: '#e9ebee' }); });
  q.plita(x0 + 6, 34, x1 - 6, 44, Z.old + 0.0003, '#464a51', (c) => { yoz(c, `${p.nominal} A  MCCB`, 0, 39, { o: 7.5, w: 800, r: '#e9ebee' }); });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 10 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 12);
  q.belgi(y1 + 14);
  return q.yakun({ yangila(h) { pivot.rotation.x = h.yoqilgan ? -0.55 : 0.55; } });
}

function avtomatSaqlagich(q, el, p, { qutb, tana }) {
  const x0 = tana.x, x1 = tana.x + tana.w;
  dinKorpus(q, x0, -80, x1, 80, { modul: qutb, old: RANG.modul });
  const qopqoqlar = [];
  for (let i = 0; i < qutb; i++) {
    const x = (i - (qutb - 1) / 2) * 34;
    const piv = new THREE.Group(); piv.position.set(x * q.K, -36 * q.K, Z.old); q.g.add(piv);
    const k = new THREE.Mesh(new THREE.BoxGeometry(26 * q.K, 70 * q.K, 0.006), q.m(0xe2e2dc, 0.45)); k.position.set(0, -35 * q.K, 0.003); piv.add(k);
    const oyna = new THREE.Mesh(new THREE.BoxGeometry(10 * q.K, 30 * q.K, 0.0012), q.m(0x9aa0a8, 0.3)); oyna.position.set(0, -32 * q.K, 0.0065); piv.add(oyna);
    q.qosh(piv, true); qopqoqlar.push(piv);
  }
  q.plita(x0 + 3, 40, x1 - 3, 52, Z.old + 0.0003, '#e9e9e4', (c) => yoz(c, `${p.nominal} A  gG`, 0, 46, { o: 7.5, w: 800 }));
  for (const k of el.klemmalar) q.klemma(k, Z.yelka);
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 12);
  q.belgi(94);
  return q.yakun({ yangila(h) { for (const k of qopqoqlar) k.rotation.x = h.yoqilgan ? 0 : 0.5; } });
}

const QURILMA = {};

QURILMA.avtomat = (q, el, n) => {
  const p = el.param, qutb = p.qutb;
  if (p.korinish === 'mccb') return avtomatMccb(q, el, p, { qutb, tana: { x: -(qutb * 34) / 2 - 10, w: qutb * 34 + 20 } });
  if (p.korinish === 'saqlagich' || p.korinish === 'rubilnik') return avtomatSaqlagich(q, el, p, { qutb, tana: { x: -(qutb * 34) / 2, w: qutb * 34 } });
  return avtomatMcb(q, el, p, { qutb, tana: { x: -(qutb * 34) / 2, w: qutb * 34 } });
};
QURILMA.avtomat_1p = (q, el) => avtomatMcb(q, el, el.param, { qutb: 1, tana: { x: -20, w: 40 } });

QURILMA.difavtomat = (q, el) => {
  const p = el.param;
  const { b0, b1 } = dinKorpus(q, -34, -78, 34, 78, { modul: 2 });
  const pivot = dastak(q, -28, 28, -6);
  const oyna = holatOyna(q, -14, 20, 10);
  const tugma = q.sil(18, 26, 6.5, Z.old - 0.001, Z.old + 0.004, q.m(0xe7b416, 0.4), { din: true, seg: 16 });
  q.sil(18, 26, 8.5, Z.old - 0.0005, Z.old + 0.0008, q.m(0xb9bab5, 0.6), { seg: 16 });
  q.plita(-32, b0 + 2, 32, -24, Z.old + 0.0003, '#f3f3ef', (c) => yoz(c, 'I ON   RCBO', 0, b0 + 9, { o: 7.5, w: 800 }));
  q.plita(-32, 28, 9, b1 - 2, Z.old + 0.0003, '#f3f3ef', (c) => {
    yoz(c, `${p.xarakteristika}${p.nominal}`, -11, 35, { o: 11, w: 900 }); yoz(c, `IΔn ${p.dI}mA`, -11, 46, { o: 6.4, w: 800 });
  });
  q.plita(12, 36, 24, b1 - 2, Z.old + 0.0003, '#f3f3ef', (c) => yoz(c, 'T', 18, 41, { o: 8, w: 900 }));
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 12);
  q.belgi(92);
  return q.yakun({ yangila(h) { pivot.rotation.x = h.yoqilgan ? -0.6 : 0.6; oyna(h.yoqilgan); tugma.position.z = Z.old - 0.001; } }, () => q.amallar);
};

QURILMA.modulli_kontaktor = (q, el) => {
  const { b0, b1 } = dinKorpus(q, -40, -80, 40, 80, { modul: 2 });
  q.quti(-24, -30, 24, 6, Z.old - 0.002, Z.old + 0.0004, q.m(RANG.quduq, 0.9));
  const piv = new THREE.Group(); piv.position.set(0, 12 * q.K, Z.old - 0.001); q.g.add(piv); // qo‘lda boshqarish richagi (AUTO)
  const r = new THREE.Mesh(new THREE.BoxGeometry(12 * q.K, 26 * q.K, 0.01), q.m(0x2b2f35, 0.4)); r.position.set(0, 13 * q.K, 0.005); piv.add(r);
  q.qosh(piv);
  const ind = q.dm(0x9aa0a8, { r: 0.35 });
  q.quti(-6, 14, 6, 22, Z.old - 0.0006, Z.old + 0.0007, ind, { din: true });
  q.plita(-38, b0 + 2, 38, -32, Z.old + 0.0003, '#f3f3ef', (c) => { yoz(c, '1  AUTO  0', 0, b0 + 8, { o: 6.4, w: 800 }); });
  q.plita(-38, 26, 38, b1 - 2, Z.old + 0.0003, '#f3f3ef', (c) => { yoz(c, '25A  2NO', 0, 33, { o: 8, w: 900 }); yoz(c, 'A1-A2 230V~', 0, 42, { o: 6, w: 700 }); });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 7.5 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 12);
  q.belgi(94);
  return q.yakun({ yangila(h) { ind.color.set(h.tortilgan ? 0x22c55e : 0x9aa0a8); ind.emissive.set(h.tortilgan ? 0x0f5a2a : 0); } });
};

QURILMA.vaqt_relesi = (q, el) => {
  const p = el.param;
  const { b0, b1 } = dinKorpus(q, -50, -92, 50, 92, { modul: 3, bel: 0.18 });
  q.plita(-48, b0 + 2, 48, b1 - 2, Z.old + 0.0003, '#f3f3ef', (c) => {
    yoz(c, 'TON', -36, b0 + 9, { o: 7, w: 900 });
    for (let i = 0; i <= 10; i++) { // shkala 0…10 s
      const a = (-225 + i * 27) * Math.PI / 180, r1 = i % 5 ? 27 : 25;
      c.strokeStyle = '#16181b'; c.lineWidth = i % 5 ? 0.6 : 1; c.beginPath(); c.moveTo(Math.cos(a) * r1, -6 + Math.sin(a) * r1); c.lineTo(Math.cos(a) * 30, -6 + Math.sin(a) * 30); c.stroke();
    }
    yoz(c, '0', -24, 18, { o: 6.5 }); yoz(c, '10s', 25, 18, { o: 6.5 });
    yoz(c, `t = ${p.kechikish} s`, 0, 36, { o: 8, w: 800 }); yoz(c, 'A1-A2 230V~', 0, 47, { o: 6, w: 700 });
    yoz(c, 'U', -36, b0 + 22, { o: 6.5, w: 800 }); yoz(c, 'R', 36, b0 + 22, { o: 6.5, w: 800 });
  });
  // sozlash diski (oq, ko‘rsatkichli)
  q.sil(0, -6, 19, Z.old, Z.old + 0.003, q.m(0x2b2f35, 0.5), { seg: 24 });
  const disk = new THREE.Group(); disk.position.set(0, 6 * q.K, Z.old + 0.003); q.g.add(disk);
  const dm = new THREE.Mesh(new THREE.CylinderGeometry(15 * q.K, 16 * q.K, 0.006, 24).rotateX(Math.PI / 2).translate(0, 0, 0.003), q.m(0xf1f1ee, 0.4));
  const ch = new THREE.Mesh(new THREE.BoxGeometry(2.6 * q.K, 15 * q.K, 0.0012), q.m(0xd0302a, 0.4)); ch.position.set(0, 7 * q.K, 0.0065);
  disk.add(dm, ch); disk.rotation.z = ((135 - Math.min(10, p.kechikish) * 27) * Math.PI) / 180;
  q.qosh(disk);
  const ledU = q.dm(0x3a4a3a, { r: 0.3 }), ledR = q.dm(0x4a4430, { r: 0.3 });
  q.sil(-36, b0 + 15, 3.2, Z.old, Z.old + 0.0016, ledU, { din: true, seg: 10 });
  q.sil(36, b0 + 15, 3.2, Z.old, Z.old + 0.0016, ledR, { din: true, seg: 10 });
  const halqa = q.ekran(-34, -40, 34, 28, Z.old + 0.0007, { s: 4, shaffof: true }); // qolgan vaqt halqasi (yonib turadigan)
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 13);
  q.belgi(106);
  return q.yakun({
    yangila(h, { natija }) {
      const u = natija?.ulush || 0, kut = !!natija?.kutmoqda;
      ledU.color.set(kut || h.tortilgan ? 0x22c55e : 0x3a4a3a); ledU.emissive.set(kut || h.tortilgan ? 0x22c55e : 0); ledU.emissiveIntensity = 0.8;
      ledR.color.set(h.tortilgan ? 0xffb020 : 0x4a4430); ledR.emissive.set(h.tortilgan ? 0xffa000 : 0); ledR.emissiveIntensity = 0.8;
      halqa.chiz((c, w, hh) => {
        if (!(u > 0 && u < 1)) return;
        c.strokeStyle = '#ff7a3d'; c.lineWidth = 2.6; c.lineCap = 'round';
        c.beginPath(); c.arc(w / 2, hh / 2, 22, -Math.PI / 2, -Math.PI / 2 + u * 2 * Math.PI); c.stroke();
      }, Math.round(u * 60));
    },
  });
};

QURILMA.vaqt_kaliti = (q, el) => {
  const { b0, b1 } = dinKorpus(q, -50, -60, 50, 76, { modul: 3, bel: 0.12 });
  q.quti(-38, -50, 38, -18, Z.old - 0.0015, Z.old + 0.0004, q.m(0x2a2d32, 0.8));
  const lcd = q.ekran(-35, -47, 35, -21, Z.old + 0.0006, { s: 5 });
  const t = q.sil(0, 8, 11, Z.old, Z.old + 0.005, q.m(0xd0302a, 0.4), { din: true, seg: 18 });
  q.sil(0, 8, 13, Z.old - 0.0005, Z.old + 0.001, q.m(0xb9bab5, 0.6), { seg: 18 });
  for (const [x, s] of [[-30, 'MENU'], [30, '+1h']]) { q.quti(x - 9, 2, x + 9, 14, Z.old, Z.old + 0.0025, q.m(0x8a9099, 0.5), { r: 2 }); q.plita(x - 9, 15, x + 9, 21, Z.old + 0.0003, '#f3f3ef', (c) => yoz(c, s, x, 18, { o: 5, w: 800 })); }
  q.plita(-48, 24, 48, b1 - 2, Z.old + 0.0003, '#f3f3ef', (c) => yoz(c, '16A  230V~  1NO', 0, 30, { o: 6.4, w: 800 }));
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, -14);
  q.belgi(92);
  return q.yakun({
    yangila(h, { natija }) {
      const on = !!natija?.quvvat;
      lcd.chiz((c, w, hh) => {
        c.fillStyle = on ? '#b9d9a8' : '#5d6b5a'; c.fillRect(0, 0, w, hh);
        if (on) { yoz(c, h.jadval ? 'ON  08:00' : 'OFF 22:00', w / 2, hh / 2 + 1, { o: 11, w: 800, r: '#1b2a18' }); }
      }, `${on}${h.jadval}`);
      t.position.z = Z.old - (h.jadval ? 0.0015 : 0);
    },
  }, () => q.amallar);
};

QURILMA.hisoblagich_1f = (q, el) => {
  const korpus = q.m(0xe4e6e7, 0.5);
  q.quti(-68, -74, 68, 74, 0, Z.yelka, korpus, { r: 7 });
  q.quti(-64, -70, 64, 40, Z.yelka, Z.old - 0.004, q.m(0xeceeef, 0.45), { r: 5 });
  q.quti(-54, -60, 54, -12, Z.old - 0.0045, Z.old - 0.0036, q.m(0x24272b, 0.6), { r: 2 });
  const lcd = q.ekran(-48, -54, 48, -30, Z.old - 0.0034, { s: 5 });
  const led = q.dm(0x5b1a17, { r: 0.3 });
  q.sil(30, -2, 3, Z.old - 0.004, Z.old - 0.0028, led, { din: true, seg: 10 });
  q.plita(-60, -26, 60, 36, Z.old - 0.0039, '#eceeef', (c) => {
    yoz(c, '1-faza  220 V  5(60) A', 0, -18, { o: 6.6, w: 800 }); yoz(c, 'kWh', -40, -2, { o: 9, w: 900 });
    yoz(c, '1600 imp/kWh', 0, 12, { o: 6, w: 700 }); yoz(c, 'kl. 1', 40, 12, { o: 6, w: 700 }); yoz(c, '◉', 30, 3, { o: 0.1 });
  });
  q.quti(-66, 42, 66, 74, Z.yelka - 0.004, Z.yelka + 0.004, q.m(0x2a2d33, 0.8), { r: 3 }); // klemma bloki
  for (const k of el.klemmalar) q.klemma(k, Z.yelka + 0.004, { a: 9 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0044, -14);
  q.belgi(90);
  return q.yakun({
    yangila(h, { natija }) {
      const P = natija?.P || 0;
      led.color.set(P > 0 ? 0xff3b30 : 0x5b1a17); led.emissive.set(P > 0 ? 0xff2a1a : 0);
      lcd.chiz((c, w, hh) => {
        c.fillStyle = '#c9d6c4'; c.fillRect(0, 0, w, hh);
        yoz(c, String(Math.min(99999, Math.round(P))).padStart(5, '0'), w / 2 - 6, hh / 2 + 1, { o: 15, w: 800, r: '#1b2219' });
        yoz(c, 'W', w - 8, hh / 2 + 3, { o: 7, w: 800, r: '#1b2219' });
      }, Math.round(P));
    },
  });
};

function analogPribor(q, el, birlik, maks, qiymat) {
  q.quti(-56, -56, 56, 48, 0, Z.old - 0.004, q.m(0x1c1e22, 0.55), { r: 3 });
  q.quti(-50, -50, 50, 42, Z.old - 0.004, Z.old - 0.0032, q.m(0xf5f5f1, 0.6));
  q.plita(-50, -50, 50, 42, Z.old - 0.003, '#f5f5f1', (c) => {
    c.strokeStyle = '#16181b'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(0, 24, 52, (-150 * Math.PI) / 180, (-30 * Math.PI) / 180); c.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = ((-150 + i * 12) * Math.PI) / 180, r1 = i % 5 ? 47 : 44;
      c.lineWidth = i % 5 ? 0.6 : 1.1; c.beginPath(); c.moveTo(Math.cos(a) * r1, 24 + Math.sin(a) * r1); c.lineTo(Math.cos(a) * 52, 24 + Math.sin(a) * 52); c.stroke();
      if (i % 5 === 0) yoz(c, String(Math.round((maks * i) / 10)), Math.cos(a) * 38, 24 + Math.sin(a) * 38, { o: 6.4, w: 800 });
    }
    yoz(c, birlik, -36, -34, { o: 14, w: 900 }); yoz(c, '~  kl. 1.5', 30, 34, { o: 5.6, w: 700 });
  });
  const strelka = new THREE.Group(); strelka.position.set(0, -24 * q.K, Z.old - 0.0025); q.g.add(strelka);
  const s = new THREE.Mesh(new THREE.BoxGeometry(1.4 * q.K, 52 * q.K, 0.0006), q.m(0xd0302a, 0.4)); s.position.y = 26 * q.K; strelka.add(s);
  q.qosh(strelka, true);
  q.sil(0, 24, 4, Z.old - 0.0032, Z.old - 0.002, q.m(0x1c1e22, 0.5), { seg: 12 });
  q.quti(-34, 48, 34, 72, 0, Z.yelka, q.m(0x2a2d33, 0.8), { r: 2 });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, -14);
  q.belgi(84);
  return q.yakun({ yangila(h, { natija }) { const x = Math.min(1, Math.max(0, qiymat(natija) / maks)); strelka.rotation.z = ((60 - x * 120) * Math.PI) / 180; } });
}
QURILMA.voltmetr = (q, el) => analogPribor(q, el, 'V', 500, (n) => n?.U || 0);
QURILMA.ampermetr = (q, el) => analogPribor(q, el, 'A', 10, (n) => n?.I || 0);

// ---------------------------------------------------------------- kommutatsiya
QURILMA.kontaktor = (q, el) => {
  const p = el.param;
  const korpus = q.m(RANG.kontaktor, 0.55);
  q.quti(-72, -100, 72, 100, 0, Z.yelka - 0.006, korpus, { r: 6 });
  q.quti(-72, -100, 72, -68, Z.yelka - 0.006, Z.yelka, q.m(RANG.kontaktorYelka, 0.6), { r: 3 }); // klemma qopqoqlari
  q.quti(-72, 68, 72, 100, Z.yelka - 0.006, Z.yelka, q.m(RANG.kontaktorYelka, 0.6), { r: 3 });
  q.quti(-50, -64, 50, 64, Z.yelka - 0.006, Z.old - 0.004, korpus, { r: 5 });
  q.quti(-44, -58, 44, 58, Z.old - 0.004, Z.old, q.m(RANG.kontaktorOld, 0.45), { r: 4 });
  for (let i = -2; i <= 2; i++) q.quti(i * 18 - 6, -66, i * 18 + 6, -64, Z.yelka - 0.006, Z.old - 0.006, q.m(0x8e959d, 0.7)); // yoy so‘ndirgich teshiklari
  // yordamchi kontakt bloklari (yon tomonlarda): 13-14 NO, 21-22 NC, 41-42 NC, 33-34 NO
  for (const sx of [-1, 1]) {
    q.quti(sx * 72 - (sx > 0 ? 0 : 28), -58, sx * 72 + (sx > 0 ? 28 : 0), 56, 0, Z.yelka, q.m(0xb4bac1, 0.55), { r: 3 });
    for (const [y, rang] of [[-40, '#16a34a'], [-14, '#dc2626'], [14, '#dc2626'], [40, '#16a34a']]) {
      const xm = sx * 64;
      q.plita(xm - 3, y - 11, xm + 3, y + 11, Z.yelka + 0.0003, rang);
    }
  }
  // yakor (armatura) ko‘rsatkichi oynasi: tortilganda ichkariga kiradi, yashil belgi
  q.quti(-16, -34, 16, -8, Z.old - 0.0025, Z.old + 0.0004, q.m(RANG.quduq, 0.9));
  const yakor = q.quti(-12, -30, 12, -12, Z.old - 0.002, Z.old + 0.0045, q.dm(0xe6e8ea, { r: 0.4 }), { din: true });
  const belgiMat = q.dm(0x9aa0a8, { r: 0.4 });
  const belgiMesh = q.quti(-8, -24, 8, -18, Z.old + 0.0045, Z.old + 0.0052, belgiMat, { din: true });
  q.plita(-42, -4, 42, 54, Z.old + 0.0003, '#e3e6e9', (c) => {
    yoz(c, `${p.nominal} A  AC-3`, 0, 4, { o: 9, w: 900 }); yoz(c, '3P  1NO+1NC ×2', 0, 15, { o: 6.4, w: 800 });
    c.strokeStyle = '#16181b'; c.lineWidth = 0.8; c.strokeRect(-24, 22, 48, 13); yoz(c, `${p.galtak} V~`, 0, 28.6, { o: 8, w: 900 });
    yoz(c, 'A1 ─╱╲─ A2', 0, 44, { o: 6, w: 700 });
  });
  q.plita(-42, -56, 42, -36, Z.old + 0.0003, '#e3e6e9', (c) => yoz(c, '13 NO  21 NC  31 NC  43 NO', 0, -46, { o: 5, w: 700, r: '#4b5160' }));
  for (const k of el.klemmalar) {
    const yon = k.dir2d[0] !== 0;
    q.klemma(k, yon ? Z.yelka : Z.yelka, { a: yon ? 8 : 9 });
  }
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 12);
  q.belgi(116);
  return q.yakun({
    yangila(h) {
      const t = !!h.tortilgan;
      yakor.position.z = Z.old - 0.002 - (t ? 0.004 : 0);
      belgiMesh.position.z = Z.old + 0.0045 - (t ? 0.004 : 0);
      belgiMat.color.set(t ? 0x22c55e : 0x9aa0a8);
    },
  });
};

QURILMA.issiqlik_relesi = (q, el) => {
  const korpus = q.m(RANG.kontaktor, 0.55);
  q.quti(-50, -74, 50, 74, 0, Z.yelka - 0.006, korpus, { r: 5 });
  q.quti(-50, -74, 50, -46, Z.yelka - 0.006, Z.yelka, q.m(RANG.kontaktorYelka, 0.6), { r: 3 });
  q.quti(-50, 46, 50, 74, Z.yelka - 0.006, Z.yelka, q.m(RANG.kontaktorYelka, 0.6), { r: 3 });
  q.quti(-48, -40, 48, 40, Z.yelka - 0.006, Z.old, q.m(RANG.kontaktorOld, 0.45), { r: 4 });
  for (const sx of [-1, 1]) q.quti(sx * 50 - (sx > 0 ? 0 : 38), -14, sx * 50 + (sx > 0 ? 38 : 0), 44, 0, Z.yelka, q.m(0xb4bac1, 0.55), { r: 3 });
  // tok sozlash diski (ko‘k) va ko‘rsatkich
  q.sil(-28, -4, 15, Z.old, Z.old + 0.002, q.m(0x1f4f9c, 0.45), { seg: 24 });
  q.sil(-28, -4, 11, Z.old + 0.002, Z.old + 0.0045, q.m(0x2a5fb0, 0.4), { seg: 24 });
  q.quti(-29.3, -14, -26.7, -4, Z.old + 0.0045, Z.old + 0.0052, q.m(0xf1f1ee, 0.4));
  q.plita(-46, -38, -10, 18, Z.old + 0.0003, '#dfe2e5', (c) => {
    for (const [i, s] of [[-1, '7'], [0, '9'], [1, '12']]) yoz(c, s, -28 + i * 13, -24 + Math.abs(i) * 4, { o: 6, w: 800 });
    yoz(c, 'Ir (A)', -28, 14, { o: 6, w: 800 });
  });
  const test = q.quti(2, -22, 40, -6, Z.old, Z.old + 0.004, q.m(0xd0302a, 0.4), { r: 2, din: true });
  const reset = q.quti(2, 2, 40, 18, Z.old, Z.old + 0.004, q.m(0x2a5fb0, 0.4), { r: 2, din: true });
  q.plita(2, -5, 40, 1, Z.old + 0.0003, '#dfe2e5', (c) => { yoz(c, 'TEST ▲  RESET ▼', 21, -2, { o: 4.2, w: 800 }); });
  const bayroq = q.dm(0x22c55e, { r: 0.35 });
  q.quti(-44, 22, -12, 30, Z.old - 0.0006, Z.old + 0.0008, bayroq, { din: true });
  q.plita(-8, 20, 46, 36, Z.old + 0.0003, '#dfe2e5', (c) => { yoz(c, '95-96 NC', 19, 24.5, { o: 5.4, w: 800, r: '#b91c1c' }); yoz(c, '97-98 NO', 19, 31.5, { o: 5.4, w: 800, r: '#15803d' }); });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: k.dir2d[0] ? 8 : 9 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 12);
  q.belgi(90);
  return q.yakun({
    yangila(h) {
      bayroq.color.set(h.ishladi ? 0xf59e0b : 0x22c55e);
      test.position.z = Z.old - (h.ishladi ? 0.0015 : 0);
      reset.position.z = Z.old;
    },
  }, () => q.amallar);
};

QURILMA.rele = (q, el) => {
  q.quti(-70, -84, 70, 84, 0, Z.yelka, q.m(0x24272c, 0.65), { r: 5 }); // kolodka (rozetka)
  for (const y of [-72, 72]) q.quti(-66, y - 11, 66, y + 11, Z.yelka - 0.0005, Z.yelka + 0.0006, q.m(0x1b1d21, 0.8));
  // plagin rele: shaffof qopqoq ichida g‘altak va kontaktlar
  q.quti(-40, -52, 40, 40, Z.yelka, Z.yelka + 0.003, q.m(0x111316, 0.7), { r: 3 });
  q.quti(-26, -40, 26, -6, Z.yelka + 0.003, Z.old - 0.004, q.m(RANG.mis, 0.45, 0.6), { r: 6 });
  q.quti(-30, 2, 30, 14, Z.yelka + 0.003, Z.old - 0.006, q.m(0xe9e9e4, 0.6));
  for (const x of [-18, 18]) q.quti(x - 4, 16, x + 4, 30, Z.yelka + 0.003, Z.old - 0.008, q.m(RANG.metall, 0.3, 0.85));
  const qopqoq = new THREE.MeshPhysicalMaterial({ color: 0xf2f6fa, roughness: 0.08, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false });
  q.quti(-42, -54, 42, 42, Z.yelka, Z.old, qopqoq, { r: 4, din: true });
  const led = q.dm(0x3a2020, { r: 0.3 });
  q.sil(30, -44, 3, Z.old, Z.old + 0.0012, led, { din: true, seg: 10 });
  q.plita(-36, 24, 36, 38, Z.old + 0.0003, '#e9edf1', (c) => { yoz(c, '2CO  230V~  8A', 0, 31, { o: 6.2, w: 800 }); }, { din: true });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka + 0.0006, { a: 8.5 });
  q.nomlar(el.klemmalar, (k) => (Math.abs(k.xy[1]) > 70 ? Z.yelka + 0.0012 : Z.yelka + 0.0012), -14);
  q.belgi(102);
  return q.yakun({ yangila(h) { led.color.set(h.tortilgan ? 0x22c55e : 0x3a2020); led.emissive.set(h.tortilgan ? 0x1aa34a : 0); } });
};

// ---------------------------------------------------------------- boshqaruv (22 mm)
/** Boshqaruv posti: plastik quti (yuqorida operator), pastda NC/NO kontakt bloklari va yon klemmalar. */
function post(q, el, yuqori = -70) {
  q.quti(-44, yuqori, 44, 12, 0, Z.old - 0.006, q.m(RANG.tugmaQuti, 0.5), { r: 6 });
  q.quti(-44, 16, 44, 70, 0, Z.yelka, q.m(0xe9e9e4, 0.55), { r: 2 }); // kontakt bloklari
  q.quti(-44, 43, 44, 44, Z.yelka, Z.yelka + 0.0006, q.m(0xb9bab5, 0.7));
  return Z.old - 0.006;
}
function xromHalqa(q, cx, cy, r, z) {
  q.sil(cx, cy, r, z, z + 0.004, q.m(RANG.xrom, 0.22, 0.95), { seg: 28 });
  q.sil(cx, cy, r - 3, z + 0.004, z + 0.0046, q.m(0x9aa0a8, 0.3, 0.9), { seg: 28 });
}
function kontaktBloklar(q, el, kl, nomlar) {
  for (const k of kl) q.klemma(k, Z.yelka, { a: 8 });
  q.plita(-22, 18, 22, 28, Z.yelka + 0.0004, '#e9e9e4', (c) => yoz(c, nomlar[0], 0, 23.5, { o: 6.2, w: 900, r: nomlar[0].startsWith('NC') ? '#b91c1c' : '#15803d' }));
  q.plita(-22, 46, 22, 56, Z.yelka + 0.0004, '#e9e9e4', (c) => yoz(c, nomlar[1], 0, 51.5, { o: 6.2, w: 900, r: nomlar[1].startsWith('NC') ? '#b91c1c' : '#15803d' }));
  q.nomlar(kl, () => 0.0016, 12);
}

QURILMA.tugma = (q, el) => {
  const p = el.param, rang = TUGMA_RANG[p.rang] ?? TUGMA_RANG.yashil;
  const zf = post(q, el);
  const avariya = p.tur === 'avariya';
  const bosh = new THREE.Group(); bosh.position.set(0, 30 * q.K, zf); q.g.add(bosh);
  let lahza = 0.005;
  if (avariya) {
    q.sil(0, -30, 32, zf, zf + 0.0015, q.m(0xf2c200, 0.5), { seg: 32 }); // sariq fon
    xromHalqa(q, 0, -30, 18, zf + 0.0015);
    const ust = new THREE.Mesh(new THREE.SphereGeometry(26 * q.K, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2.4).rotateX(Math.PI / 2), q.m(rang, 0.35));
    ust.scale.z = 0.55; ust.position.z = 0.012;
    const oyoq = new THREE.Mesh(new THREE.CylinderGeometry(12 * q.K, 12 * q.K, 0.01, 18).rotateX(Math.PI / 2).translate(0, 0, 0.007), q.m(0x8b1d18, 0.5));
    bosh.add(oyoq, ust); lahza = 0.006;
  } else {
    xromHalqa(q, 0, -30, 25, zf);
    const qopqoq = new THREE.Mesh(new THREE.CylinderGeometry(19 * q.K, 19 * q.K, 0.007, 28).rotateX(Math.PI / 2).translate(0, 0, 0.0035), q.m(rang, 0.32));
    qopqoq.position.z = 0.003;
    const yuz = new THREE.Mesh(new THREE.CylinderGeometry(17 * q.K, 19 * q.K, 0.0012, 28).rotateX(Math.PI / 2).translate(0, 0, 0.0006), q.m(rang, 0.25));
    yuz.position.z = 0.01;
    bosh.add(qopqoq, yuz);
  }
  q.qosh(bosh, true);
  const yozuv = { yashil: 'START  I', qizil: avariya ? 'STOP' : 'STOP  O', sariq: 'RESET' }[p.rang] || '';
  if (yozuv) q.plita(-40, -66, 40, -56, zf + 0.0003, '#d2d6da', (c) => yoz(c, yozuv, 0, -61, { o: 7, w: 900 }));
  if (p.tur === 'qulflanadigan') q.plita(-40, 0, 40, 9, zf + 0.0003, '#d2d6da', (c) => yoz(c, 'LATCH', 0, 4.5, { o: 6, w: 800 }));
  kontaktBloklar(q, el, el.klemmalar, ['NC 11–12', 'NO 23–24']);
  q.belgi(84);
  return q.yakun({ yangila(h) { bosh.position.z = zf - (h.bosilgan ? lahza : 0); } }, () => q.amallar);
};

QURILMA.tanlagich = (q, el) => {
  const p = el.param;
  const zf = post(q, el);
  xromHalqa(q, 0, -30, 24, zf);
  q.sil(0, -30, 20, zf + 0.004, zf + 0.008, q.m(0x1b1d21, 0.45), { seg: 28 });
  const tutqich = new THREE.Group(); tutqich.position.set(0, 30 * q.K, zf + 0.008); q.g.add(tutqich);
  const t = new THREE.Mesh(new THREE.BoxGeometry(9 * q.K, 34 * q.K, 0.009).translate(0, 0, 0.0045), q.m(0x1b1d21, 0.4));
  const ch = new THREE.Mesh(new THREE.BoxGeometry(2.4 * q.K, 26 * q.K, 0.0006).translate(0, 0, 0.0093), q.m(0xf1f1ee, 0.4));
  tutqich.add(t, ch); q.qosh(tutqich, true);
  q.plita(-42, -68, 42, -54, zf + 0.0003, '#d2d6da', (c) => {
    for (const s of p.pozitsiyalar) { const a = (({ I: -40, 0: 0, II: 40 }[s] ?? 0) - 90) * Math.PI / 180; yoz(c, s, Math.cos(a) * 30, -30 + Math.sin(a) * 30 + 1, { o: 8, w: 900 }); }
  });
  kontaktBloklar(q, el, el.klemmalar, ['I  13–14', 'II  23–24']);
  q.belgi(84);
  return q.yakun({ yangila(h) { tutqich.rotation.z = (-({ I: -40, 0: 0, II: 40 }[h.poz] ?? 0) * Math.PI) / 180; } });
};

QURILMA.signal_lampa = (q, el) => {
  const p = el.param, rang = TUGMA_RANG[p.rang] ?? TUGMA_RANG.yashil;
  q.quti(-34, -48, 34, 34, 0, Z.old - 0.008, q.m(RANG.tugmaQuti, 0.5), { r: 6 });
  const zf = Z.old - 0.008;
  xromHalqa(q, 0, -14, 25, zf);
  const linza = new THREE.MeshPhysicalMaterial({ color: rang, roughness: 0.15, transmission: 0, clearcoat: 1, emissive: rang, emissiveIntensity: 0, envMapIntensity: 0.6 });
  const l = new THREE.Mesh(new THREE.SphereGeometry(19 * q.K, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), linza);
  l.scale.z = 0.45; l.position.set(0, 14 * q.K, zf + 0.004);
  q.qosh(l, true);
  q.quti(-26, 30, 26, 58, 0, Z.yelka, q.m(0xe9e9e4, 0.55), { r: 2 });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => 0.0016, -12);
  q.belgi(74);
  return q.yakun({
    yangila(h, { natija }) {
      const on = !!natija?.yonadi;
      linza.emissiveIntensity = on ? 1.4 : 0; linza.color.set(on ? rang : new THREE.Color(rang).multiplyScalar(0.45));
    },
  });
};

// ---------------------------------------------------------------- tarmoq kirishi (klemma bloklari)
function klemmaBlok(q, x, y0, y1, rang, pe) {
  const mat = pe ? q.m(RANG.sariqYashil, 0.5) : q.m(rang, 0.5);
  q.quti(x - 11, y0, x + 11, y1, 0, Z.yelka - 0.006, mat, { r: 2 });
  q.quti(x - 10, y0 + 6, x + 10, y1 - 6, Z.yelka - 0.006, Z.yelka, mat, { r: 2 });
  if (pe) for (let yy = y0 + 4; yy < y1 - 4; yy += 10) q.quti(x - 11.2, yy, x + 11.2, yy + 4, 0.0005, Z.yelka + 0.0002, q.m(0x1f9a4a, 0.5)); // sariq-yashil chiziq
}

QURILMA.manba_3f = (q, el) => {
  q.quti(-130, -12, 130, -4, 0, 0.008, q.m(RANG.metall, 0.3, 0.85)); // DIN reyka
  const xs = { L1: -100, L2: -50, L3: 0, N: 50, PE: 100 };
  for (const [id, x] of Object.entries(xs)) {
    const pe = id === 'PE';
    klemmaBlok(q, x, -38, 24, id === 'N' ? 0x2f6fd0 : 0x8e949b, pe);
    if (!pe) q.plita(x - 9, -32, x + 9, -24, Z.yelka + 0.0004, MARKER[id], (c) => yoz(c, id, x, -27.6, { o: 6.4, w: 900, r: id === 'L1' ? '#16181b' : '#ffffff' }));
    else q.plita(x - 9, -32, x + 9, -24, Z.yelka + 0.0004, '#ffffff', (c) => yoz(c, '⏚ PE', x, -27.6, { o: 6, w: 900, r: '#3f6212' }));
    q.vint(x, -16, Z.yelka - 0.0015, 5);
  }
  // kiruvchi 5 tomirli kabel (yuqoridan): qobiq va rangli tomirlar yuqori vintlarga
  const kabelY = -120;
  q.sil(0, kabelY, 14, 0.012, 0.03, q.m(0x5c6066, 0.7), { seg: 16 });
  const yuqoriga = new THREE.Mesh(new THREE.CylinderGeometry(14 * q.K, 14 * q.K, 0.3, 16), q.m(0x5c6066, 0.7));
  yuqoriga.position.set(0, (-kabelY * q.K) + 0.15, 0.021); q.g.add(yuqoriga);
  const tomir = { L1: 0x7b4a26, L2: 0x1b1b1f, L3: 0x8e949b, N: 0x1f6fd6, PE: 'pe' };
  for (const [id, x] of Object.entries(xs)) {
    const V = (px, py, z) => new THREE.Vector3(px * q.K, -py * q.K, z);
    const c = new THREE.CatmullRomCurve3([V(x * 0.06, kabelY + 6, 0.021), V(x * 0.5, kabelY + 40, 0.03), V(x, -44, 0.034), V(x, -20, Z.yelka - 0.001)]);
    const mat = tomir[id] === 'pe' ? q.v.peMat() : q.m(tomir[id], 0.45);
    q.qosh(new THREE.Mesh(new THREE.TubeGeometry(c, 16, 3.2 * q.K, 6, false), mat));
  }
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.plita(-124, 28, 124, 40, 0.0016, '#ffffff', (c) => { c.strokeStyle = '#9aa0a8'; c.lineWidth = 0.8; c.strokeRect(-123.5, 28.5, 247, 11); yoz(c, `${el.id}  ·  ~380/220 V  ·  L1 L2 L3 N PE`, 0, 34.4, { o: 7.4, w: 800 }); });
  return q.yakun({});
};

QURILMA.vvod = (q, el) => {
  const bloklar = [['L', -80, 0x8e949b], ['N', 0, 0x2f6fd0], ['PE', 80, null]];
  q.quti(-6, -130, 6, 130, 0, 0.008, q.m(RANG.metall, 0.3, 0.85)); // vertikal DIN reyka
  for (const [id, y, rang] of bloklar) {
    const mat = rang == null ? q.m(RANG.sariqYashil, 0.5) : q.m(rang, 0.5);
    q.quti(-24, y - 24, 24, y + 24, 0, Z.yelka - 0.006, mat, { r: 2 });
    q.quti(-18, y - 22, 22, y + 22, Z.yelka - 0.006, Z.yelka, mat, { r: 2 });
    if (rang == null) for (let xx = -22; xx < 22; xx += 10) q.quti(xx, y - 24.2, xx + 4, y + 24.2, 0.0005, Z.yelka + 0.0002, q.m(0x1f9a4a, 0.5));
    q.vint(-12, y, Z.yelka - 0.0015, 5);
    q.plita(4, y - 20, 20, y - 12, Z.yelka + 0.0004, '#ffffff', (c) => yoz(c, id, 12, y - 15.6, { o: 6.4, w: 900, r: id === 'L' ? '#7b4a26' : id === 'N' ? '#1d4ed8' : '#3f6212' }));
  }
  const tomir = { L: 0x7b4a26, N: 0x1f6fd6, PE: 'pe' };
  for (const [id, y] of bloklar) {
    const V = (px, py, z) => new THREE.Vector3(px * q.K, -py * q.K, z);
    const c = new THREE.CatmullRomCurve3([V(-36, -150, 0.016), V(-36, y - 26, 0.02), V(-26, y - 4, 0.03), V(-12, y, Z.yelka - 0.001)]);
    q.qosh(new THREE.Mesh(new THREE.TubeGeometry(c, 14, 3.2 * q.K, 6, false), tomir[id] === 'pe' ? q.v.peMat() : q.m(tomir[id], 0.45)));
  }
  const kab = new THREE.Mesh(new THREE.CylinderGeometry(11 * q.K, 11 * q.K, 0.3, 16), q.m(0x5c6066, 0.7));
  kab.position.set(-36 * q.K, 150 * q.K + 0.15, 0.016); q.g.add(kab);
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.plita(-30, 128, 30, 142, 0.0016, '#ffffff', (c) => { c.strokeStyle = '#9aa0a8'; c.lineWidth = 0.8; c.strokeRect(-29.5, 128.5, 59, 13); yoz(c, `${el.id} 220V`, 0, 135.4, { o: 7.4, w: 800 }); });
  return q.yakun({});
};

// ---------------------------------------------------------------- avtomatika
QURILMA.chastota_ozgartirgich = (q, el) => {
  q.quti(-78, -116, 78, 116, 0, Z.yelka - 0.004, q.m(RANG.vfd, 0.6), { r: 6 });
  q.quti(-74, -84, 74, 84, Z.yelka - 0.004, Z.old - 0.002, q.m(0x33373d, 0.55), { r: 5 });
  q.quti(-64, -78, 44, 40, Z.old - 0.002, Z.old, q.m(RANG.vfdOld, 0.5), { r: 4 });
  for (let i = 0; i < 9; i++) q.quti(-60 + i * 13, -112, -54 + i * 13, -108, Z.yelka - 0.004, Z.yelka - 0.0032, q.m(0x16181b, 0.9)); // shamollatish
  q.quti(-60, -72, 40, -32, Z.old - 0.0005, Z.old + 0.0004, q.m(0x0b0c0e, 0.4), { r: 2 });
  const ekr = q.ekran(-58, -70, 38, -34, Z.old + 0.0006, { s: 5 });
  const tug = [[-46, 10, 0x1f9a4a, 'RUN'], [-16, 10, 0xd0302a, 'STOP'], [14, 4, 0x4a4f57, '▲'], [14, 18, 0x4a4f57, '▼']];
  for (const [x, y, r] of tug) q.quti(x - 10, y - 6, x + 10, y + 6, Z.old, Z.old + 0.0025, q.m(r, 0.45), { r: 3 });
  q.plita(-62, 20, 42, 38, Z.old + 0.0003, '#3a3e45', (c) => { yoz(c, 'RUN', -46, 28, { o: 6, w: 800, r: '#d6dae0' }); yoz(c, 'STOP/RESET', -12, 28, { o: 5.4, w: 800, r: '#d6dae0' }); yoz(c, 'Hz', 30, 28, { o: 6, w: 800, r: '#d6dae0' }); });
  q.sil(30, -14, 8, Z.old, Z.old + 0.005, q.m(0x1b1d21, 0.4), { seg: 18 }); // potensiometr
  const ledlar = [[-50, -24], [-34, -24], [-18, -24]].map(([x, y]) => { const m = q.dm(0x2a2d32, { r: 0.3 }); q.sil(x, y, 2.6, Z.old, Z.old + 0.0012, m, { din: true, seg: 10 }); return m; });
  q.plita(-58, -32, 2, -28, Z.old + 0.0003, '#3a3e45', (c) => { yoz(c, 'FWD', -50, -30, { o: 3.6, w: 800, r: '#c9ced6' }); yoz(c, 'REV', -34, -30, { o: 3.6, w: 800, r: '#c9ced6' }); yoz(c, 'ALM', -18, -30, { o: 3.6, w: 800, r: '#c9ced6' }); });
  // boshqaruv klemmalari: yashil ajraladigan klemma bloki (o‘ngda)
  q.quti(76, 8, 98, 80, 0, Z.yelka, q.m(0x1e8f4e, 0.5), { r: 2 });
  q.plita(-72, 44, 72, 80, Z.old - 0.0017, '#33373d', (c) => { yoz(c, '3~ 380V  2.2 kW  VFD', 0, 52, { o: 7.4, w: 800, r: '#d6dae0' }); yoz(c, '⚠ 5 min', -44, 66, { o: 7, w: 800, r: '#f5c400' }); });
  for (const k of el.klemmalar) q.klemma(k, k.dir2d[0] ? Z.yelka : Z.yelka - 0.004, { a: k.dir2d[0] ? 7.5 : 9 });
  q.nomlar(el.klemmalar, (k) => (k.dir2d[0] ? Z.yelka : Z.yelka - 0.004) + 0.0004, 13);
  q.belgi(132);
  return q.yakun({
    yangila(h, { natija }) {
      const k = !!natija?.kirish, on = !!h.ishlaydi, rev = h.yonalish === 'teskari';
      ekr.chiz((c, w, hh) => {
        c.fillStyle = '#060707'; c.fillRect(0, 0, w, hh);
        if (!k) return;
        yoz(c, on ? '50.00' : '0.00', w / 2 + 4, hh / 2 - 2, { o: 20, w: 800, r: '#ff3b2f', a: 'center' });
        yoz(c, on ? (rev ? 'REV' : 'FWD') : 'STOP', 10, hh - 5, { o: 5.4, w: 800, r: '#ff8a7f', a: 'left' });
      }, `${k}${on}${rev}`);
      ledlar[0].color.set(on && !rev ? 0x22c55e : 0x2a2d32); ledlar[0].emissive.set(on && !rev ? 0x16a34a : 0);
      ledlar[1].color.set(on && rev ? 0xffb020 : 0x2a2d32); ledlar[1].emissive.set(on && rev ? 0xd08000 : 0);
      ledlar[2].color.set(0x2a2d32);
    },
  });
};

QURILMA.radio_pult = (q, el) => {
  // qabul qilgich (RX) — kulrang quti, pastda klemma qatori
  q.quti(-100, -80, 24, 80, 0, Z.old - 0.008, q.m(0xd4d8dc, 0.5), { r: 8 });
  q.quti(-96, 80, 24, 108, 0, Z.yelka, q.m(0x2a2d33, 0.8), { r: 2 });
  q.quti(-92, -66, -4, 10, Z.old - 0.008, Z.old - 0.007, q.m(0xc4c9ce, 0.6), { r: 3 });
  q.plita(-90, -64, -6, 8, Z.old - 0.0067, '#c4c9ce', (c) => { yoz(c, 'RX', -48, -40, { o: 18, w: 900 }); yoz(c, '433 MHz', -48, -18, { o: 7.4, w: 800 }); yoz(c, '230V~ 2CH', -48, -4, { o: 6.4, w: 800 }); });
  const led = q.dm(0x5b1a17, { r: 0.3 });
  q.sil(-48, 40, 4.5, Z.old - 0.008, Z.old - 0.006, led, { din: true, seg: 12 });
  q.sil(10, -80, 4, Z.yelka, Z.old + 0.004, q.m(0x1b1b1f, 0.6), { seg: 10 }); // antenna asosi
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(1.8 * q.K, 1.8 * q.K, 50 * q.K, 8), q.m(0x1b1b1f, 0.5)); ant.position.set(10 * q.K, 105 * q.K, Z.old - 0.004); q.g.add(ant);
  // qo‘l pulti (TX) — sariq sanoat pulti
  q.quti(50, -86, 118, 86, 0.004, Z.old - 0.002, q.m(0xf2b318, 0.45), { r: 12 });
  q.quti(54, -78, 114, 78, Z.old - 0.002, Z.old, q.m(0x2a2d32, 0.6), { r: 8 });
  q.sil(84, -100, 4, 0.01, Z.old - 0.006, q.m(0x1b1b1f, 0.6), { seg: 10 });
  const k1 = q.quti(64, -50, 104, -20, Z.old, Z.old + 0.005, q.m(0x1b1d21, 0.45), { r: 5, din: true });
  const k2 = q.quti(64, -12, 104, 18, Z.old, Z.old + 0.005, q.m(0x1b1d21, 0.45), { r: 5, din: true });
  const stop = q.sil(84, 50, 12, Z.old, Z.old + 0.008, q.m(0xd0302a, 0.4), { seg: 18 });
  q.plita(56, -64, 112, -54, Z.old + 0.0003, '#2a2d32', (c) => yoz(c, 'TX  K1 / K2', 84, -59, { o: 6, w: 800, r: '#f2b318' }));
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, 13);
  q.belgi(122, -38);
  void stop;
  return q.yakun({
    yangila(h) {
      led.color.set(h.quvvat ? 0x22c55e : 0x5b1a17); led.emissive.set(h.quvvat ? 0x16a34a : 0);
      k1.position.z = Z.old - (h.k1 ? 0.003 : 0); k2.position.z = Z.old - (h.k2 ? 0.003 : 0);
      k1.material = h.k1 ? q.m(0xffb020, 0.4) : q.m(0x1b1d21, 0.45); k2.material = h.k2 ? q.m(0xffb020, 0.4) : q.m(0x1b1d21, 0.45);
    },
  }, () => q.amallar);
};

QURILMA.suzgich = (q, el) => {
  const shisha = new THREE.MeshPhysicalMaterial({ color: 0xeef4f8, roughness: 0.06, transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
  q.quti(-72, -60, 72, 66, 0, 0.004, q.m(0xdfe3e7, 0.6)); // orqa devor
  q.quti(-72, 62, 72, 66, 0.004, Z.old, q.m(0xb8c0c8, 0.5)); // tub
  for (const sx of [-1, 1]) q.quti(sx * 72 - 2, -60, sx * 72 + 2, 66, 0.004, Z.old, q.m(0xb8c0c8, 0.5));
  q.quti(-70, -60, 70, 62, Z.old - 0.002, Z.old, shisha, { din: true });
  const suvMat = new THREE.MeshStandardMaterial({ color: 0x2a8fd6, roughness: 0.15, transparent: true, opacity: 0.72, depthWrite: false });
  const suv = q.quti(-70, -40, 70, 62, 0.004, Z.old - 0.003, suvMat, { din: true });
  const qalqovich = new THREE.Group(); q.g.add(qalqovich);
  const qq = new THREE.Mesh(new THREE.CapsuleGeometry(8 * q.K, 14 * q.K, 4, 12).rotateZ(Math.PI / 2), q.m(0x1f6fd6, 0.4)); qq.position.set(26 * q.K, 0, 0.026);
  qalqovich.add(qq); q.qosh(qalqovich, true);
  const kabelMat = q.m(0x1b1b1f, 0.6);
  let kabel = null;
  q.quti(-34, -80, -6, -58, 0, Z.yelka, q.m(0xc0612c, 0.5), { r: 2 }); // kabel kiritgich qutisi
  q.quti(-60, -96, 60, -76, 0, Z.yelka, q.m(0x2a2d33, 0.8), { r: 2 });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, -14);
  q.belgi(82);
  const m = q.yakun({
    yangila(h) {
      const yuq = h.suv === 'yuqori', sath = yuq ? -36 : 24;
      suv.scale.y = (62 - sath) / 102; suv.position.y = -((sath + 62) / 2) * q.K;
      qalqovich.position.y = -(sath - 14) * q.K;
      if (kabel) { kabel.geometry.dispose(); q.g.remove(kabel); }
      const V = (px, py, z) => new THREE.Vector3(px * q.K, -py * q.K, z);
      kabel = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-20, -58, 0.02), V(-20, -44, 0.024), V(0, sath - 14, 0.026), V(18, sath - 14, 0.026)]), 12, 1.8 * q.K, 6, false), kabelMat);
      q.g.add(kabel);
    },
  }, () => q.amallar);
  return m;
};

QURILMA.solenoid = (q, el) => {
  const latun = q.m(RANG.latun, 0.35, 0.8);
  q.quti(-48, 0, 48, 30, 0.004, Z.old - 0.01, latun, { r: 6 });
  for (const sx of [-1, 1]) {
    q.sil(sx * 58, 15, 11, 0.008, Z.old - 0.014, q.m(0xb38f3e, 0.35, 0.8), { seg: 6 });
    q.quti(sx * 66 - 8, 7, sx * 66 + 8, 23, 0.01, Z.old - 0.016, q.m(0x9aa0a8, 0.35, 0.8));
  }
  q.quti(-22, -46, 22, -2, 0.004, Z.old - 0.004, q.m(0x1b1d21, 0.55), { r: 4 }); // g‘altak
  q.quti(-36, -72, 36, -48, 0, Z.yelka, q.m(0x2a2d33, 0.8), { r: 2 }); // DIN ulagich (klemmalar)
  q.plita(-18, -40, 18, -12, Z.old - 0.0037, '#1b1d21', (c) => { yoz(c, '230V~', 0, -32, { o: 6, w: 800, r: '#e9ebee' }); yoz(c, 'NC  G½', 0, -20, { o: 6, w: 800, r: '#e9ebee' }); });
  const oqim = q.quti(72, 11, 100, 19, 0.012, 0.02, new THREE.MeshStandardMaterial({ color: 0x2a8fd6, roughness: 0.15, transparent: true, opacity: 0.8 }), { din: true, r: 3 });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => Z.yelka + 0.0004, -14);
  q.belgi(50);
  return q.yakun({ yangila(h, { natija }) { oqim.visible = !!natija?.ochiq; } });
};

QURILMA.drossel = (q, el) => {
  q.quti(-60, -22, 60, 22, 0, Z.yelka - 0.004, q.m(0xd9dcdf, 0.4, 0.6), { r: 3 });
  for (const sx of [-1, 1]) q.quti(sx * 60 - (sx > 0 ? 0 : 26), -16, sx * 60 + (sx > 0 ? 26 : 0), 16, 0, Z.yelka, q.m(0xf1f1ee, 0.55), { r: 2 });
  q.plita(-50, -16, 50, 16, Z.yelka - 0.0037, '#d9dcdf', (c) => { yoz(c, 'BALLAST  36 W', 0, -7, { o: 7.4, w: 900 }); yoz(c, '230V~ 50Hz  0.43A', 0, 5, { o: 5.6, w: 700 }); });
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 8 });
  q.nomlar(el.klemmalar, () => 0.0016, 12);
  q.belgi(36);
  return q.yakun({});
};

QURILMA.starter = (q, el) => {
  q.quti(-26, 24, 26, 54, 0, Z.yelka, q.m(0xf1f1ee, 0.5), { r: 3 }); // patron
  q.sil(0, -6, 20, 0.004, Z.old - 0.004, q.m(0x5b8fd6, 0.35), { seg: 24 });
  q.sil(0, -6, 20, Z.old - 0.004, Z.old - 0.002, q.m(0x4a7fc6, 0.35), { r2: 17, seg: 24 });
  q.plita(-12, -12, 12, 0, Z.old - 0.0018, '#4a7fc6', (c) => yoz(c, 'S10', 0, -6, { o: 7, w: 900, r: '#ffffff' }));
  for (const k of el.klemmalar) q.klemma(k, Z.yelka, { a: 7 });
  q.nomlar(el.klemmalar, () => 0.0016, -12);
  q.belgi(66);
  return q.yakun({});
};

// ---------------------------------------------------------------- devor qurilmalari (uy)
function ramka(q, x0, y0, x1, y1) {
  q.quti(x0, y0, x1, y1, 0, 0.012, q.m(0xf4f4f1, 0.32), { r: 10 });
  q.quti(x0 + 3, y0 + 3, x1 - 3, y1 - 3, 0.012, 0.015, q.m(0xf7f7f4, 0.3), { r: 8 });
  return 0.015;
}
function ustKlemmaQatori(q, kl, y) {
  const xs = kl.map((k) => k.xy[0]);
  q.quti(Math.min(...xs) - 14, y - 12, Math.max(...xs) + 14, y + 12, 0, 0.022, q.m(0x2a2d33, 0.8), { r: 2 });
  for (const k of kl) q.klemma(k, 0.022, { a: 8 });
}

QURILMA.rozetka = (q, el) => {
  const z = ramka(q, -46, -42, 46, 50);
  q.sil(0, 6, 33, z, z + 0.002, q.m(0xefefec, 0.4), { seg: 32 });
  q.sil(0, 6, 28, z - 0.004, z + 0.0021, q.m(0xe6e6e2, 0.45), { seg: 32 }); // botiq yuz
  for (const x of [-11, 11]) q.sil(x, 6, 4.4, z - 0.0035, z + 0.0023, q.m(0x16181b, 0.8), { seg: 12 });
  for (const y of [-21, 33]) q.quti(-4, y - 4, 4, y + 4, z - 0.004, z + 0.0004, q.m(RANG.metall, 0.3, 0.85)); // yerga ulash qisqichlari
  const led = q.dm(0x9aa0a8, { r: 0.35 });
  q.sil(32, -28, 3, z, z + 0.0012, led, { din: true, seg: 10 });
  ustKlemmaQatori(q, el.klemmalar, -56);
  q.nomlar(el.klemmalar, () => 0.0226, -12);
  q.belgi(64);
  return q.yakun({ yangila(h, { natija }) { const on = holatlar(natija)[0] === 'kuchlanish_bor'; led.color.set(on ? 0xff6a2a : 0x9aa0a8); led.emissive.set(on ? 0xff4a10 : 0); } });
};

QURILMA.kalit_2y = (q, el) => {
  const z = ramka(q, -48, -48, 48, 52);
  const klav = new THREE.Group(); klav.position.set(0, -2 * q.K, z); q.g.add(klav);
  const k = new THREE.Mesh(new THREE.BoxGeometry(60 * q.K, 70 * q.K, 0.008).translate(0, 0, 0.004), q.m(0xf7f7f4, 0.28));
  const iz = new THREE.Mesh(new THREE.BoxGeometry(16 * q.K, 2 * q.K, 0.0006).translate(0, 26 * q.K, 0.0083), q.m(0xc9c9c4, 0.5));
  klav.add(k, iz); q.qosh(klav, true);
  q.quti(-6, -64 + 6, 6, -48, 0, 0.012, q.m(0x2a2d33, 0.8));
  q.quti(-40, 54, 40, 78, 0, 0.022, q.m(0x2a2d33, 0.8), { r: 2 });
  q.quti(-12, -76, 12, -52, 0, 0.022, q.m(0x2a2d33, 0.8), { r: 2 });
  for (const kk of el.klemmalar) q.klemma(kk, 0.022, { a: 8 });
  q.nomlar(el.klemmalar, () => 0.0226, -14);
  q.belgi(92);
  return q.yakun({ yangila(h) { klav.rotation.x = h.poz === 'L2' ? -0.14 : 0.14; } });
};

QURILMA.karta_kalit = (q, el) => {
  const z = ramka(q, -56, -50, 56, 50);
  q.quti(-36, -32, 36, -18, z - 0.004, z + 0.0004, q.m(0x16181b, 0.85), { r: 2 }); // karta tirqishi
  const led = q.dm(0x5b1a17, { r: 0.3 });
  q.sil(40, 30, 3, z, z + 0.0012, led, { din: true, seg: 10 });
  q.plita(-40, 6, 40, 20, z + 0.0003, '#f7f7f4', (c) => yoz(c, 'KARTA ▼', 0, 13, { o: 7.4, w: 800, r: '#4b5160' }));
  const karta = new THREE.Group(); q.g.add(karta);
  const km = new THREE.Mesh(new THREE.BoxGeometry(52 * q.K, 40 * q.K, 0.0016), q.m(0x1f4e8c, 0.35)); km.position.set(0, 58 * q.K, z + 0.003);
  karta.add(km); q.qosh(karta, true);
  q.plita(-24, -76, 24, -50, z + 0.0039, '#1f4e8c', (c) => { yoz(c, 'HOTEL', 0, -68, { o: 6.4, w: 900, r: '#ffffff' }); yoz(c, 'CARD', 0, -58, { o: 8, w: 900, r: '#ffb020' }); }, { din: true, ota: karta });
  q.quti(-44, 50, 44, 74, 0, 0.022, q.m(0x2a2d33, 0.8), { r: 2 });
  for (const kk of el.klemmalar) q.klemma(kk, 0.022, { a: 8 });
  q.nomlar(el.klemmalar, () => 0.0226, 14);
  q.belgi(88);
  return q.yakun({
    yangila(h) {
      const k = !!h.karta;
      karta.position.y = k ? -34 * q.K : 0; // 2D: karta markazi y −58 → −24 (tirqishga kiradi)
      led.color.set(k ? 0x22c55e : 0x5b1a17); led.emissive.set(k ? 0x16a34a : 0);
    },
  }, () => q.amallar);
};

QURILMA.ventilyator = (q, el) => {
  const z = ramka(q, -44, -44, 44, 52);
  q.sil(0, 4, 36, z - 0.006, z + 0.002, q.m(0xe4e6e8, 0.45), { seg: 32 });
  q.sil(0, 4, 31, z - 0.012, z - 0.006, q.m(0x2a2d32, 0.8), { seg: 28 });
  const parrak = new THREE.Group(); parrak.position.set(0, -4 * q.K, z - 0.008); q.g.add(parrak);
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(11 * q.K, 26 * q.K, 0.0016), q.m(0xf1f1ee, 0.45));
    b.position.set(0, 15 * q.K, 0); b.rotation.y = 0.35;
    const t = new THREE.Group(); t.rotation.z = (i * 2 * Math.PI) / 5; t.add(b); parrak.add(t);
  }
  parrak.add(new THREE.Mesh(new THREE.CylinderGeometry(8 * q.K, 8 * q.K, 0.006, 16).rotateX(Math.PI / 2), q.m(0xd9dcdf, 0.4)));
  q.qosh(parrak, true);
  for (let r = 12; r <= 34; r += 7) { // panjara halqalari
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * q.K, 0.0009, 4, 36), q.m(0xf4f4f1, 0.35));
    t.position.set(0, -4 * q.K, z + 0.001); q.g.add(t);
  }
  ustKlemmaQatori(q, el.klemmalar, -60);
  q.nomlar(el.klemmalar, () => 0.0226, -12);
  q.belgi(66);
  let tezlik = 0;
  return q.yakun({ yangila(h, { natija }) { tezlik = natija?.ishlaydi ? 14 : 0; }, kadr(dt) { parrak.rotation.z -= tezlik * dt; } });
};

// ---------------------------------------------------------------- motor (pol / stend polkasi)
/** Uch fazali asinxron motor: bo‘yalgan quyma korpus, bo‘ylama qovurg‘alar, ventilyator qopqog‘i, oyoqlar, klemma qutisi
 *  (qopqog‘i olingan — latun shpilkalar), pasport plastinasi, val va shponka; aylanishni ko‘rsatish uchun mufta belgisi. */
function motorReal(v, el) {
  const g = new THREE.Group();
  const R = 0.09, L = 0.28, oy = 0.04 + R;
  const boyoq = v.mat(0x3d6283, { roughness: 0.5, metalness: 0.3 });
  const toq = v.mat(0x2f4d68, { roughness: 0.55, metalness: 0.3 });
  const metall = v.mat(0xc3c8cf, { metalness: 0.85, roughness: 0.3 });
  const qora = v.mat(0x1d2024, { roughness: 0.8 });
  const din = new Set();
  const qosh = (m, d) => { g.add(m); if (d) m.traverse((o) => din.add(o)); return m; };
  const sil = (r, uz, mat, seg = 32, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, uz, seg), mat); m.rotation.z = Math.PI / 2; return m; };
  const tana = sil(R, L, boyoq); tana.position.y = oy; qosh(tana);
  for (let i = 0; i < 22; i++) { // bo‘ylama qovurg‘alar
    const a = (i / 22) * Math.PI * 2;
    if (Math.abs(Math.sin(a) - 1) < 0.08) continue;
    const q = new THREE.Mesh(new THREE.BoxGeometry(L * 0.9, 0.013, 0.0035), boyoq);
    q.position.set(0.004, oy + Math.sin(a) * (R + 0.006), Math.cos(a) * (R + 0.006)); q.rotation.x = a - Math.PI / 2;
    qosh(q);
  }
  const oldQ = sil(R * 0.97, 0.022, toq); oldQ.position.set(L / 2 + 0.011, oy, 0); qosh(oldQ);
  const orqaQ = sil(R * 0.97, 0.016, toq); orqaQ.position.set(-L / 2 - 0.008, oy, 0); qosh(orqaQ);
  const kojux = sil(R * 1.03, 0.075, boyoq, 32, R * 0.98); kojux.position.set(-L / 2 - 0.052, oy, 0); qosh(kojux);
  const panjara = new THREE.Mesh(new THREE.CircleGeometry(R * 0.95, 28), qora); panjara.rotation.y = -Math.PI / 2; panjara.position.set(-L / 2 - 0.0905, oy, 0); qosh(panjara);
  for (let r = 0.02; r < R * 0.92; r += 0.016) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0022, 4, 28), boyoq); t.rotation.y = Math.PI / 2; t.position.set(-L / 2 - 0.0908, oy, 0); qosh(t); }
  for (let i = 0; i < 10; i++) { // kojux shamollatish tirqishlari
    const a = (i / 10) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.0025), qora);
    s.position.set(-L / 2 - 0.052, oy + Math.sin(a) * (R * 1.03), Math.cos(a) * (R * 1.03)); s.rotation.x = a - Math.PI / 2; qosh(s);
  }
  for (const z of [-0.065, 0.065]) { // oyoqlar (boltli)
    const o = new THREE.Mesh(new THREE.BoxGeometry(L * 0.72, 0.042, 0.03), boyoq); o.position.set(0, 0.021, z); qosh(o);
    const t = new THREE.Mesh(new THREE.BoxGeometry(L * 0.86, 0.008, 0.05), boyoq); t.position.set(0, 0.004, z); qosh(t);
    for (const x of [-L * 0.36, L * 0.36]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 6), metall); b.position.set(x, 0.01, z + Math.sign(z) * 0.008); qosh(b); }
  }
  const rama = new THREE.Mesh(new THREE.BoxGeometry(L + 0.22, 0.012, 0.24), v.mat(0x4b5058, { roughness: 0.6, metalness: 0.4 })); rama.position.set(0.03, -0.006 + 0.0001, 0); qosh(rama);
  // val, shponka va mufta (aylanadi)
  const val = sil(0.012, 0.09, metall, 16); val.position.set(L / 2 + 0.06, oy, 0); qosh(val, true);
  const mufta = new THREE.Group(); mufta.position.set(L / 2 + 0.1, oy, 0);
  const md = sil(0.032, 0.022, v.mat(0x2b2f35, { roughness: 0.5, metalness: 0.5 }), 24); mufta.add(md);
  const belgi = new THREE.Mesh(new THREE.BoxGeometry(0.0225, 0.03, 0.008), v.mat(0xf2c200, { roughness: 0.45 })); belgi.position.set(0, 0.018, 0); mufta.add(belgi);
  const shp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.006), metall); shp.position.set(-0.03, 0.012, 0); mufta.add(shp);
  qosh(mufta, true);
  // klemma qutisi (qopqog‘i olingan): ichida klemma taxtasi va latun shpilkalar
  const kq = { w: 0.12, h: 0.05, d: 0.1 };
  const ty = oy + R - 0.01, tepa = ty + kq.h;
  const quti = new THREE.Mesh(new THREE.BoxGeometry(kq.w, kq.h, kq.d), boyoq); quti.position.set(0, ty + kq.h / 2, 0); qosh(quti);
  const gardish = new THREE.Mesh(new THREE.BoxGeometry(kq.w + 0.008, 0.006, kq.d + 0.008), toq); gardish.position.set(0, tepa - 0.003, 0); qosh(gardish);
  const taxta = new THREE.Mesh(new THREE.BoxGeometry(kq.w - 0.016, 0.004, kq.d - 0.016), v.mat(0x3a3d42, { roughness: 0.8 })); taxta.position.set(0, tepa - 0.0005, 0); qosh(taxta);
  const salnik = sil(0.012, 0.022, qora, 12); salnik.rotation.set(0, 0, 0); salnik.rotation.x = Math.PI / 2; salnik.position.set(-0.03, ty + 0.025, kq.d / 2 + 0.011); qosh(salnik);
  const latun = v.mat(0xc8a046, { roughness: 0.35, metalness: 0.8 });
  const klemmalar = {};
  const asosiy = el.klemmalar.filter((k) => k.id !== 'PE');
  const qator = asosiy.length > 4 ? [asosiy.slice(0, 3), asosiy.slice(3)] : [asosiy];
  qator.forEach((qq, qi) => {
    qq.forEach((k, i) => {
      const x = (i - (qq.length - 1) / 2) * 0.03;
      const z = qator.length > 1 ? (qi ? 0.025 : -0.025) : 0;
      klemmalar[k.id] = { pos: [x, tepa + 0.004, z], dir: [0, 1, 0.15], r: 0.008 };
      const shpilka = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.012, 8), latun); shpilka.position.set(x, tepa + 0.004, z); qosh(shpilka);
      const gayka = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.003, 6), latun); gayka.position.set(x, tepa + 0.0025, z); qosh(gayka);
      g.add(v.yorliq(k.yorliq, { olcham: 0.013, x, y: tepa + 0.022, z: z + 0.012, rang: KLEMMA_RANG[klemmaTuri(k.yorliq)] }));
    });
  });
  if (el.klemmalar.some((k) => k.id === 'PE')) {
    klemmalar.PE = { pos: [kq.w / 2 + 0.004, ty + 0.02, 0.03], dir: [1, 0, 0.3], r: 0.008 };
    const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 8), latun); pb.rotation.z = Math.PI / 2; pb.position.set(kq.w / 2 + 0.003, ty + 0.02, 0.03); qosh(pb);
    g.add(v.yorliq('PE', { olcham: 0.013, x: kq.w / 2 + 0.022, y: ty + 0.04, z: 0.03, rang: KLEMMA_RANG.pe }));
  }
  // pasport plastinasi (alyumin) — old tomonda
  const pas = v.tekstura(240, 130, (x, w, h) => {
    x.fillStyle = '#d7dbdf'; x.fillRect(0, 0, w, h); x.strokeStyle = '#7a8088'; x.lineWidth = 3; x.strokeRect(4, 4, w - 8, h - 8);
    x.fillStyle = '#16181b'; x.textAlign = 'center';
    x.font = '900 22px Arial, sans-serif'; x.fillText('3~ MOTOR  AIR 90L4', w / 2, 32);
    x.font = '800 18px Arial, sans-serif'; x.fillText('2.2 kW   1420 min⁻¹   50 Hz', w / 2, 60);
    x.fillText('Δ/Y  220/380 V   8.7/5.0 A', w / 2, 86); x.fillText('IP54   cos φ 0.81   IC411', w / 2, 112);
  });
  const plast = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.054), new THREE.MeshStandardMaterial({ map: pas, roughness: 0.4, metalness: 0.5, envMapIntensity: 0.55 }));
  plast.position.set(-0.02, oy + 0.008, R + 0.0105); qosh(plast);
  g.add(v.yorliq(el.id, { olcham: 0.028, x: 0.11, y: oy + R + 0.05, z: 0.02, fon: 'rgba(255,255,255,.92)', rang: '#111318' }));
  let tezlik = 0;
  const statikQism = new Set(); g.traverse((o) => { if (o.isMesh && !din.has(o)) statikQism.add(o); });
  return {
    obj: g, klemmalar, bosish: [], statikQism,
    yangila(h, { natija }) {
      const hol = natija?.holatlar || [];
      tezlik = hol.includes('ishlaydi') ? (hol.includes('teskari') ? -1 : 1) * (hol.includes('yulduz') ? 9 : 16) : 0;
    },
    kadr(dt) { mufta.rotation.x += tezlik * dt; val.rotation.x += tezlik * dt; },
  };
}

/**
 * View3D `o.realModel` hook'i: real model yoki null (lab modeli ishlatiladi).
 * yordam.naqsh — nusxadagi view3d-avto.js naqsh() (2D rasm o‘lchovi: tana, ramka, amallar).
 */
export function realModel(v, el, j, yordam) {
  if (j.tur === 'pol') return motorReal(v, el);
  const f = QURILMA[el.tur];
  if (!f || !yordam?.naqsh || (j.tur !== 'shit' && j.tur !== 'devor' && j.tur !== 'shift')) return null;
  const lab = v.lab;
  const n = yordam.naqsh(el, lab.holat[el.id] || {}, lab.sim.natija[el.id] || {}, !!lab.sim.yuklamalar[el.id]?.yonadi);
  // Ramka: 2D rasmi ramkasi + real qismlar (klemma bloklari, belgi yorlig‘i) uchun zaxira
  const F = { x: n.toliq.x - 40, y: n.toliq.y - 40, w: n.toliq.w + 80, h: n.toliq.h + 80 };
  const q = new Q(v, el, j, F, n.toliq);
  q.amallar = n.amallar;
  const m = f(q, el, n);
  if (!m) return null;
  if (m.amalTop) {
    const asl = m.yangila;
    m.yangila = (h, o) => {
      asl?.(h, o);
      q.amallar = yordam.naqsh(el, h, o?.natija || {}, !!o?.yonadi, n.toliq).amallar;
    };
  }
  if (j.tur === 'shift') m.obj.rotation.x = Math.PI / 2; // old yuzasi pastga qaraydi (lab naqsh bilan bir xil)
  return m;
}

export const REAL_TURLAR = Object.keys(QURILMA);
