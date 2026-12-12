// Xona layout'i: o‘lchamlar, shit, eshik, yon devor modullari, stansiyalar (grafi bilan), palitra. Sof modul (Node'da sinaladi).
// Koordinata: layout X (0…olcham.x, sharqqa), Z (0 — shimol/shit devori … olcham.z — janub); sahnada x = X − olcham.x/2, z = Z.
import labStandard from './layouts/lab-standard.json' with { type: 'json' };
import labSharq from './layouts/lab-sharq.json' with { type: 'json' };
import labIxcham from './layouts/lab-ixcham.json' with { type: 'json' };

export const LAYOUTLAR = { 'lab-standard': labStandard, 'lab-sharq': labSharq, 'lab-ixcham': labIxcham };
/** Yon devor modullari reestri — yangi modul turi RoomBuilder da va shu ro‘yxatda. */
export const DEVOR_MODULLARI = { garb: ['asboblar', 'simlar', 'bosh'], sharq: ['asboblar', 'simlar', 'bosh'], markaz: ['stol', 'bosh'] };
const PALITRA_KALIT = ['grafit', 'panel', 'devor', 'oq', 'metall', 'aksent', 'hud', 'togri', 'xato', 'devorOch', 'pol', 'shift'];
const HEX = /^#[0-9a-fA-F]{6}$/;

export const layoutQosh = (L) => { LAYOUTLAR[L.id] = L; };

/** Preset id yoki inline obyekt → to‘liq layout (inline'da yetishmagan maydonlar lab-standard dan). */
export function layoutOl(ref) {
  if (ref == null) return LAYOUTLAR['lab-standard'];
  if (typeof ref === 'string') return Object.hasOwn(LAYOUTLAR, ref) ? LAYOUTLAR[ref] : null; // QA-010: «__proto__» preset emas
  const b = (Object.hasOwn(LAYOUTLAR, ref.asos || 'lab-standard') && LAYOUTLAR[ref.asos || 'lab-standard']) || labStandard;
  return { ...b, ...ref, olcham: { ...b.olcham, ...ref.olcham }, shit: { ...b.shit, ...ref.shit }, eshik: { ...b.eshik, ...ref.eshik },
    devorlar: { ...b.devorlar, ...ref.devorlar }, stol: { ...b.stol, ...ref.stol }, markazStol: ref.markazStol || b.markazStol, palitra: { ...b.palitra, ...ref.palitra }, stansiyalar: ref.stansiyalar || b.stansiyalar, qoshni: ref.qoshni || b.qoshni };
}

/** Layout xatolari (bo‘sh — to‘g‘ri). */
export function layoutXatolari(L) {
  const x = [];
  if (!L || typeof L !== 'object') return ['layout obyekt bo‘lishi kerak'];
  const o = L.olcham || {};
  const oraliq = (v, a, b, nom) => { if (!(typeof v === 'number' && v >= a && v <= b)) x.push(`${nom}: ${a}…${b} oralig‘ida bo‘lishi kerak (${v})`); };
  oraliq(o.x, 3, 14, 'olcham.x'); oraliq(o.z, 3, 14, 'olcham.z'); oraliq(o.h, 2.4, 4, 'olcham.h');
  const s = L.shit || {};
  oraliq(s.en, 0.6, (o.x || 0) - 1.2, 'shit.en'); oraliq(s.bal, 0.6, (o.h || 0) - 0.4, 'shit.bal'); oraliq(s.pol ?? 0, 0, 0.6, 'shit.pol');
  oraliq(s.x, (s.en || 0) / 2 + 0.3, (o.x || 0) - (s.en || 0) / 2 - 0.3, 'shit.x');
  oraliq(s.din ?? 3, 1, 5, 'shit.din'); oraliq(s.vrMasshtab ?? 1, 1, 2, 'shit.vrMasshtab');
  if ((s.pol ?? 0) + (s.bal || 0) > (o.h || 0) - 0.3) x.push('shit shiftga juda yaqin');
  const e = L.eshik || {};
  if (e.devor !== 'janub') x.push(`eshik.devor: hozircha faqat «janub» (${e.devor})`);
  oraliq(e.x, (e.en || 0.9) / 2 + 0.1, (o.x || 0) - (e.en || 0.9) / 2 - 0.1, 'eshik.x');
  for (const [k, v] of Object.entries(L.devorlar || {})) if (!DEVOR_MODULLARI[k]?.includes(v)) x.push(`devorlar.${k}: noma’lum modul «${v}»`);
  // QA-012: noto‘g‘ri tur (5, [null], …) istisno emas — xato ro‘yxatda qaytadi
  if (L.stansiyalar !== undefined && (!Array.isArray(L.stansiyalar) || L.stansiyalar.some((a) => !a || typeof a !== 'object'))) x.push('stansiyalar: obyektlar ro‘yxati bo‘lishi kerak');
  const st = Array.isArray(L.stansiyalar) ? L.stansiyalar.filter((a) => a && typeof a === 'object') : [];
  if (st.length < 2) x.push('stansiyalar: kamida 2 ta');
  const idlar = new Set();
  for (const a of st) {
    if (idlar.has(a.id)) x.push(`takroriy stansiya: ${a.id}`);
    idlar.add(a.id);
    if (!(a.x >= 0.3 && a.x <= o.x - 0.3 && a.z >= 0.3 && a.z <= o.z - 0.3)) x.push(`${a.id}: xona ichida emas (${a.x}; ${a.z})`);
  }
  if (L.qoshni !== undefined && !Array.isArray(L.qoshni)) x.push('qoshni: juftliklar ro‘yxati bo‘lishi kerak');
  for (const q of Array.isArray(L.qoshni) ? L.qoshni : []) {
    if (!Array.isArray(q) || q.length !== 2 || !idlar.has(q[0]) || !idlar.has(q[1]) || q[0] === q[1]) x.push(`qoshni: noto‘g‘ri juftlik ${JSON.stringify(q)}`);
  }
  if (st.length && !bogliqmi({ ...L, stansiyalar: st })) x.push('stansiya grafi bog‘liq emas (har stansiyaga yetib borish kerak)');
  if (!idlar.has(L.boshlangich)) x.push(`boshlangich: noma’lum stansiya «${L.boshlangich}»`);
  oraliq(L.koz ?? 1.6, 1.2, 1.9, 'koz');
  if (L.stol) oraliq(L.stol.z, 1.3, (o.z || 0) - 1.3, 'stol.z');
  if (L.markazStol && L.devorlar?.markaz !== 'bosh') { oraliq(L.markazStol.x, 0.8, (o.x || 0) - 0.8, 'markazStol.x'); oraliq(L.markazStol.z, 0.6, (o.z || 0) - 0.6, 'markazStol.z'); }
  for (const k of PALITRA_KALIT) if (!HEX.test(L.palitra?.[k] || '')) x.push(`palitra.${k}: #RRGGBB`);
  return x;
}

/** Qo‘shnilar ro‘yxati (yo‘naltirilmagan graf). */
export function qoshnilar(L, id) {
  const r = [];
  for (const [a, b] of Array.isArray(L.qoshni) ? L.qoshni.filter(Array.isArray) : []) { if (a === id) r.push(b); else if (b === id) r.push(a); }
  return r;
}

export function bogliqmi(L) {
  const st = L.stansiyalar || [];
  if (!st.length) return false;
  const kor = new Set([st[0].id]), navbat = [st[0].id];
  while (navbat.length) for (const q of qoshnilar(L, navbat.shift())) if (!kor.has(q)) { kor.add(q); navbat.push(q); }
  return kor.size === st.length;
}

/** Layout X/Z → sahna x/z. */
export const sahnaX = (L, X) => X - L.olcham.x / 2;

/** Stansiya ko‘z nuqtasi (sahna koordinatasida). */
export function stansiyaNuqta(L, id) {
  const s = (L.stansiyalar || []).find((a) => a.id === id);
  return s ? { x: sahnaX(L, s.x), y: L.koz ?? 1.6, z: s.z } : null;
}

/** Berilgan sahna nuqtasiga eng yaqin stansiya (XZ). */
export function engYaqinStansiya(L, x, z) {
  let eng = null, d = Infinity;
  for (const s of L.stansiyalar || []) { const dd = Math.hypot(sahnaX(L, s.x) - x, s.z - z); if (dd < d) { d = dd; eng = s.id; } }
  return eng;
}

/** Janub devoridagi eshik joylari: markazda (zalga), qo‘shnilari ±qadam (devorga sig‘sa). */
export function eshikJoylari(L) {
  const { x: W, z: D } = L.olcham, e = L.eshik, eq = e.qadam || 1.5, eX = sahnaX(L, e.x);
  return [0, -eq, eq].map((dx) => eX + dx).filter((x) => x - e.en / 2 >= -W / 2 + 0.15 && x + e.en / 2 <= W / 2 - 0.15).map((x) => ({ x, z: D - 0.012, ry: Math.PI }));
}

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
