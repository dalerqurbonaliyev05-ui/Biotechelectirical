// VR panellari (DOM yo‘q): JSON spetsifikatsiya → Canvas 2D → CanvasTexture → egri (silindr bo‘lagi) PlaneGeometry.
// Nur panelga tegsa UV orqali vidjet topiladi (userData.vidjet) → MAVJUD Dwell (kalit `uy:panel:<panel>:<vidjet>`).
// Tekstura faqat o‘zgarganda qayta chiziladi (dirty), ≤ 2048 px. Hover/dwell — vidjet konturi (3D lenta, drawRange) va
// lab-v1 nishon halqasi; nazar ketsa kontur GSAP bilan 0.2 s da bo‘shaydi (V2 dwell yoyi bilan bir xil mexanizm).
import * as THREE from 'three';
import { kanvasOlcham, vidjetTop, vidjetOl, matnBalandligi, egriNuqta, konturYoli, yoyJoyi, bosiladimi } from './vidjetlar.js';
import { gsapTayyor, tweenlarniOchir } from '../animatsiya.js';

// Och mavzu: oq/och-kulrang panel, to‘q matn. Yorqin aksentlar fon/ramka/tugma uchun; matnda — to‘qroq juftligi (o‘qilsin).
export const RANG = {
  fon: '#F4F7FA', karta: '#FFFFFF', karta2: '#E8EEF4', chiziq: '#C5D0DB', matn: '#14181D', xira: '#5B6875',
  aksent: '#FFB020', siyon: '#35C6F4', yashil: '#3DDC97', qizil: '#FF5A5F', ochiq: '#C9D0D7',
  izsiz: '#D6DEE6', ochVidjet: '#B8C3CE', belgiFon: '#E8EEF4', xavfFon: '#FFE3E4', xavfMatn: '#B3261E', susmatn: '#7A8794',
};
const MATN_TOQ = {
  '#FFB020': '#A86400', '#35C6F4': '#0B78A6', '#3DDC97': '#12804F', '#FF5A5F': '#C62C32', '#B98CFF': '#6D43C4',
  '#FF7A45': '#C04A14', '#9AA6B2': '#5B6875', '#C9D0D7': '#3E4A56', '#F3F5F7': '#14181D', '#FFFFFF': '#14181D',
};
/** Och fondagi matn/belgi uchun rang: yorqin aksent → to‘q juftligi (boshqalari o‘zgarmaydi). */
export const matnRang = (c) => MATN_TOQ[String(c || '').toUpperCase()] || c;
const SHRIFT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function yumaloq(x, a, b, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  x.beginPath();
  x.moveTo(a + rr, b); x.lineTo(a + w - rr, b); x.quadraticCurveTo(a + w, b, a + w, b + rr);
  x.lineTo(a + w, b + h - rr); x.quadraticCurveTo(a + w, b + h, a + w - rr, b + h);
  x.lineTo(a + rr, b + h); x.quadraticCurveTo(a, b + h, a, b + h - rr);
  x.lineTo(a, b + rr); x.quadraticCurveTo(a, b, a + rr, b);
  x.closePath();
}

/** Matnni kenglikka sig‘diradi (… bilan), qatorlarga bo‘ladi. */
function qatorla(x, matn, enMax, maxQ) {
  const sozlar = String(matn ?? '').split(/\s+/).filter(Boolean);
  const q = [];
  let joriy = '';
  for (const s of sozlar) {
    const sinov = joriy ? `${joriy} ${s}` : s;
    if (x.measureText(sinov).width <= enMax || !joriy) joriy = sinov;
    else { q.push(joriy); joriy = s; }
  }
  if (joriy) q.push(joriy);
  if (q.length > maxQ) { q.length = maxQ; q[maxQ - 1] += '…'; }
  return q.map((s) => { let t = s; while (t.length > 1 && x.measureText(t).width > enMax) t = `${t.slice(0, -2)}…`; return t; });
}

/** Oddiy vektor belgilar (emoji shriftiga bog‘liq emas). */
export function belgiChiz(x, nom, cx, cy, r, rang) {
  x.save();
  x.strokeStyle = rang; x.fillStyle = rang; x.lineWidth = Math.max(2, r * 0.14); x.lineCap = 'round'; x.lineJoin = 'round';
  const aylana = (a, b, rr, f) => { x.beginPath(); x.arc(a, b, rr, 0, Math.PI * 2); if (f) x.fill(); else x.stroke(); };
  switch (nom) {
    case 'lampa': aylana(cx, cy - r * 0.2, r * 0.5); x.beginPath(); x.moveTo(cx - r * 0.25, cy + r * 0.45); x.lineTo(cx + r * 0.25, cy + r * 0.45); x.moveTo(cx - r * 0.2, cy + r * 0.7); x.lineTo(cx + r * 0.2, cy + r * 0.7); x.stroke(); break;
    case 'motor': aylana(cx, cy, r * 0.6); x.font = `bold ${r * 0.8}px ${SHRIFT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('M', cx, cy + r * 0.05); break;
    case 'shit': x.strokeRect(cx - r * 0.6, cy - r * 0.75, r * 1.2, r * 1.5); for (const dy of [-0.3, 0.2]) { x.beginPath(); x.moveTo(cx - r * 0.45, cy + dy * r); x.lineTo(cx + r * 0.45, cy + dy * r); x.stroke(); } break;
    case 'olchash': x.beginPath(); x.arc(cx, cy + r * 0.3, r * 0.75, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); x.beginPath(); x.moveTo(cx, cy + r * 0.3); x.lineTo(cx + r * 0.4, cy - r * 0.25); x.stroke(); break;
    case 'rele': x.strokeRect(cx - r * 0.55, cy - r * 0.55, r * 1.1, r * 1.1); x.beginPath(); x.moveTo(cx - r * 0.3, cy + r * 0.2); x.lineTo(cx + r * 0.3, cy - r * 0.2); x.stroke(); break;
    case 'quyosh': aylana(cx, cy, r * 0.35, true); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5); x.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); x.stroke(); } break;
    case 'transformator': aylana(cx - r * 0.25, cy, r * 0.45); aylana(cx + r * 0.25, cy, r * 0.45); break;
    case 'energiya': case 'chaqmoq': x.beginPath(); x.moveTo(cx + r * 0.15, cy - r * 0.8); x.lineTo(cx - r * 0.35, cy + r * 0.1); x.lineTo(cx, cy + r * 0.1); x.lineTo(cx - r * 0.15, cy + r * 0.8); x.lineTo(cx + r * 0.35, cy - r * 0.1); x.lineTo(cx, cy - r * 0.1); x.closePath(); x.fill(); break;
    case 'uy': x.beginPath(); x.moveTo(cx - r * 0.7, cy); x.lineTo(cx, cy - r * 0.7); x.lineTo(cx + r * 0.7, cy); x.stroke(); x.strokeRect(cx - r * 0.45, cy, r * 0.9, r * 0.65); break;
    case 'kitob': x.strokeRect(cx - r * 0.6, cy - r * 0.6, r * 0.55, r * 1.2); x.strokeRect(cx + r * 0.05, cy - r * 0.6, r * 0.55, r * 1.2); break;
    case 'natija': for (const [i, hh] of [[0, 0.5], [1, 0.9], [2, 0.7]]) x.fillRect(cx - r * 0.6 + i * r * 0.45, cy + r * 0.6 - hh * r * 1.2, r * 0.3, hh * r * 1.2); break;
    case 'sozlama': aylana(cx, cy, r * 0.3); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45); x.lineTo(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75); x.stroke(); } break;
    case 'chiqish': x.strokeRect(cx - r * 0.6, cy - r * 0.6, r * 0.7, r * 1.2); x.beginPath(); x.moveTo(cx - r * 0.1, cy); x.lineTo(cx + r * 0.7, cy); x.moveTo(cx + r * 0.45, cy - r * 0.25); x.lineTo(cx + r * 0.7, cy); x.lineTo(cx + r * 0.45, cy + r * 0.25); x.stroke(); break;
    case 'qulf': x.strokeRect(cx - r * 0.45, cy - r * 0.05, r * 0.9, r * 0.7); x.beginPath(); x.arc(cx, cy - r * 0.05, r * 0.3, Math.PI, 0); x.stroke(); break;
    case 'belgi': x.beginPath(); x.moveTo(cx - r * 0.55, cy); x.lineTo(cx - r * 0.15, cy + r * 0.4); x.lineTo(cx + r * 0.6, cy - r * 0.45); x.stroke(); break;
    case 'soat': aylana(cx, cy, r * 0.65); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx, cy - r * 0.4); x.moveTo(cx, cy); x.lineTo(cx + r * 0.3, cy); x.stroke(); break;
    default: aylana(cx, cy, r * 0.5);
  }
  x.restore();
}

/** Bitta vidjetni chizish (k — px/m). */
function vidjetChiz(x, w, k, scale) {
  const X = w.x * k, Y = w.y * k, W = w.w * k, Hh = w.h * k;
  const fs = matnBalandligi(w, scale) * k;
  const ochiq = w.ochiq !== false;
  const aks = w.aksent || RANG.aksent;
  x.save();
  x.globalAlpha = ochiq ? 1 : 0.45;
  x.textBaseline = 'middle';
  const font = (o, q = false) => { x.font = `${q ? 'bold ' : ''}${Math.round(o)}px ${SHRIFT}`; };
  switch (w.tur) {
    case 'Text': {
      font(fs, w.qalin);
      x.fillStyle = matnRang(w.rang) || RANG.matn;
      x.textAlign = w.tekislash || 'left';
      const qq = qatorla(x, w.matn, W, w.qatorlar || Math.max(1, Math.floor(Hh / (fs * 1.25))));
      const ax = w.tekislash === 'center' ? X + W / 2 : w.tekislash === 'right' ? X + W : X;
      qq.forEach((q, i) => x.fillText(q, ax, Y + fs * 0.65 + i * fs * 1.25));
      break;
    }
    case 'Button': case 'Tab': case 'Toggle': {
      const asosiy = w.uslub === 'asosiy' || (w.tur === 'Tab' && w.faol);
      const xavf = w.uslub === 'xavf';
      yumaloq(x, X, Y, W, Hh, Math.min(Hh * 0.3, 0.05 * k));
      x.fillStyle = xavf ? RANG.xavfFon : asosiy ? aks : RANG.karta2; x.fill();
      x.lineWidth = Math.max(2, 0.008 * k); x.strokeStyle = xavf ? RANG.qizil : asosiy ? aks : RANG.chiziq; x.stroke();
      let tx = X + W / 2;
      if (w.belgi) { belgiChiz(x, w.belgi, X + Hh * 0.55, Y + Hh / 2, Hh * 0.32, asosiy ? '#14181D' : matnRang(aks)); tx = X + Hh * 0.95 + (W - Hh * 0.95) / 2; }
      if (w.tur === 'Toggle') {
        const tw = Hh * 0.9, th = Hh * 0.45, ta = X + W - tw - Hh * 0.25, tb = Y + (Hh - th) / 2;
        yumaloq(x, ta, tb, tw, th, th / 2); x.fillStyle = w.yoq ? RANG.yashil : RANG.ochVidjet; x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(w.yoq ? ta + tw - th / 2 : ta + th / 2, tb + th / 2, th * 0.4, 0, 7); x.fill();
        tx = X + (W - tw - Hh * 0.3) / 2;
      }
      font(fs, true);
      x.fillStyle = asosiy ? '#14181D' : xavf ? RANG.xavfMatn : RANG.matn;
      x.textAlign = 'center';
      const en = w.tur === 'Toggle' ? W - Hh * 1.4 : w.belgi ? W - Hh * 1.1 : W - fs;
      x.fillText(qatorla(x, w.matn, en, 1)[0] || '', tx, Y + Hh / 2 + fs * 0.04);
      if (w.tur === 'Tab' && w.faol) { x.fillStyle = '#14181D'; x.fillRect(X + W * 0.06, Y + Hh - 0.012 * k, W * 0.88, 0.006 * k); }
      break;
    }
    case 'Card': {
      yumaloq(x, X, Y, W, Hh, 0.04 * k);
      x.fillStyle = RANG.karta; x.fill();
      x.lineWidth = Math.max(2, 0.006 * k); x.strokeStyle = w.holat === 'tugadi' ? RANG.yashil : w.holat === 'soon' ? RANG.chiziq : aks; x.stroke();
      const b = Math.min(Hh * 0.42, W * 0.3);
      x.fillStyle = RANG.belgiFon; yumaloq(x, X + 0.03 * k, Y + 0.03 * k, b, b, 0.02 * k); x.fill();
      belgiChiz(x, w.belgi || 'chaqmoq', X + 0.03 * k + b / 2, Y + 0.03 * k + b / 2, b * 0.38, w.holat === 'soon' ? RANG.xira : matnRang(aks));
      font(fs, true); x.fillStyle = RANG.matn; x.textAlign = 'left';
      const tx = X + 0.06 * k + b, en = W - (tx - X) - 0.03 * k;
      const s = qatorla(x, w.sarlavha, en, 2);
      s.forEach((q, i) => x.fillText(q, tx, Y + 0.03 * k + fs * 0.6 + i * fs * 1.2));
      font(fs * 0.86); x.fillStyle = RANG.xira;
      const iz = qatorla(x, w.izoh || '', W - 0.06 * k, Math.max(1, Math.floor((Hh - b - 0.12 * k) / (fs * 1.1))));
      iz.forEach((q, i) => x.fillText(q, X + 0.03 * k, Y + b + 0.06 * k + fs * 0.5 + i * fs * 1.08));
      // pastki qator: daqiqa va holat
      font(fs * 0.86, true);
      const yy = Y + Hh - fs * 0.75;
      if (w.daqiqa) { x.fillStyle = RANG.xira; x.fillText(`${w.daqiqa} daq`, X + 0.03 * k, yy); }
      x.textAlign = 'right';
      x.fillStyle = w.holat === 'tugadi' ? matnRang(RANG.yashil) : w.holat === 'soon' ? RANG.xira : w.holat === 'yopiq' ? RANG.xira : matnRang(aks);
      x.fillText(w.holatMatn || '', X + W - 0.03 * k, yy);
      break;
    }
    case 'ProgressRing': {
      const r = Math.min(W, Hh) * 0.4, cx = X + W / 2, cy = Y + Hh / 2;
      x.lineWidth = r * 0.22; x.lineCap = 'round';
      x.strokeStyle = RANG.izsiz; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = aks; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, w.qiymat || 0))); x.stroke();
      font(r * 0.55, true); x.fillStyle = RANG.matn; x.textAlign = 'center';
      x.fillText(w.matn ?? `${Math.round((w.qiymat || 0) * 100)}%`, cx, cy);
      break;
    }
    case 'Checklist': {
      const qh = Hh / Math.max(1, (w.bandlar || []).length);
      font(fs); x.textAlign = 'left';
      (w.bandlar || []).forEach((b, i) => {
        const cy = Y + qh * i + qh / 2, r = Math.min(qh * 0.3, fs * 0.55);
        x.lineWidth = Math.max(2, r * 0.25);
        x.strokeStyle = b.tayyor ? RANG.yashil : b.faol ? aks : RANG.xira;
        x.beginPath(); x.arc(X + r + 2, cy, r, 0, Math.PI * 2); x.stroke();
        if (b.tayyor) belgiChiz(x, 'belgi', X + r + 2, cy, r * 0.9, matnRang(RANG.yashil));
        x.fillStyle = b.tayyor ? RANG.xira : b.faol ? RANG.matn : RANG.susmatn;
        x.fillText(qatorla(x, b.matn, W - r * 3, 1)[0] || '', X + r * 2.6, cy);
      });
      break;
    }
    case 'Stat': {
      yumaloq(x, X, Y, W, Hh, 0.03 * k); x.fillStyle = RANG.karta; x.fill();
      font(Math.min(Hh * 0.38, fs * 1.5), true); x.fillStyle = matnRang(w.rang || aks); x.textAlign = 'left';
      x.fillText(qatorla(x, String(w.qiymat ?? '—'), W - 0.06 * k, 1)[0], X + 0.03 * k, Y + Hh * 0.34);
      font(Math.min(fs * 0.9, Hh * 0.24)); x.fillStyle = RANG.xira;
      x.fillText(qatorla(x, w.nom || '', W - 0.06 * k, 1)[0] || '', X + 0.03 * k, Y + Hh * 0.78);
      break;
    }
    case 'Chart': {
      yumaloq(x, X, Y, W, Hh, 0.03 * k); x.fillStyle = RANG.karta; x.fill();
      const p = 0.035 * k;
      if (w.kind === 'donut') {
        const jami = (w.bolaklar || []).reduce((a, b) => a + b.qiymat, 0);
        const r = Math.min(W * 0.4, Hh - 2 * p) / 2, cx = X + p + r, cy = Y + Hh / 2;
        let a0 = -Math.PI / 2;
        x.lineWidth = r * 0.38;
        if (!jami) { x.strokeStyle = RANG.izsiz; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke(); }
        for (const b of w.bolaklar || []) {
          if (!jami) break;
          const a1 = a0 + (b.qiymat / jami) * Math.PI * 2;
          x.strokeStyle = b.rang; x.beginPath(); x.arc(cx, cy, r, a0, a1); x.stroke(); a0 = a1;
        }
        font(fs * 0.85); x.textAlign = 'left';
        (w.bolaklar || []).slice(0, 4).forEach((b, i) => {
          const yy = Y + p + fs * 0.7 + i * fs * 1.3;
          x.fillStyle = b.rang; x.fillRect(cx + r + p * 1.5, yy - fs * 0.3, fs * 0.6, fs * 0.6);
          x.fillStyle = RANG.matn; x.fillText(qatorla(x, `${b.nom} ${b.qiymat}`, X + W - (cx + r + p * 1.5 + fs), 1)[0], cx + r + p * 1.5 + fs, yy);
        });
        if (!jami) { x.fillStyle = RANG.xira; x.fillText(w.boshMatn || '—', cx + r + p * 1.5, Y + Hh / 2); }
      } else {
        const n = (w.nuqtalar || []).length, mx = Math.max(1, ...(w.nuqtalar || [0]));
        const a = X + p, b = Y + p + fs * 0.4, ww = W - 2 * p, hh = Hh - 2 * p - fs * 1.4;
        x.strokeStyle = RANG.chiziq; x.lineWidth = 1; x.beginPath(); x.moveTo(a, b + hh); x.lineTo(a + ww, b + hh); x.stroke();
        if (n > 1) {
          x.strokeStyle = aks; x.lineWidth = Math.max(2, 0.006 * k); x.beginPath();
          w.nuqtalar.forEach((v, i) => { const px = a + (ww * i) / (n - 1), py = b + hh - (hh * v) / mx; if (i) x.lineTo(px, py); else x.moveTo(px, py); });
          x.stroke();
          x.fillStyle = aks;
          w.nuqtalar.forEach((v, i) => { x.beginPath(); x.arc(a + (ww * i) / (n - 1), b + hh - (hh * v) / mx, Math.max(3, 0.008 * k), 0, 7); x.fill(); });
        }
        font(fs * 0.8); x.fillStyle = RANG.xira; x.textAlign = 'center';
        (w.yorliqlar || []).forEach((l, i) => x.fillText(l, a + (ww * i) / Math.max(1, n - 1), Y + Hh - p - fs * 0.3));
      }
      break;
    }
    default: break;
  }
  x.restore();
}

/** Panelni kanvasga chizish (sof chizish — sinovda ham ishlaydi). */
export function panelChiz(c, spec) {
  const x = c.getContext('2d');
  const k = c.width / spec.w;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, c.width, c.height);
  if (spec.fon !== null) {
    yumaloq(x, 0, 0, c.width, c.height, 0.06 * k);
    x.fillStyle = spec.fon || RANG.fon; x.fill();
    if (spec.chegara) { x.lineWidth = Math.max(3, 0.008 * k); x.strokeStyle = spec.chegara; x.stroke(); }
  }
  for (const w of spec.vidjetlar || []) vidjetChiz(x, w, k, spec.scale ?? 1);
}

/** Egri panel geometriyasi (silindr bo‘lagi): UV saqlanadi — nur UV orqali vidjetni topadi. */
export function panelGeometriya(spec) {
  const seg = spec.R ? Math.max(2, Math.ceil(spec.w / 0.12)) : 1;
  const g = new THREE.PlaneGeometry(spec.w, spec.h, seg, 1);
  if (spec.R) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const [x, y, z] = egriNuqta(p.getX(i), p.getY(i), spec.R); p.setXYZ(i, x, y, z); }
    p.needsUpdate = true;
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  return g;
}

/** Vidjet konturi: lenta (yo‘l bo‘ylab), indekslar ketma-ket — drawRange bilan to‘ladi. */
export function konturGeometriya(spec, w, qalin = 0.014) {
  const yol = konturYoli(spec, w);
  const p = [], ix = [];
  for (let i = 0; i < yol.length; i++) {
    const [x, y] = yol[i];
    // lenta: tashqi va ichki chekka (vidjet tashqarisiga qalin)
    const cx = w.x - spec.w / 2 + w.w / 2, cy = spec.h / 2 - w.y - w.h / 2;
    const dx = x - cx, dy = y - cy;
    const sx = Math.sign(dx) * (Math.abs(Math.abs(dx) - w.w / 2) < 1e-6 ? 1 : 0), sy = Math.sign(dy) * (Math.abs(Math.abs(dy) - w.h / 2) < 1e-6 ? 1 : 0);
    const a = egriNuqta(x, y, spec.R, 0.006), b = egriNuqta(x + sx * qalin, y + sy * qalin, spec.R, 0.006);
    p.push(...a, ...b);
    if (i) { const o = (i - 1) * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeBoundingSphere();
  return g;
}

/** Bitta VR panel. */
export class Panel {
  constructor(spec) {
    this.spec = spec;
    const o = kanvasOlcham(spec);
    this.c = document.createElement('canvas');
    this.c.width = o.w; this.c.height = o.h;
    this.tx = new THREE.CanvasTexture(this.c);
    this.tx.colorSpace = THREE.SRGBColorSpace;
    this.tx.generateMipmaps = false;
    this.tx.minFilter = THREE.LinearFilter;
    this.tx.anisotropy = 4;
    this.mesh = new THREE.Mesh(panelGeometriya(spec), new THREE.MeshBasicMaterial({ map: this.tx, transparent: true, toneMapped: false, side: THREE.FrontSide }));
    this.mesh.name = `uy-panel-${spec.id}`;
    this.mesh.renderOrder = 4;
    // userData: View3D.tanlaNdc → { ...userData, uv } — vidjet UV dan, dwell vaqti vidjetdan (masalan «Chiqish» tasdig‘i 2 s)
    this.mesh.userData = {
      tur: 'uy', id: `panel:${spec.id}`, panel: true,
      vidjet: (uv) => (this.yashirin ? null : vidjetTop(this.spec, uv.x, uv.y)),
      dwellS: (uv) => vidjetOl(this.spec, vidjetTop(this.spec, uv.x, uv.y))?.dwellS ?? null,
    };
    this.kontur = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: RANG.aksent, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, transparent: true }));
    this.kontur.renderOrder = 5;
    this.kontur.visible = false;
    this.mesh.add(this.kontur);
    this.p = { v: 0 };
    this.konturId = null;
    this.dirty = true;
    this.chizildi = 0; // necha marta qayta chizildi (sinov: dirty flag)
    this.chiz();
  }

  /** Spetsifikatsiyani almashtirish (qisman: o‘zgargan maydonlar) — keyingi kadrda bir marta qayta chiziladi. */
  yangila(qism) {
    const yangi = typeof qism === 'function' ? qism(this.spec) : { ...this.spec, ...qism };
    if (yangi.w !== this.spec.w || yangi.h !== this.spec.h || yangi.R !== this.spec.R) {
      this.mesh.geometry.dispose(); this.mesh.geometry = panelGeometriya(yangi);
      const o = kanvasOlcham(yangi); this.c.width = o.w; this.c.height = o.h;
      this.tx.dispose(); this.tx = new THREE.CanvasTexture(this.c); this.tx.colorSpace = THREE.SRGBColorSpace; this.tx.generateMipmaps = false; this.tx.minFilter = THREE.LinearFilter;
      this.mesh.material.map = this.tx; this.mesh.material.needsUpdate = true;
    }
    this.spec = yangi;
    this.dirty = true;
    if (this.konturId && !vidjetOl(yangi, this.konturId)) this.hover(null, 0);
  }

  /** Faqat dirty bo‘lsa chizadi. */
  chiz() {
    if (!this.dirty) return false;
    panelChiz(this.c, this.spec);
    this.tx.needsUpdate = true;
    this.dirty = false;
    this.chizildi++;
    return true;
  }

  /** Ko‘ruvchi atrofidagi yoyga joylash (yaw — rad). */
  joyla(markaz, yaw, y) {
    const j = yoyJoyi(markaz, yaw, this.spec.R || 2, y);
    this.mesh.position.set(j.x, j.y, j.z);
    this.mesh.rotation.set(0, j.ry, 0);
    this.mesh.updateMatrixWorld(true);
  }

  korinsin(on) {
    this.yashirin = !on;
    this.mesh.visible = on;
    this.mesh.layers.set(on ? 0 : 2); // yashirin panelga nur tegmaydi
    if (!on) this.hover(null, 0);
  }

  /** Hover/dwell konturi: id — vidjet (null — yo‘q), p — 0…1 (Dwell progressi). Xotira ajratilmaydi (faqat vidjet almashganda). */
  hover(id, p) {
    if (id !== this.konturId) {
      this.konturId = id;
      const w = id ? vidjetOl(this.spec, id) : null;
      this.kontur.geometry.dispose();
      this.kontur.geometry = w && bosiladimi(w) ? konturGeometriya(this.spec, w) : new THREE.BufferGeometry();
      this.konturN = this.kontur.geometry.index?.count || 0;
    }
    const g = gsapTayyor();
    if (id) { tweenlarniOchir(this.p); this.p.v = p; } else if (this.p.v > 0 && g && !this._bosh) {
      this._bosh = true;
      g.to(this.p, { v: 0, duration: 0.2, ease: 'power1.out', onComplete: () => { this._bosh = false; } });
    } else if (!g) this.p.v = 0;
    if (id) this._bosh = false;
    const n = Math.round((this.p.v * this.konturN) / 6) * 6;
    this.kontur.visible = n > 0 || (!!id && this.konturN > 0);
    this.kontur.geometry.setDrawRange(0, Math.max(n, id ? 6 : 0));
  }

  yoqot() {
    tweenlarniOchir(this.p);
    this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tx.dispose();
    this.kontur.geometry.dispose(); this.kontur.material.dispose();
    this.c.width = this.c.height = 0;
  }
}

/**
 * Panellar to‘plami: bir nechta panel, har kadr — VR maqsadidan hover/dwell (bitta Dwell), dirty chizish.
 * vrOl() — VRRejim; bosildi(panelId, vidjetId) — dwell bajarilganda yoki sichqoncha bosilganda.
 */
export class Panellar {
  constructor(scene, bosiladigan, { vrOl, bosildi, hoverOvoz } = {}) {
    this.scene = scene; this.bosiladigan = bosiladigan; this.vrOl = vrOl; this.bosildiF = bosildi; this.hoverOvoz = hoverOvoz;
    this.m = new Map();
    this._oxHover = null;
  }

  qosh(spec) {
    const p = new Panel(spec);
    this.m.set(spec.id, p);
    this.scene.add(p.mesh);
    this.bosiladigan.push(p.mesh);
    return p;
  }

  ol(id) { return this.m.get(id); }

  /** userData.tur === 'uy' nishon — panel bo‘lsa vidjetni aniqlab chaqiradi. Qaytaradi: true — panelniki. */
  uyBosildi(u) {
    if (!u?.panel) return false;
    const pid = u.id.slice('panel:'.length);
    const w = u.uv ? u.vidjet(u.uv) : null;
    if (w) this.bosildiF?.(pid, w);
    return true;
  }

  kadr() {
    const vr = this.vrOl?.();
    const k = vr?.faol ? vr.maqsad?.kalit : null;
    let hp = null, hv = null, prog = 0;
    if (k && k.startsWith('uy:panel:')) {
      const qism = k.slice('uy:panel:'.length);
      const i = qism.indexOf(':');
      hp = qism.slice(0, i); hv = qism.slice(i + 1);
      prog = Math.min(1, vr.dwell.t / Math.max(0.05, vr.dwell.vaqt));
    }
    if (k !== this._oxHover) { this._oxHover = k; if (hv) this.hoverOvoz?.(); }
    for (const [id, p] of this.m) { p.hover(id === hp ? hv : null, id === hp ? prog : 0); p.chiz(); }
  }

  yoqot() { for (const p of this.m.values()) p.yoqot(); this.m.clear(); }
}
