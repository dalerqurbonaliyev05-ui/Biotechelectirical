// RoomBuilder: layout obyektidan (layouts/*.json) protsedura bilan xona — tashqi 3D model, tashqi tekstura YO‘Q.
// Natija ataylab kam draw call:
//   1) «qobiq» — pol, devorlar, shift, shit korpusi, DIN reykalar, kabel kanali, stollar, asboblar, g‘altaklar, plakat…
//      BITTA BufferGeometry (vertex rang + bitta canvas-atlas UV), bitta material (past: Lambert, orta/yuqori: Standard);
//   2) «nur» — LED tasmalar, shift chiroqlari, deraza manzarasi: bitta Basic material (emissiv ko‘rinish, yorug‘lik hisobsiz);
//   3) aksent chizig‘i (faol topshiriq — amber), HUD topshiriq paneli (canvas, cyan ramka) — alohida, holati o‘zgaradi.
// Yorug‘lik: 1 hemisphere + 1 directional (soya faqat «yuqori» da, yumshoq).
// Koordinata: layout X (0…W) → sahna x = X − W/2; Z → z (0 — shimol, shit devori; D — janub, eshik).
import * as THREE from 'three';
import { eshikJoylari } from './layout.js';

const ATLAS_MANTIQ = 1024; // atlas chizmasi 1024 birlikda, haqiqiy hajm sifatga qarab (past 512)
// Atlas hududlari [x, y, w, h] (1024 birlikda)
const H = {
  oq: [4, 4, 24, 24],
  pol: [32, 0, 224, 224],
  panel: [256, 0, 224, 480],
  shifer: [480, 0, 224, 224],
  plakat: [704, 0, 320, 448],
  belgi: [480, 224, 224, 200],
  deraza: [0, 480, 448, 320],
  asbob: [448, 480, 576, 288],
  yozuv: [0, 800, 1024, 112],
  shitOrqa: [0, 912, 512, 112],
  stol: [512, 912, 256, 112],
};

const hex = (s) => new THREE.Color(s);

/** Atlas: bitta canvas, barcha naqshlar (pol, panel, shifer, plakat, xavfsizlik belgisi, deraza manzarasi, asbob devori, yozuv). */
export function atlasChiz(L, hajm) {
  const c = document.createElement('canvas');
  c.width = c.height = hajm;
  const x = c.getContext('2d');
  const k = hajm / ATLAS_MANTIQ;
  x.setTransform(k, 0, 0, k, 0, 0);
  const P = L.palitra;
  // oq (vertex rang uchun toza yuza)
  x.fillStyle = '#ffffff'; x.fillRect(...H.oq);
  // pol: to‘q epoksi, mayda dog‘lar va yumshoq bliklar (1 m plitka)
  {
    const [a, b, w, h] = H.pol;
    x.fillStyle = '#ffffff'; x.fillRect(a, b, w, h);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.08})`; x.fillRect(a + rnd() * w, b + rnd() * h, 1.5, 1.5); }
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.08})`; x.fillRect(a + rnd() * w, b + rnd() * h, 1.2, 1.2); }
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.strokeRect(a + 1, b + 1, w - 2, h - 2);
  }
  // devor paneli: och kulrang-oq, chetida tirqish (choki)
  {
    const [a, b, w, h] = H.panel;
    const g = x.createLinearGradient(0, b, 0, b + h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#eef0f2');
    x.fillStyle = g; x.fillRect(a, b, w, h);
    x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(a, b, 3, h); x.fillRect(a + w - 3, b, 3, h); x.fillRect(a, b + h - 3, w, 3);
    x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillRect(a + 3, b, 2, h);
  }
  // grafit shifer (pastki qism)
  {
    const [a, b, w, h] = H.shifer;
    x.fillStyle = '#ffffff'; x.fillRect(a, b, w, h);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${0.03 + (i % 5) * 0.012})`; x.fillRect(a, b + i * (h / 40), w, h / 80); }
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(a, b, 3, h); x.fillRect(a + w - 3, b, 3, h);
  }
  // plakat: «Elektr xavfsizligi qoidalari»
  {
    const [a, b, w, h] = H.plakat;
    x.fillStyle = P.oq; x.fillRect(a, b, w, h);
    x.fillStyle = P.grafit; x.fillRect(a, b, w, 70);
    x.fillStyle = P.aksent; x.fillRect(a, b + 70, w, 8);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = 'bold 30px system-ui, sans-serif';
    x.fillText('XAVFSIZLIK', a + w / 2, b + 47);
    x.textAlign = 'left'; x.fillStyle = P.grafit; x.font = '23px system-ui, sans-serif';
    ['1. Kuchlanishni o‘chiring', '2. Tekshirib ko‘ring', '3. Yerga ulang', '4. Belgi qo‘ying', '5. Keyin ishlang'].forEach((q, i) => {
      x.fillStyle = [P.xato, P.aksent, P.togri, P.hud, P.grafit][i]; x.fillRect(a + 22, b + 112 + i * 62, 14, 14);
      x.fillStyle = P.grafit; x.fillText(q, a + 48, b + 126 + i * 62);
    });
    x.strokeStyle = P.metall; x.lineWidth = 6; x.strokeRect(a + 3, b + 3, w - 6, h - 6);
  }
  // xavfsizlik belgisi: sariq uchburchak, chaqmoq
  {
    const [a, b, w, h] = H.belgi;
    x.fillStyle = '#ffffff'; x.fillRect(a, b, w, h);
    x.fillStyle = P.aksent; x.strokeStyle = P.grafit; x.lineWidth = 12; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(a + w / 2, b + 16); x.lineTo(a + w - 18, b + h - 16); x.lineTo(a + 18, b + h - 16); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = P.grafit;
    x.beginPath(); x.moveTo(a + w / 2 + 12, b + 62); x.lineTo(a + w / 2 - 20, b + 130); x.lineTo(a + w / 2 + 2, b + 130);
    x.lineTo(a + w / 2 - 12, b + 172); x.lineTo(a + w / 2 + 24, b + 112); x.lineTo(a + w / 2 + 2, b + 112); x.closePath(); x.fill();
  }
  // deraza manzarasi: osmon, uzoqdagi binolar (emissiv — yorug‘ ko‘rinadi)
  {
    const [a, b, w, h] = H.deraza;
    const g = x.createLinearGradient(0, b, 0, b + h);
    g.addColorStop(0, '#9fd2f5'); g.addColorStop(0.7, '#dff1fb'); g.addColorStop(1, '#c9d6c3');
    x.fillStyle = g; x.fillRect(a, b, w, h);
    const bino = [[0.02, 0.45], [0.14, 0.62], [0.27, 0.38], [0.4, 0.55], [0.55, 0.3], [0.68, 0.5], [0.8, 0.4], [0.9, 0.6]];
    for (const [u, v] of bino) {
      x.fillStyle = 'rgba(70,90,110,0.45)';
      x.fillRect(a + u * w, b + v * h, w * 0.1, h * (1 - v));
    }
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(a, b + h * 0.48, w, 3);
  }
  // asbob devori: perforatsiyali taxta, asboblar silueti
  {
    const [a, b, w, h] = H.asbob;
    x.fillStyle = '#ffffff'; x.fillRect(a, b, w, h);
    x.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 14; i < w; i += 22) for (let j = 14; j < h; j += 22) { x.beginPath(); x.arc(a + i, b + j, 2.6, 0, 7); x.fill(); }
    const tool = (tx, ty, f) => { x.save(); x.translate(a + tx, b + ty); f(); x.restore(); };
    x.lineCap = 'round';
    // otvertkalar
    [[50, P.xato], [92, P.aksent], [134, P.hud]].forEach(([tx, r]) => tool(tx, 40, () => {
      x.fillStyle = r; x.fillRect(-9, 0, 18, 70); x.fillStyle = P.metall; x.fillRect(-3, 70, 6, 90);
    }));
    // ombir (passatijlar)
    tool(230, 40, () => {
      x.strokeStyle = P.xato; x.lineWidth = 14; x.beginPath(); x.moveTo(-18, 0); x.lineTo(-4, 120); x.moveTo(18, 0); x.lineTo(4, 120); x.stroke();
      x.strokeStyle = P.metall; x.lineWidth = 10; x.beginPath(); x.moveTo(-4, 120); x.lineTo(-2, 190); x.moveTo(4, 120); x.lineTo(2, 190); x.stroke();
    });
    // sim kesgich (stripper)
    tool(320, 40, () => {
      x.strokeStyle = P.aksent; x.lineWidth = 14; x.beginPath(); x.moveTo(-16, 0); x.lineTo(-3, 110); x.moveTo(16, 0); x.lineTo(3, 110); x.stroke();
      x.fillStyle = P.metall; x.fillRect(-9, 110, 18, 60);
    });
    // multimetr
    tool(450, 36, () => {
      x.fillStyle = P.aksent; x.fillRect(-55, 0, 110, 190); x.fillStyle = P.grafit; x.fillRect(-42, 14, 84, 46);
      x.fillStyle = P.togri; x.font = 'bold 30px ui-monospace, monospace'; x.textAlign = 'center'; x.fillText('230', 0, 48);
      x.fillStyle = P.grafit; x.beginPath(); x.arc(0, 110, 30, 0, 7); x.fill();
    });
    x.fillStyle = P.grafit; x.font = 'bold 26px system-ui, sans-serif'; x.textAlign = 'left';
    x.fillText('ASBOBLAR', a + 20, b + h - 18);
  }
  // yozuv: laboratoriya nomi (o‘zbekcha — hamma matn o‘zbekcha)
  {
    const [a, b, w, h] = H.yozuv;
    x.fillStyle = P.grafit; x.fillRect(a, b, w, h);
    x.fillStyle = P.aksent; x.fillRect(a, b + h - 8, w, 8);
    const nom = String(L.nom?.uz || 'Laboratoriya').toUpperCase();
    let f = 58;
    x.font = `bold ${f}px system-ui, sans-serif`;
    while (f > 30 && x.measureText(nom).width > w - 60) { f -= 2; x.font = `bold ${f}px system-ui, sans-serif`; } // sig‘sin
    x.fillStyle = '#fff'; x.textAlign = 'center';
    x.fillText(nom, a + w / 2, b + 52 + f * 0.38);
  }
  // shit orqa paneli: perforatsiya
  {
    const [a, b, w, h] = H.shitOrqa;
    x.fillStyle = '#ffffff'; x.fillRect(a, b, w, h);
    x.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 8; i < w; i += 16) for (let j = 8; j < h; j += 16) x.fillRect(a + i, b + j, 5, 3);
  }
  // stol usti: mayda donador
  {
    const [a, b, w, h] = H.stol;
    x.fillStyle = '#ffffff'; x.fillRect(a, b, w, h);
    for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(0,0,0,${0.03 + (i % 7) * 0.008})`; x.fillRect(a + ((i * 37) % w), b + ((i * 53) % h), 2, 1); }
  }
  return c;
}

/** Geometriya yig‘uvchi: barcha to‘rtburchak/quti/silindrlar BITTA bufferga (pozitsiya, normal, uv, rang). */
export class GeoYig {
  constructor(atlasHajm = ATLAS_MANTIQ) { this.p = []; this.n = []; this.uv = []; this.c = []; this.ix = []; this.ah = atlasHajm; }

  /** UV hududi (atlas 1024 birlikda) → [u0, v0, u1, v1]; yarim teksel ichkariga (qo‘shni hudud oqib kirmasin). */
  uvR(r) {
    const e = 1.5; // birlik
    return [(r[0] + e) / ATLAS_MANTIQ, 1 - (r[1] + r[3] - e) / ATLAS_MANTIQ, (r[0] + r[2] - e) / ATLAS_MANTIQ, 1 - (r[1] + e) / ATLAS_MANTIQ];
  }

  /** To‘rtburchak: o — burchak, u, v — tomon vektorlari (o, o+u, o+u+v, o+v), normal u×v yo‘nalishida. */
  quad(o, u, v, rang, hudud = H.oq) {
    const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize();
    const b = this.p.length / 3;
    const [u0, v0, u1, v1] = this.uvR(hudud);
    const pts = [o, [o[0] + u[0], o[1] + u[1], o[2] + u[2]], [o[0] + u[0] + v[0], o[1] + u[1] + v[1], o[2] + u[2] + v[2]], [o[0] + v[0], o[1] + v[1], o[2] + v[2]]];
    const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const c = hex(rang);
    for (let i = 0; i < 4; i++) { this.p.push(...pts[i]); this.n.push(n.x, n.y, n.z); this.uv.push(...uvs[i]); this.c.push(c.r, c.g, c.b); }
    this.ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }

  /** Quti: markaz, o‘lcham; yuzlar bitta rangda (oldi — ixtiyoriy alohida hudud/rang). */
  quti([x, y, z], [w, h, d], rang, o = {}) {
    const a = [x - w / 2, y - h / 2, z - d / 2];
    const yuz = o.yuz || H.oq;
    const old = o.old || yuz, oldRang = o.oldRang || rang;
    const ust = o.ustRang || rang;
    if (!o.oldsiz) this.quad([a[0], a[1], a[2] + d], [w, 0, 0], [0, h, 0], oldRang, old); // +z
    if (!o.orqasiz) this.quad([a[0] + w, a[1], a[2]], [-w, 0, 0], [0, h, 0], rang, yuz); // −z
    this.quad([a[0] + w, a[1], a[2] + d], [0, 0, -d], [0, h, 0], rang, yuz); // +x
    this.quad([a[0], a[1], a[2]], [0, 0, d], [0, h, 0], rang, yuz); // −x
    this.quad([a[0], a[1] + h, a[2] + d], [w, 0, 0], [0, 0, -d], ust, o.ustHudud || yuz); // +y
    if (!o.ostsiz) this.quad([a[0], a[1], a[2]], [w, 0, 0], [0, 0, d], rang, yuz); // −y
  }

  /** Silindr (o‘qi: 'x' | 'y' | 'z'), yon yuza + ikki qopqoq. */
  silindr([x, y, z], r, uz, oq, rang, seg = 14, qopqoqRang = rang) {
    const c = hex(rang), cq = hex(qopqoqRang);
    const [u0, v0] = this.uvR(H.oq);
    const nuqta = (t, s) => {
      const a = Math.cos(t) * r, b = Math.sin(t) * r;
      if (oq === 'x') return [x + s * uz / 2, y + a, z + b];
      if (oq === 'y') return [x + a, y + s * uz / 2, z + b];
      return [x + a, y + b, z + s * uz / 2];
    };
    const normal = (t) => {
      const a = Math.cos(t), b = Math.sin(t);
      return oq === 'x' ? [0, a, b] : oq === 'y' ? [a, 0, b] : [a, b, 0];
    };
    const b0 = this.p.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      for (const s of [-1, 1]) { this.p.push(...nuqta(t, s)); this.n.push(...normal(t)); this.uv.push(u0, v0); this.c.push(c.r, c.g, c.b); }
    }
    for (let i = 0; i < seg; i++) { const a = b0 + i * 2; this.ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    for (const s of [-1, 1]) {
      const m = this.p.length / 3;
      const ax = oq === 'x' ? [x + s * uz / 2, y, z] : oq === 'y' ? [x, y + s * uz / 2, z] : [x, y, z + s * uz / 2];
      const nn = oq === 'x' ? [s, 0, 0] : oq === 'y' ? [0, s, 0] : [0, 0, s];
      this.p.push(...ax); this.n.push(...nn); this.uv.push(u0, v0); this.c.push(cq.r, cq.g, cq.b);
      for (let i = 0; i <= seg; i++) { this.p.push(...nuqta((i / seg) * Math.PI * 2, s)); this.n.push(...nn); this.uv.push(u0, v0); this.c.push(cq.r, cq.g, cq.b); }
      for (let i = 0; i < seg; i++) { if (s > 0) this.ix.push(m, m + 1 + i, m + 2 + i); else this.ix.push(m, m + 2 + i, m + 1 + i); }
    }
  }

  geometriya() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.ix);
    g.computeBoundingSphere();
    return g;
  }

  get uchburchak() { return this.ix.length / 3; }
}

/** Sifat darajasiga qarab atlas hajmi (past 512², orta/yuqori 1024²). */
export const atlasHajmi = (sifatNom) => (sifatNom === 'past' ? 512 : 1024);

/**
 * Xonani qurish. v — View3D (scene, sifat, maxAniso), L — to‘liq layout.
 * Qaytaradi: { qobiq, nur, aksent, hud, eshikJoylar, yorugliklar, uchburchak, yoqot() }.
 */
export function xonaQur(v, L) {
  const { x: W, z: D, h: HH } = L.olcham;
  const P = L.palitra;
  const sx = (X) => X - W / 2;
  const past = v.sifat.nom === 'past';
  const ah = atlasHajmi(v.sifat.nom);
  const atlas = atlasChiz(L, ah);
  const tex = new THREE.CanvasTexture(atlas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(past ? 2 : 4, v.maxAniso || 1);
  const g = new GeoYig(ah); // qobiq
  const gn = new GeoYig(ah); // nur (emissiv)
  const s = L.shit;
  const shX = sx(s.x), shY0 = s.pol ?? 0.2, shY1 = shY0 + s.bal, shW = s.en;
  const e = L.eshik;
  const DEVOR_PAST = 0.95; // grafit shifer balandligi

  // --- pol (1 m plitka) va shift ---
  for (let i = 0; i < Math.ceil(W); i++) {
    for (let j = 0; j < Math.ceil(D); j++) {
      const w = Math.min(1, W - i), d = Math.min(1, D - j);
      g.quad([-W / 2 + i, 0, j], [0, 0, d], [w, 0, 0], P.pol, [H.pol[0], H.pol[1], H.pol[2] * w, H.pol[3] * d]);
    }
  }
  g.quad([-W / 2, HH, 0], [W, 0, 0], [0, 0, D], P.shift); // shift (pastga qaragan)
  // --- devorlar: pastda grafit shifer, tepasida och panellar (1.2 m) ---
  const devor = (nom) => {
    // har devor uchun: boshlanish nuqtasi, yo‘nalish (ichkaridan qaraganda chapdan o‘ngga), uzunligi
    const d = {
      shimol: { o: [-W / 2, 0, 0], u: [1, 0, 0], L: W },
      janub: { o: [W / 2, 0, D], u: [-1, 0, 0], L: W },
      garb: { o: [-W / 2, 0, D], u: [0, 0, -1], L: D },
      sharq: { o: [W / 2, 0, 0], u: [0, 0, 1], L: D },
    }[nom];
    const qadam = 1.2;
    for (let t = 0; t < d.L - 1e-6; t += qadam) {
      const l = Math.min(qadam, d.L - t);
      const o = [d.o[0] + d.u[0] * t, 0, d.o[2] + d.u[2] * t];
      const u = [d.u[0] * l, 0, d.u[2] * l];
      g.quad(o, u, [0, DEVOR_PAST, 0], P.devor, [H.shifer[0], H.shifer[1], H.shifer[2] * (l / qadam), H.shifer[3]]);
      g.quad([o[0], DEVOR_PAST, o[2]], u, [0, HH - DEVOR_PAST, 0], P.devorOch, [H.panel[0], H.panel[1], H.panel[2] * (l / qadam), H.panel[3] * ((HH - DEVOR_PAST) / 1.9)]);
    }
    // plintus (metall chiziq) va shifer ustidagi chiziq
    const ich = nom === 'shimol' ? [0, 0, 1] : nom === 'janub' ? [0, 0, -1] : nom === 'garb' ? [1, 0, 0] : [-1, 0, 0];
    for (const [y, h, rang] of [[0, 0.06, P.grafit], [DEVOR_PAST - 0.012, 0.024, P.metall]]) {
      const o = [d.o[0] + ich[0] * 0.004, y, d.o[2] + ich[2] * 0.004];
      g.quad(o, [d.u[0] * d.L, 0, d.u[2] * d.L], [0, h, 0], rang);
    }
  };
  ['shimol', 'janub', 'garb', 'sharq'].forEach(devor);

  // --- SHIMOL: shit korpusi (yon devorlari, tepa/past, orqa perforatsiyali panel), DIN reykalar ---
  const KZ = 0.26; // korpus chuqurligi
  const korpus = s.korpus !== false; // qo‘lda sozlangan sahna3d sxemasida o‘z shiti bor — katta korpus chizilmaydi
  const ram = 0.05;
  const din = s.din ?? 3;
  const dinY = v.avto?.uyDin?.length ? v.avto.uyDin : Array.from({ length: din }, (_, i) => shY1 - (s.bal / din) * (i + 0.5));
  if (korpus) {
    g.quad([shX - shW / 2, shY0, 0.006], [shW, 0, 0], [0, s.bal, 0], '#b4bcc4', H.shitOrqa); // orqa panel
    g.quti([shX - shW / 2 - ram / 2, (shY0 + shY1) / 2, KZ / 2], [ram, s.bal + ram * 2, KZ], P.panel, { ustRang: '#66727F' });
    g.quti([shX + shW / 2 + ram / 2, (shY0 + shY1) / 2, KZ / 2], [ram, s.bal + ram * 2, KZ], P.panel, { ustRang: '#66727F' });
    g.quti([shX, shY1 + ram / 2, KZ / 2], [shW, ram, KZ], P.panel);
    g.quti([shX, shY0 - ram / 2, KZ / 2], [shW, ram, KZ], P.panel);
    for (const y of dinY) g.quti([shX, y, 0.012], [shW - 0.08, 0.035, 0.01], P.metall, { ustRang: '#e6eaee' });
    g.quti([shX, (0.12 + shY0) / 2, 0.035], [0.12, shY0 - 0.12 + 0.02, 0.06], P.oq);
  }
  // stend (shit yonidagi doska: shitdan tashqaridagi qurilmalar — shit-joylash.js stendJoylash): panel, rom, motor polkalari, kronshteynlar
  const st = korpus ? v.avto?.uyStend : null;
  if (st) {
    const sw = st.x1 - st.x0, sc = (st.x0 + st.x1) / 2, sh = st.y1 - st.y0, sy = (st.y0 + st.y1) / 2;
    g.quad([st.x0, st.y0, 0.006], [sw, 0, 0], [0, sh, 0], '#b4bcc4', H.shitOrqa);
    for (const x of [st.x0 - ram / 2, st.x1 + ram / 2]) g.quti([x, sy, KZ / 2], [ram, sh + ram * 2, KZ], P.panel, { ustRang: '#66727F' });
    g.quti([sc, st.y1 + ram / 2, KZ / 2], [sw, ram, KZ], P.panel);
    g.quti([sc, st.y0 - ram / 2, KZ / 2], [sw, ram, KZ], P.panel);
    for (const y of st.polkalar) g.quti([sc, y - 0.0125, 0.16], [sw, 0.025, 0.32], P.panel, { ustRang: '#66727F' });
    for (const [x, y, z] of st.kronshteynlar) g.quti([x, y - 0.01, z / 2 + 0.003], [0.03, 0.02, z], P.metall);
  }
  // kabel kanali (shit ostidan devor bo‘ylab)
  g.quti([0, 0.12, 0.035], [W - 0.1, 0.07, 0.07], P.oq, { ustRang: '#ffffff' });
  // laboratoriya nomi (shit ustida, LED tasma tepasida)
  const yozW = Math.min(2.8, W - 1.6), yozH = yozW * (112 / 1024); // atlas hududi 1024×112
  g.quad([shX - yozW / 2, Math.min(HH - 0.08 - yozH, shY1 + 0.2), 0.008], [yozW, 0, 0], [0, yozH, 0], '#ffffff', H.yozuv);

  // --- YON DEVORLAR: modul (asboblar | simlar | bosh) har ikki tomonga qo‘yiladi (layout.devorlar.garb / sharq) ---
  // d — devordan ichkariga masofa; devordagi to‘rtburchak ichkaridan qaraganda chapdan o‘ngga (matn to‘g‘ri o‘qiladi)
  const yon = (tomon) => {
    const garb = tomon === 'garb';
    const X = (d) => (garb ? -W / 2 + d : W / 2 - d);
    const devorQuad = (z0, z1, y0, h, rang, hudud, d = 0.006, ng = g) => (garb
      ? ng.quad([X(d), y0, z1], [0, 0, -(z1 - z0)], [0, h, 0], rang, hudud)
      : ng.quad([X(d), y0, z0], [0, 0, z1 - z0], [0, h, 0], rang, hudud));
    return { X, devorQuad };
  };
  const asboblar = (tomon) => {
    // asbob devori, polka, ish stoli 2.2×0.6 (h 0.9)
    const { X, devorQuad } = yon(tomon);
    const stolZ = L.stol?.z ?? 1.9, stolL = 2.2;
    devorQuad(stolZ - stolL / 2 + 0.2, stolZ + stolL / 2 - 0.2, 1.05, 0.82, '#e8d7b0', H.asbob);
    g.quti([X(0.15), 2.0, stolZ], [0.3, 0.03, stolL - 0.2], P.panel); // polka
    for (const dz of [-0.85, 0.85]) g.quti([X(0.06), 1.95, stolZ + dz], [0.12, 0.1, 0.03], P.metall);
    [[-0.7, '#35C6F4', 0.22], [-0.38, P.aksent, 0.18], [0.0, '#C9D0D7', 0.25], [0.45, P.togri, 0.2]].forEach(([dz, r, hh]) => g.quti([X(0.15), 2.015 + hh / 2, stolZ + dz], [0.22, hh, 0.22], r));
    g.quti([X(0.3), 0.9 - 0.02, stolZ], [0.6, 0.04, stolL], '#c9cfd5', { ustHudud: H.stol, ustRang: '#bfc6cd' }); // stol usti
    for (const [dx, dz] of [[0.05, -1.05], [0.55, -1.05], [0.05, 1.05], [0.55, 1.05]]) g.quti([X(dx), 0.43, stolZ + dz], [0.05, 0.86, 0.05], P.grafit);
    // stol ustidagi buyumlar: o‘lchov asbobi, sinov paneli, qog‘oz
    g.quti([X(0.32), 0.95, stolZ - 0.55], [0.22, 0.06, 0.3], P.aksent, { ustRang: '#232a31' });
    g.quti([X(0.28), 1.04, stolZ + 0.2], [0.34, 0.24, 0.5], P.grafit, { oldRang: '#2f3842' });
    g.quti([X(0.4), 0.93, stolZ + 0.75], [0.25, 0.02, 0.18], '#ffffff');
  };
  const simlar = (tomon) => {
    // xavfsizlik belgisi, sim g‘altaklari (qizil, ko‘k, sariq-yashil, oq), plakat, deraza, kalit
    const { X, devorQuad } = yon(tomon);
    devorQuad(0.35, 0.77, 1.55, 0.38, '#ffffff', H.belgi);
    const gZ0 = 1.15, gQadam = 0.42;
    g.quti([X(0.2), 0.62, gZ0 + 1.5 * gQadam], [0.42, 0.04, 4 * gQadam + 0.2], P.panel);
    for (const z of [gZ0 - 0.26, gZ0 + 3 * gQadam + 0.26]) g.quti([X(0.2), 1.0, z], [0.42, 0.8, 0.03], P.panel); // yon taxtalar
    g.silindr([X(0.2), 1.0, gZ0 + 1.5 * gQadam], 0.018, 4 * gQadam + 0.3, 'z', P.metall, 10);
    ['#d63c3c', '#2f66d4', '#c7c22a', '#f2f2f2'].forEach((r, i) => {
      const z = gZ0 + i * gQadam;
      for (const dz of [-0.16, 0.16]) g.silindr([X(0.2), 1.0, z + dz], 0.19, 0.025, 'z', '#3b434c', 18); // gardishlar
      g.silindr([X(0.2), 1.0, z], 0.135, 0.3, 'z', r, 18, r);
      if (i === 2) g.quti([X(0.2), 1.0 + 0.137, z], [0.05, 0.004, 0.3], '#2a9b4a'); // sariq-yashil chiziq
    });
    devorQuad(D - 1.95, D - 1.35, 1.2, 0.84, '#ffffff', H.plakat);
    // deraza: ramka (qobiq) + manzara (nur)
    const drZ0 = D - 1.2, drZ1 = D - 0.4, drY0 = 1.0, drY1 = Math.min(2.2, HH - 0.45);
    devorQuad(drZ0, drZ1, drY0, drY1 - drY0, '#ffffff', H.deraza, 0.04, gn);
    for (const [z, y, dz, dy] of [[drZ0 - 0.03, (drY0 + drY1) / 2, 0.06, drY1 - drY0 + 0.12], [drZ1 + 0.03, (drY0 + drY1) / 2, 0.06, drY1 - drY0 + 0.12],
      [(drZ0 + drZ1) / 2, drY0 - 0.03, drZ1 - drZ0, 0.06], [(drZ0 + drZ1) / 2, drY1 + 0.03, drZ1 - drZ0, 0.06], [(drZ0 + drZ1) / 2, (drY0 + drY1) / 2, drZ1 - drZ0, 0.03]]) {
      g.quti([X(0.04), y, z], [0.08, dy, dz], P.metall);
    }
    g.quti([X(0.1), drY0 - 0.06, (drZ0 + drZ1) / 2], [0.2, 0.03, drZ1 - drZ0 + 0.15], P.oq); // deraza tokchasi
    g.quti([X(0.012), 1.05, D - 0.18], [0.024, 0.12, 0.08], P.oq); // xona kaliti
    g.quti([X(0.026), 1.05, D - 0.18], [0.006, 0.05, 0.03], '#d0d5da');
  };
  const MODUL = { asboblar, simlar, bosh: () => {} };
  for (const tomon of ['garb', 'sharq']) MODUL[L.devorlar?.[tomon] || 'bosh'](tomon);

  // --- MARKAZ: stol (yo‘llardan chetda) ---
  if (L.devorlar?.markaz !== 'bosh') {
    const [mx, mz] = [sx(L.markazStol?.x ?? 1.9), L.markazStol?.z ?? 3.45];
    g.quti([mx, 0.78, mz], [1.0, 0.04, 0.6], '#c9cfd5', { ustHudud: H.stol, ustRang: '#bfc6cd' });
    for (const [dx, dz] of [[-0.45, -0.25], [0.45, -0.25], [-0.45, 0.25], [0.45, 0.25]]) g.quti([mx + dx, 0.38, mz + dz], [0.04, 0.76, 0.04], P.grafit);
    g.quti([mx - 0.15, 0.84, mz], [0.3, 0.08, 0.2], P.hud, { ustRang: '#1d2b33' }); // o‘quv bloki
    g.quti([mx + 0.25, 0.81, mz + 0.05], [0.18, 0.02, 0.24], '#ffffff');
  }

  // --- JANUB: eshik romi (eshikning o‘zi — View3D eshiklarQur, eshikJoylar orqali) ---
  const eshikJoylar = eshikJoylari(L);
  for (const { x } of eshikJoylar) {
    g.quti([x - e.en / 2 - 0.035, e.bal / 2 + 0.02, D - 0.02], [0.07, e.bal + 0.04, 0.04], P.metall);
    g.quti([x + e.en / 2 + 0.035, e.bal / 2 + 0.02, D - 0.02], [0.07, e.bal + 0.04, 0.04], P.metall);
    g.quti([x, e.bal + 0.055, D - 0.02], [e.en + 0.14, 0.07, 0.04], P.metall);
  }

  // --- NUR: shift chiroqlari (2 qator), shit ustidagi LED tasma ---
  for (const lz of [D * 0.26, D * 0.66]) for (const lx of [-W / 4, W / 4]) gn.quad([lx - 0.6, HH - 0.004, lz - 0.15], [1.2, 0, 0], [0, 0, 0.3], '#f6f9ff');
  gn.quad([shX - shW / 2 - 0.05, shY1 + ram + 0.015, 0.012], [shW + 0.1, 0, 0], [0, 0.025, 0], '#e9f6ff'); // LED (oq)
  if (korpus) gn.quad([shX - shW / 2, shY1 - 0.004, KZ - 0.02], [shW, 0, 0], [0, 0, -0.03], '#eef7ff'); // ichki shit yoritgichi

  // --- materiallar ---
  const qMat = past
    ? new THREE.MeshLambertMaterial({ map: tex, vertexColors: true })
    : new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.82, metalness: 0.05, envMapIntensity: 0.35 });
  const qobiq = new THREE.Mesh(g.geometriya(), qMat);
  qobiq.name = 'uy-xona-qobiq';
  qobiq.receiveShadow = v.sifat.soya;
  qobiq.castShadow = false;
  qobiq.matrixAutoUpdate = false;
  qobiq.userData.uyStatik = true;
  const nMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, toneMapped: false });
  const nur = new THREE.Mesh(gn.geometriya(), nMat);
  nur.name = 'uy-xona-nur';
  nur.matrixAutoUpdate = false;
  nur.userData.uyStatik = true;

  // --- aksent chizig‘i (faol topshiriq): LED tasma ostida amber ---
  const aMat = new THREE.MeshBasicMaterial({ color: P.aksent, toneMapped: false });
  const aksent = new THREE.Mesh(new THREE.PlaneGeometry(shW + 0.1, 0.012), aMat);
  aksent.position.set(shX, shY1 + ram + 0.002, 0.014);
  aksent.name = 'uy-aksent';
  aksent.userData.uyStatik = true;

  // --- HUD topshiriq paneli (shitdan chapda, cyan ramka) ---
  const hudW = Math.max(0.9, Math.min(1.45, shX - shW / 2 - ram - (-W / 2) - 0.3));
  const hudH = hudW * 0.82;
  const hc = document.createElement('canvas');
  hc.width = past ? 512 : 1024; hc.height = Math.round(hc.width * 0.82);
  const htx = new THREE.CanvasTexture(hc);
  htx.colorSpace = THREE.SRGBColorSpace; htx.generateMipmaps = false; htx.minFilter = THREE.LinearFilter;
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(hudW, hudH), new THREE.MeshBasicMaterial({ map: htx, toneMapped: false }));
  hud.position.set(shX - shW / 2 - ram - 0.15 - hudW / 2, shY1 - hudH / 2 - 0.05, 0.02);
  hud.name = 'uy-hud';
  hud.userData.uyStatik = true;

  // --- yorug‘lik: 1 hemisphere + 1 directional ---
  const hemi = new THREE.HemisphereLight(0xeef4ff, 0x9aa3ad, past ? 1.55 : 1.15);
  const nurD = new THREE.DirectionalLight(0xfff6ea, past ? 1.9 : 1.6);
  nurD.position.set(0.6, HH - 0.1, D * 0.78);
  nurD.target.position.set(shX * 0.3, 1.1, 0);
  const soya = v.sifat.nom === 'yuqori' && v.sifat.soya;
  nurD.castShadow = soya;
  if (soya) {
    nurD.shadow.mapSize.set(1024, 1024);
    const sc = nurD.shadow.camera;
    sc.left = -W / 2; sc.right = W / 2; sc.top = HH; sc.bottom = -1; sc.near = 0.5; sc.far = D + 3;
    nurD.shadow.bias = -0.0004; nurD.shadow.normalBias = 0.02; nurD.shadow.radius = 6;
  }
  return {
    qobiq, nur, aksent, hud: { mesh: hud, c: hc, tx: htx, w: hudW, h: hudH }, eshikJoylar, dinY,
    yorugliklar: { hemi, nur: nurD },
    uchburchak: g.uchburchak + gn.uchburchak,
    atlas: { c: atlas, tex, hajm: ah },
  };
}

/** HUD paneli matni: sarlavha, «qadam 1/N» va qadamlar ro‘yxati (cyan ramka). */
export function hudChiz(hud, L, { sarlavha = '', qadam = 0, jami = 0, qadamlar = [], holat = '' } = {}) {
  const c = hud.c, x = c.getContext('2d'), k = c.width / 1024, w = 1024, h = Math.round(1024 * 0.82);
  const P = L.palitra;
  x.setTransform(k, 0, 0, k, 0, 0);
  x.fillStyle = '#F4F7FA'; x.fillRect(0, 0, w, h); // och mavzu
  x.strokeStyle = P.hud; x.lineWidth = 10; x.strokeRect(8, 8, w - 16, h - 16);
  x.fillStyle = P.hud; x.fillRect(8, 8, w - 16, 92);
  x.fillStyle = P.grafit; x.font = 'bold 50px system-ui, sans-serif'; x.textAlign = 'left';
  x.fillText('TOPSHIRIQ', 40, 72);
  x.textAlign = 'right';
  if (jami) x.fillText(`${Math.min(qadam + 1, jami)}/${jami}`, w - 40, 72);
  x.textAlign = 'left';
  x.fillStyle = '#14181D'; x.font = 'bold 46px system-ui, sans-serif';
  const qatorla = (s, n, max) => { const r = []; let q = ''; for (const so of String(s).split(/\s+/)) { if ((q + ' ' + so).trim().length > n) { r.push(q.trim()); q = so; } else q += ` ${so}`; } if (q.trim()) r.push(q.trim()); return r.slice(0, max); };
  let y = 160;
  for (const q of qatorla(sarlavha, 34, 3)) { x.fillText(q, 40, y); y += 56; }
  y += 14;
  x.font = '38px system-ui, sans-serif';
  qadamlar.slice(0, 6).forEach((q, i) => {
    const tugadi = i < qadam, faol = i === qadam;
    x.fillStyle = tugadi ? '#12804F' : faol ? '#A86400' : '#7A8794';
    x.fillText(tugadi ? '✓' : faol ? '▶' : '•', 40, y);
    x.fillStyle = tugadi ? '#5B6875' : faol ? '#14181D' : '#7A8794';
    x.fillText(qatorla(q, 40, 1)[0] || '', 92, y);
    y += 52;
  });
  if (holat) {
    x.fillStyle = holat === 'togri' ? P.togri : holat === 'xato' ? P.xato : P.aksent;
    x.fillRect(8, h - 30, w - 16, 22);
  }
  hud.tx.needsUpdate = true;
}
