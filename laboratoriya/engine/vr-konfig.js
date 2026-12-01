// VR konfiguratsiyasi — sxemadan AVTOMATIK (sof, DOM/three yo‘q; Node'da sinaladi).
// VR qatlami (vr.js) sxema nomlarini, koordinatalarini yoki teleport nuqtalarini bilmaydi — hammasi shu yerda engine
// ma’lumotidan hisoblanadi:
//   - stansiyalar (teleport chiplari): 3D ko‘rinish ramkalay oladigan nuqtalar ('' — umumiy, '__shit' — avto shit, element id)
//     + qurilma turidan qisqa nom (bir turdagi bitta bo‘lsa — «Kalit», bir nechta bo‘lsa — «Kalit SA2»);
//   - boshlang‘ich stansiya: avto sahnada — shit (kadr shit o‘lchamidan), qo‘lda yozilgan sahnada — 3D kamerasi (avvalgidek);
//   - o‘zaro ta’sir turlari (OZARO): sim ulash, lahzali tugma, almashtirish (kalit, avtomat dastasi, karta…), pozitsiya
//     (tanlagich, o‘tkazgich kalit) — yangi tur kerak bo‘lsa, FAQAT shu ro‘yxatga qo‘shiladi;
//   - terminalga yopishish radiusi (9–13 mm) — terminallar orasidagi masofadan.
// Sxema JSON'idagi ixtiyoriy "vr" bloki avtomatikni faqat qo‘lda tuzatadi (laboratoriya/docs/sxema-qoshish.md):
//   { "stansiyalar": [id…] (tartib/qism), "nomlar": { id: {uz,ru,en} }, "boshlangich": id, "snap_mm": 9..13 }

/** Qurilma turi → stansiya nomi (i18n kaliti). Ro‘yxatda yo‘q tur — element id ning o‘zi. */
export const STANSIYA_NOMI = {
  avtomat_1p: '3d.shit', taqsimlash_qutisi: '3d.quti',
  kalit_1: '3d.kalit', kalit_2y: '3d.kalit', karta_kalit: '3d.kalit',
  lampa_patron: '3d.lampa', lampochka: '3d.lampa', lyum_lampa: '3d.lampa', drossel: '3d.lampa', starter: '3d.lampa',
  motor_3f: 'vr.st.motor', motor_6: 'vr.st.motor', motor_1f: 'vr.st.motor', ventilyator: 'vr.st.ventilyator',
  rozetka: 'vr.st.rozetka', suzgich: 'vr.st.datchik', solenoid: 'vr.st.klapan',
};

export const SNAP_MM = { min: 9, max: 13, ulush: 0.45 };

/**
 * O‘zaro ta’sir turlari — bitta umumiy ro‘yxat. VR har bir nazar/A bosishini shu orqali bajaradi:
 *   dwell   — nazar bilan (1.2 s) tanlanadimi;  impulsMs — lahzali tugma bosib turiladigan vaqt (keyin qo‘yib yuboriladi).
 * Katalogda hozir yo‘q turlar (harakat datchigi zonasi — yurib kirish, impuls rele tugmasi) kerak bo‘lsa, shu yerga
 * qo‘shiladi va `ozaroTuri` ularni element ta’rifidan aniqlaydi — vr.js o‘zgarmaydi.
 */
export const OZARO = {
  sim: { dwell: true },                       // klemma → klemma (egri sim), A/tegish ham
  lahzali: { dwell: true, impulsMs: 400 },    // knopka (PUSK/STOP), radio pult tugmasi, test
  almash: { dwell: true },                    // kalit, avtomat dastasi (tok berish), karta, suzgich, jadval…
  pozitsiya: { dwell: true },                 // tanlagich (I–0–II), o‘tkazgich kalit — har bosishda keyingi holat
};

/**
 * Element (yoki uning ichidagi tugma — amal) qaysi o‘zaro ta’sir turi: 'lahzali' | 'almash' | 'pozitsiya' | null.
 * el — Lab elementi ({ def, param }).
 */
export function ozaroTuri(el, amal = null) {
  if (!el?.def) return null;
  const d = el.def;
  if (amal) {
    const r = d.tugmaRejimi?.(amal, el.param) || d.tugmalar?.[amal] || 'almash';
    return r === 'lahzali' ? 'lahzali' : 'almash';
  }
  if (!d.bosiladi && !d.bosish) return null;
  // Holatida «poz» bo‘lsa — ko‘p holatli (tanlagich I–0–II, o‘tkazgich kalit L1/L2), aks holda yoqish/o‘chirish
  let h = {};
  try { h = d.boshlangich?.(el.param) || {}; } catch (e) { /* boshlang‘ich holatsiz */ }
  return 'poz' in h ? 'pozitsiya' : 'almash';
  return null;
}

/**
 * Terminal yopishish radiusi (m): eng yaqin qo‘shni terminalgacha masofaning SNAP_MM.ulush qismi, [9, 13] mm ga qirqilgan.
 * nuqtalar — [[full, [x, y, z]], …] (jahon koordinatasi, m). Qaytaradi Map(full → r).
 */
export function snapRadiuslari(nuqtalar, mm = null) {
  const res = new Map();
  const qirq = (r) => Math.min(SNAP_MM.max, Math.max(SNAP_MM.min, r)) / 1000;
  for (let i = 0; i < nuqtalar.length; i++) {
    if (mm) { res.set(nuqtalar[i][0], qirq(mm)); continue; }
    const [, a] = nuqtalar[i];
    let d = Infinity;
    for (let j = 0; j < nuqtalar.length; j++) {
      if (i === j) continue;
      const b = nuqtalar[j][1];
      d = Math.min(d, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
    res.set(nuqtalar[i][0], qirq(Number.isFinite(d) ? d * 1000 * SNAP_MM.ulush : SNAP_MM.max));
  }
  return res;
}

/** "vr" blokining xatolari (bo‘sh ro‘yxat — to‘g‘ri). idlar — mavjud stansiya id lari (null — tekshirilmaydi). */
export function vrBlokXatolari(vr, idlar = null) {
  const x = [];
  if (vr == null) return x;
  if (typeof vr !== 'object' || Array.isArray(vr)) return ['"vr" obyekt bo‘lishi kerak'];
  const ruxsat = ['stansiyalar', 'nomlar', 'boshlangich', 'snap_mm', '_izoh'];
  for (const k of Object.keys(vr)) if (!ruxsat.includes(k)) x.push(`noma’lum maydon: vr.${k}`);
  const bor = (id) => !idlar || idlar.includes(id);
  if (vr.stansiyalar !== undefined) {
    if (!Array.isArray(vr.stansiyalar) || !vr.stansiyalar.every((s) => typeof s === 'string')) x.push('vr.stansiyalar — satrlar ro‘yxati');
    else for (const s of vr.stansiyalar) if (!bor(s)) x.push(`vr.stansiyalar: noma’lum stansiya «${s}»`);
  }
  if (vr.nomlar !== undefined) {
    if (typeof vr.nomlar !== 'object' || Array.isArray(vr.nomlar)) x.push('vr.nomlar — obyekt');
    else for (const [id, n] of Object.entries(vr.nomlar)) {
      if (!bor(id)) x.push(`vr.nomlar: noma’lum stansiya «${id}»`);
      if (typeof n !== 'string' && !(n && typeof n.uz === 'string')) x.push(`vr.nomlar.${id} — satr yoki {uz, ru, en}`);
    }
  }
  if (vr.boshlangich !== undefined && (typeof vr.boshlangich !== 'string' || !bor(vr.boshlangich))) x.push(`vr.boshlangich: noma’lum stansiya «${vr.boshlangich}»`);
  if (vr.snap_mm !== undefined && !(typeof vr.snap_mm === 'number' && vr.snap_mm >= SNAP_MM.min && vr.snap_mm <= SNAP_MM.max)) x.push(`vr.snap_mm — ${SNAP_MM.min}..${SNAP_MM.max}`);
  return x;
}

/**
 * VR konfiguratsiyasi.
 *   sxema — JSON; els — Lab elementlari; o.stansiyaIdlar — 3D ko‘rinish ramkalay oladigan nuqtalar (View3D.stansiyaIdlari());
 *   o.avto — avtomatik sahnami (qo‘lda yozilgan sahna3d emas).
 * Qaytaradi: { stansiyalar: [{ id, kalit?, matn?, el? }], boshlangich: id|null, snapMm: son|null, xatolar: [] }.
 * Nom: kalit (i18n) yoki matn ({uz,ru,en}/satr); vr.js tarjima qiladi. «UMUMIY» ('') har doim birinchi.
 */
export function vrKonfig(sxema, els, o = {}) {
  const vr = sxema.vr || null;
  const idlar = o.stansiyaIdlar || [];
  const xatolar = vrBlokXatolari(vr, idlar);
  const elMap = new Map(els.map((e) => [e.id, e]));
  // Bir turdagi stansiyalar soni — nom yagona bo‘lsa qisqa («Kalit»), aks holda id bilan («Kalit SA2»)
  const kalitSoni = new Map();
  const zona = (id) => /^__shit:(\d+)$/.exec(id)?.[1] || null; // katta shit zonasi (View3D.shitZonalarHisob)
  const kalitOf = (id) => (id === '' ? '3d.umumiy' : id === '__shit' || zona(id) ? '3d.shit' : STANSIYA_NOMI[elMap.get(id)?.tur] || null);
  for (const id of idlar) { const k = kalitOf(id); if (k) kalitSoni.set(k, (kalitSoni.get(k) || 0) + 1); }
  let tartib = idlar.slice();
  if (vr?.stansiyalar && !xatolar.some((x) => x.startsWith('vr.stansiyalar'))) {
    tartib = vr.stansiyalar.slice();
    if (idlar.includes('') && !tartib.includes('')) tartib.unshift(''); // umumiy ko‘rinish doim bor
  }
  const stansiyalar = tartib.map((id) => {
    const s = { id, el: id && !id.startsWith('__shit') ? id : null };
    const qolda = vr?.nomlar?.[id];
    if (qolda) s.matn = qolda;
    else {
      const k = kalitOf(id);
      if (k) { s.kalit = k; if (zona(id)) s.qoshimcha = zona(id); else if (kalitSoni.get(k) > 1 && s.el) s.qoshimcha = id; } else s.matn = id;
    }
    return s;
  });
  let boshlangich = o.avto && idlar.includes('__shit') ? '__shit' : null;
  if (vr?.boshlangich !== undefined && idlar.includes(vr.boshlangich)) boshlangich = vr.boshlangich;
  const snapMm = typeof vr?.snap_mm === 'number' && !xatolar.some((x) => x.startsWith('vr.snap_mm')) ? vr.snap_mm : null;
  return { stansiyalar, boshlangich, snapMm, xatolar };
}
