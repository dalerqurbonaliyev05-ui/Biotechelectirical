// house.json — uy rejasi: validatsiya va ochilish mantig‘i (sof; Node'da sinaladi, brauzerda ham ishlatiladi).
// Tuzilma: uy/house.schema.json. Yangi xona = house.json ga bitta yozuv (kod emas); yangi xona TURI — xona-turlari.js.
import { XONA_TURLARI, turBormi } from './xona-turlari.js';
import { layoutOl, layoutXatolari, LAYOUTLAR } from './rooms/layout.js';

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const matnmi = (v) => typeof v === 'string' || (v && typeof v === 'object' && !Array.isArray(v) && typeof v.uz === 'string');
const UI_GURUHLAR = ['montaj', 'motor', 'rele', 'energiya'];
const ROOM_MAYDON = ['id', 'title', 'type', 'scheme', 'layout', 'unlock', 'doors', 'vr', 'ui'];

/**
 * house.json xatolari (bo‘sh — to‘g‘ri).
 *   ctx.sxemaIdlar — mavjud sxema id lari (uy/schemes/royxat.json); ctx.vrTekshir(vr) → xatolar[] (ixtiyoriy)
 * Tekshiriladi: tuzilma (versiya, start, maydonlar turlari), takroriy id, noma’lum tur, mavjud bo‘lmagan sxema,
 * yetim eshik (mavjud bo‘lmagan xonaga), eshiksiz xona, startdan yetib bo‘lmaydigan xona, noma’lum/o‘ziga
 * ochilish sharti, siklik ochilish sharti, start xona yopiq.
 */
export function uyXatolari(uy, ctx = {}) {
  const x = [];
  if (!uy || typeof uy !== 'object' || Array.isArray(uy)) return ['house.json obyekt bo‘lishi kerak'];
  if (uy.version !== 1) x.push(`version: 1 bo‘lishi kerak (${JSON.stringify(uy.version)})`);
  if (uy.unlockAll !== undefined && typeof uy.unlockAll !== 'boolean') x.push('unlockAll: true yoki false bo‘lishi kerak');
  if (!Array.isArray(uy.rooms) || !uy.rooms.length) return [...x, 'rooms: bo‘sh bo‘lmagan ro‘yxat bo‘lishi kerak'];
  for (const k of Object.keys(uy)) if (!['version', 'start', 'rooms', 'unlockAll', '_izoh'].includes(k)) x.push(`noma’lum maydon: ${k}`);

  const idlar = new Map();
  uy.rooms.forEach((r, i) => {
    const joy = `rooms[${i}]`;
    if (!r || typeof r !== 'object') { x.push(`${joy}: obyekt bo‘lishi kerak`); return; }
    if (typeof r.id !== 'string' || !ID.test(r.id)) { x.push(`${joy}: id «${r.id}» — kichik lotin harf, raqam, «-»`); return; }
    if (idlar.has(r.id)) x.push(`takroriy id: «${r.id}»`);
    idlar.set(r.id, r);
  });
  const bor = (id) => idlar.has(id);

  for (const r of idlar.values()) {
    for (const k of Object.keys(r)) if (!ROOM_MAYDON.includes(k) && k !== '_izoh') x.push(`${r.id}: noma’lum maydon «${k}»`);
    if (!turBormi(r.type)) { x.push(`${r.id}: noma’lum tur «${r.type}» (mavjud: ${Object.keys(XONA_TURLARI).join(', ')})`); continue; }
    x.push(...XONA_TURLARI[r.type].tekshir(r, ctx));
    if (r.title !== undefined && !matnmi(r.title)) x.push(`${r.id}: title — satr yoki {uz, ru, en}`);
    // v3: ui — markaz kartasi (sarlavha sxema nomidan, scripts/house-ui.mjs); status open|soon; category — gologramma guruhi
    if (r.ui !== undefined) {
      const u = r.ui;
      if (!u || typeof u !== 'object' || Array.isArray(u)) x.push(`${r.id}: ui — obyekt`);
      else {
        if (!u.card || !matnmi(u.card.title)) x.push(`${r.id}: ui.card.title — satr yoki {uz, ru, en}`);
        if (u.card?.subtitle !== undefined && !matnmi(u.card.subtitle)) x.push(`${r.id}: ui.card.subtitle — satr yoki {uz, ru, en}`);
        if (u.card?.minutes !== undefined && !(typeof u.card.minutes === 'number' && u.card.minutes > 0)) x.push(`${r.id}: ui.card.minutes — musbat son`);
        if (!['open', 'soon'].includes(u.status)) x.push(`${r.id}: ui.status — open | soon`);
        if (!UI_GURUHLAR.includes(u.category)) x.push(`${r.id}: ui.category — ${UI_GURUHLAR.join(' | ')}`);
        if (r.type === 'soon' && u.status !== 'soon') x.push(`${r.id}: «soon» xonasi ui.status «soon» bo‘lishi kerak`);
      }
    } else if (r.type === 'soon') x.push(`${r.id}: «soon» xonasida ui bloki shart`);
    // v2: layout — preset id (rooms/layouts/*.json) yoki inline obyekt (yetishmagan maydonlar presetdan)
    if (r.layout !== undefined) {
      if (XONA_TURLARI[r.type]?.zal || r.type === 'soon') x.push(`${r.id}: zalda layout bo‘lmaydi`);
      else if (typeof r.layout === 'string' && !Object.hasOwn(LAYOUTLAR, r.layout)) x.push(`${r.id}: noma’lum layout «${r.layout}» (mavjud: ${Object.keys(LAYOUTLAR).join(', ')})`);
      else if (typeof r.layout !== 'string' && (!r.layout || typeof r.layout !== 'object' || Array.isArray(r.layout))) x.push(`${r.id}: layout — preset id yoki obyekt`);
      else x.push(...layoutXatolari(layoutOl(r.layout)).map((e) => `${r.id}: layout: ${e}`));
    }
    if (r.vr !== undefined) {
      if (!r.vr || typeof r.vr !== 'object' || Array.isArray(r.vr)) x.push(`${r.id}: vr — obyekt`);
      else if (ctx.vrTekshir) x.push(...ctx.vrTekshir(r.vr).map((e) => `${r.id}: ${e}`));
    }
    // eshiklar
    if (!Array.isArray(r.doors) || !r.doors.length) x.push(`${r.id}: eshik yo‘q (doors — kamida bitta)`);
    else {
      const kor = new Set();
      r.doors.forEach((d, j) => {
        if (!d || typeof d.to !== 'string') { x.push(`${r.id}: doors[${j}].to — xona id`); return; }
        if (!bor(d.to)) x.push(`${r.id}: yetim eshik → «${d.to}» (bunday xona yo‘q)`);
        if (d.to === r.id) x.push(`${r.id}: eshik o‘ziga olib boradi`);
        if (kor.has(d.to)) x.push(`${r.id}: «${d.to}» ga ikkita eshik`);
        kor.add(d.to);
        if (d.label !== undefined && !matnmi(d.label)) x.push(`${r.id}: doors[${j}].label — satr yoki {uz, ru, en}`);
        for (const k of Object.keys(d)) if (!['to', 'label'].includes(k)) x.push(`${r.id}: doors[${j}] noma’lum maydon «${k}»`);
      });
    }
    // ochilish sharti
    if (r.unlock !== undefined && !Array.isArray(r.unlock)) x.push(`${r.id}: unlock — xona id lari ro‘yxati`);
    for (const u of Array.isArray(r.unlock) ? r.unlock : []) { // QA-011/012 fuzz: unlock massiv bo‘lmasa — yuqorida xato qaytadi
      if (!bor(u)) x.push(`${r.id}: ochilish sharti — noma’lum xona «${u}»`);
      if (u === r.id) x.push(`${r.id}: ochilish sharti o‘zini talab qiladi`);
    }
  }

  if (typeof uy.start !== 'string' || !bor(uy.start)) x.push(`start: mavjud xona bo‘lishi kerak («${uy.start}»)`);
  else if ((idlar.get(uy.start).unlock || []).length) x.push(`start («${uy.start}») ochilish shartisiz bo‘lishi kerak`);

  // siklik ochilish sharti (DFS)
  const holat = new Map();
  const yur = (id, yol) => {
    if (holat.get(id) === 2) return;
    if (holat.get(id) === 1) { x.push(`siklik ochilish sharti: ${[...yol.slice(yol.indexOf(id)), id].join(' → ')}`); return; }
    holat.set(id, 1);
    const ul = idlar.get(id)?.unlock;
    for (const u of Array.isArray(ul) ? ul : []) if (bor(u) && u !== id) yur(u, [...yol, id]);
    holat.set(id, 2);
  };
  for (const id of idlar.keys()) yur(id, []);

  // startdan eshiklar orqali yetib boriladimi
  if (bor(uy.start)) {
    const kor = new Set([uy.start]), navbat = [uy.start];
    while (navbat.length) { const dd = idlar.get(navbat.shift()).doors; for (const d of Array.isArray(dd) ? dd : []) if (bor(d?.to) && !kor.has(d.to)) { kor.add(d.to); navbat.push(d.to); } } // QA-011: doors massiv bo‘lmasa — istisno emas (yuqorida xato qaytadi)
    for (const id of idlar.keys()) if (!kor.has(id)) x.push(`${id}: yetim xona — startdan hech qaysi eshik olib bormaydi`);
  }
  return x;
}

export const xonaOl = (uy, id) => uy.rooms.find((r) => r.id === id) || null;

/** progress: { xonalar: { id: { tugadi } } } */
export const tugadimi = (progress, id) => !!progress?.xonalar?.[id]?.tugadi;

/**
 * Xona ochiqmi: barcha ochilish shartlari (unlock) tugatilgan.
 * `uy.unlockAll === true` (test rejimi) — barcha xonalar ketma-ketliksiz ochiq. «Tez orada» (soon) kartasi baribir
 * kirilmaydi: buni `XONA_TURLARI.soon.kirilmaydi` va karta holati «soon» ta’minlaydi (bayroqqa bog‘liq emas).
 * `unlock` maydonlari va siklni tekshirish o‘zgarmaydi — `unlockAll: false` ketma-ket ochilishni qaytaradi.
 */
export function ochiqmi(uy, id, progress) {
  const r = xonaOl(uy, id);
  if (!r) return false;
  if (uy.unlockAll === true) return true;
  return (r.unlock || []).every((u) => tugadimi(progress, u));
}

/** Eshik holati: 'tugadi' | 'ochiq' | 'yopiq' (+ yopiq bo‘lsa — qaysi xonalar kerak). */
export function eshikHolati(uy, id, progress) {
  if (tugadimi(progress, id)) return { holat: 'tugadi', kerak: [] };
  if (ochiqmi(uy, id, progress)) return { holat: 'ochiq', kerak: [] };
  return { holat: 'yopiq', kerak: (xonaOl(uy, id)?.unlock || []).filter((u) => !tugadimi(progress, u)) };
}

/** Tugaydigan (sxema va h.k.) xonalar va ulardan tugatilganlar soni — umumiy progress. */
export function umumiyProgress(uy, progress) {
  const tugaydigan = uy.rooms.filter((r) => XONA_TURLARI[r.type]?.tugash);
  const tugagan = tugaydigan.filter((r) => tugadimi(progress, r.id));
  const ball = tugagan.reduce((s, r) => s + (progress.xonalar[r.id].engYaxshiBall ?? progress.xonalar[r.id].ball ?? 0), 0);
  return { tugagan: tugagan.length, jami: tugaydigan.length, ball };
}

/** «Keyingi xona»: eshiklardan birinchi tugaydigan (zal emas) xona. */
export function keyingiXona(uy, id) {
  const r = xonaOl(uy, id);
  for (const d of r?.doors || []) { const t = xonaOl(uy, d.to); if (t && XONA_TURLARI[t.type]?.tugash) return t.id; }
  return null;
}
