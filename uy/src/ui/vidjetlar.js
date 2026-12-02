// VR panel vidjetlari — sof qism (DOM/three yo‘q, Node'da sinaladi): spetsifikatsiya, o‘lcham qoidalari, UV → vidjet, egri panel
// geometriyasi (silindr bo‘lagi) va vidjet konturi yo‘li.
//
// Spetsifikatsiya (metrlarda, panelning yuqori-chap burchagidan):
//   { id, w, h, R (egrilik radiusi, 0 — tekis), ppm (piksel/m), scale (ui.scale 0.8–1.4), fon, chegara,
//     vidjetlar: [{ id, tur, x, y, w, h, ...xossalar }] }
// Turlar: Text, Card, Button, Tab, ProgressRing, Checklist, Stat, Chart (kind: line | donut), Toggle.
// Bosiladigan (dwell nishoni): Button, Tab, Toggle — standart; Card — `bosiladi: true` bo‘lsa. `ochiq: false` — o‘chirilgan.

export const TURLAR = ['Text', 'Card', 'Button', 'Tab', 'ProgressRing', 'Checklist', 'Stat', 'Chart', 'Toggle'];
export const MAX_TEKSTURA = 2048;
/** O‘lcham qoidasi — 2 m masofada: matn ≥ 0.06 m (~1.7°), tugma ≥ 0.18 m, bosiladiganlar orasi ≥ 0.05 m. Masofaga proporsional. */
export const QOIDA = { matn: 0.06, tugma: 0.18, oraliq: 0.05, masofa: 2.0 };
export const UI_SCALE = { min: 0.8, max: 1.4, standart: 1 };

export const uiScaleQirq = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.min(UI_SCALE.max, Math.max(UI_SCALE.min, Math.round(n * 10) / 10)) : UI_SCALE.standart; };

const BOSILADI = new Set(['Button', 'Tab', 'Toggle']);
/** Vidjet dwell nishonimi (bosiladimi)? */
export const bosiladimi = (v) => v.ochiq !== false && (v.bosiladi ?? BOSILADI.has(v.tur)) === true;

/** Teksturaning piksel/metr qiymati: so‘ralgan ppm, lekin eng katta tomon ≤ 2048 px. */
export function ppmHisob(spec) {
  const so = spec.ppm || 512;
  return Math.max(64, Math.min(so, MAX_TEKSTURA / Math.max(spec.w, spec.h)));
}

/** Kanvas o‘lchami (px), har biri ≤ 2048. */
export function kanvasOlcham(spec) {
  const p = ppmHisob(spec);
  return { w: Math.min(MAX_TEKSTURA, Math.round(spec.w * p)), h: Math.min(MAX_TEKSTURA, Math.round(spec.h * p)), ppm: p };
}

/** UV (0…1; v pastdan yuqoriga) → panel metr koordinatasi (yuqori-chapdan). */
export const uvMetr = (spec, u, v) => ({ x: u * spec.w, y: (1 - v) * spec.h });

/** UV → bosiladigan vidjet id si (yo‘q bo‘lsa null). Ustma-ust bo‘lsa — ro‘yxatda keyingisi (ustidagi). */
export function vidjetTop(spec, u, v) {
  if (u == null || v == null) return null;
  const { x, y } = uvMetr(spec, u, v);
  let top = null;
  for (const w of spec.vidjetlar || []) if (bosiladimi(w) && x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) top = w.id;
  return top;
}

export const vidjetOl = (spec, id) => (spec.vidjetlar || []).find((w) => w.id === id) || null;

/** Matn balandligi (m) — vidjet turi va ui.scale bo‘yicha. */
export function matnBalandligi(w, scale = 1) {
  const asos = w.olcham ?? ({ Button: 0.075, Tab: 0.07, Toggle: 0.065, Card: 0.07, Stat: 0.07, Checklist: 0.062, Text: 0.065, ProgressRing: 0.07, Chart: 0.06 }[w.tur] || 0.065);
  return asos * scale;
}

/**
 * O‘lcham qoidalarini tekshirish (d — panelgacha masofa, m). Qaytaradi: xatolar[] (bo‘sh — to‘g‘ri).
 * matn ≥ 0.06·d/2, bosiladigan balandligi ≥ 0.18·d/2, bosiladiganlar orasi ≥ 0.05 m, panel chegarasidan chiqmaydi, tur ma’lum.
 */
export function panelTekshir(spec, d = QOIDA.masofa) {
  const x = [];
  const k = d / QOIDA.masofa;
  const scale = spec.scale ?? 1;
  const ids = new Set();
  const bos = [];
  for (const w of spec.vidjetlar || []) {
    if (!TURLAR.includes(w.tur)) x.push(`${w.id}: noma’lum tur «${w.tur}»`);
    if (ids.has(w.id)) x.push(`${w.id}: takroriy id`);
    ids.add(w.id);
    if (w.x < -1e-9 || w.y < -1e-9 || w.x + w.w > spec.w + 1e-9 || w.y + w.h > spec.h + 1e-9) x.push(`${w.id}: panel chegarasidan chiqadi`);
    if (w.tur !== 'Chart' && w.tur !== 'ProgressRing' && matnBalandligi(w, scale) < QOIDA.matn * k - 1e-9) x.push(`${w.id}: matn ${matnBalandligi(w, scale).toFixed(3)} m < ${(QOIDA.matn * k).toFixed(3)} m`);
    if (bosiladimi(w)) {
      if (w.h < QOIDA.tugma * k - 1e-9) x.push(`${w.id}: bosiladigan balandligi ${w.h} m < ${(QOIDA.tugma * k).toFixed(3)} m`);
      bos.push(w);
    }
  }
  for (let i = 0; i < bos.length; i++) {
    for (let j = i + 1; j < bos.length; j++) {
      const a = bos[i], b = bos[j];
      const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
      const gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
      if (Math.max(gx, gy) < QOIDA.oraliq - 1e-9) x.push(`${a.id} ↔ ${b.id}: oraliq ${Math.max(gx, gy).toFixed(3)} m < ${QOIDA.oraliq} m`);
    }
  }
  return x;
}

/**
 * Egri panel: panel tekisligidagi nuqta (x — markazdan, m; y; 0) → silindr bo‘lagidagi nuqta. Panel +z ga qaraydi, ko‘ruvchi
 * panel markazidan R masofada (+z tomonda) — chetlari ko‘ruvchiga yaqinlashadi. R = 0 — tekis.
 */
export function egriNuqta(x, y, R, chiqish = 0) {
  if (!R) return [x, y, chiqish];
  const a = x / R, r = R - chiqish;
  return [r * Math.sin(a), y, R - r * Math.cos(a)];
}

/** Vidjet konturi yo‘li (soat yo‘nalishida, yuqori-chapdan): panel markaziga nisbatan [x, y] nuqtalar, gorizontal qirralar bo‘lingan. */
export function konturYoli(spec, w, bolak = 0.05) {
  const x0 = w.x - spec.w / 2, x1 = x0 + w.w, y0 = spec.h / 2 - w.y, y1 = y0 - w.h;
  const p = [];
  const qirra = (ax, ay, bx, by) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / bolak));
    for (let i = 0; i < n; i++) p.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]);
  };
  qirra(x0, y0, x1, y0); qirra(x1, y0, x1, y1); qirra(x1, y1, x0, y1); qirra(x0, y1, x0, y0);
  p.push([x0, y0]);
  return p;
}

/** Yoy bo‘ylab panel joyi: ko‘ruvchi (markaz) atrofida, yaw (rad, 0 — oldinga −z), masofa R, balandlik y. */
export function yoyJoyi(markaz, yaw, R, y) {
  return { x: markaz.x - Math.sin(yaw) * R, y, z: markaz.z - Math.cos(yaw) * R, ry: yaw };
}
