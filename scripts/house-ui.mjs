#!/usr/bin/env node
// house.json `ui` bloklari — sxema JSON laridan (nom, qisqacha, vaqt, yo‘nalish) avtomatik; qo‘lda yozilmaydi va TO‘QILMAYDI.
// «soon» kartalar (eskizda bor, sxemasi yo‘q) — SOON ro‘yxatidan (sarlavha — eskiz nomi, holat «Tez orada»).
//   node scripts/house-ui.mjs            — house.json ni yangilaydi
//   node scripts/house-ui.mjs --tekshir  — house.json ui bloklari sxemalar bilan mosmi (CI / sinov)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOUSE = path.join(ILDIZ, 'uy/house.json');
export const YONALISH_GURUH = { yoritish: 'montaj', uy_shiti: 'montaj', motorlar: 'motor', olchash: 'motor', avtomatika: 'rele' };
export const YONALISH_BELGI = { yoritish: 'lampa', uy_shiti: 'shit', motorlar: 'motor', olchash: 'olchash', avtomatika: 'rele' };
/** Eskizdagi, lekin sxemasi YO‘Q kartalar (docs/uy-markaz-v3.md jadvali). */
export const SOON = [
  { id: 'soon-potensiometr', title: { uz: 'Matorni potensiometr orqali ulash', ru: 'Подключение мотора через потенциометр', en: 'Motor via potentiometer' }, icon: 'motor', category: 'motor' },
  { id: 'soon-transformator', title: { uz: 'Transformator ulanishi', ru: 'Подключение трансформатора', en: 'Transformer connection' }, icon: 'transformator', category: 'energiya' },
  { id: 'soon-quyosh', title: { uz: 'Quyosh elektr stansiyasi', ru: 'Солнечная электростанция', en: 'Solar power station' }, icon: 'quyosh', category: 'energiya' },
];

/** Sxema → ui bloki (sof). */
export function uiBlok(sxema) {
  return {
    card: { title: sxema.nomi, subtitle: sxema.qisqacha, icon: YONALISH_BELGI[sxema.yonalish] || 'chaqmoq', minutes: sxema.vaqt_min },
    status: 'open',
    category: YONALISH_GURUH[sxema.yonalish] || 'montaj',
  };
}

export function houseUi(uy, sxemaOl) {
  const yangi = JSON.parse(JSON.stringify(uy));
  yangi.rooms = yangi.rooms.filter((r) => r.type !== 'soon');
  for (const r of yangi.rooms) if (r.type === 'scheme') r.ui = uiBlok(sxemaOl(r.scheme));
  for (const s of SOON) yangi.rooms.push({ id: s.id, title: s.title, type: 'soon', ui: { card: { title: s.title, icon: s.icon }, status: 'soon', category: s.category }, doors: [{ to: yangi.start }] });
  const zal = yangi.rooms.find((r) => r.id === yangi.start);
  zal.doors = zal.doors.filter((d) => !d.to.startsWith('soon-')).concat(SOON.map((s) => ({ to: s.id })));
  return yangi;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const uy = JSON.parse(readFileSync(HOUSE, 'utf8'));
  const sxemaOl = (id) => JSON.parse(readFileSync(path.join(ILDIZ, 'uy/schemes', `${id}.json`), 'utf8'));
  const yangi = houseUi(uy, sxemaOl);
  const matn = `${JSON.stringify(yangi, null, 2)}\n`;
  if (process.argv.includes('--tekshir')) {
    if (matn !== readFileSync(HOUSE, 'utf8')) { console.error('house-ui: house.json ui bloklari sxemalarga mos emas — node scripts/house-ui.mjs'); process.exit(1); }
    console.log('house-ui: OK');
  } else { writeFileSync(HOUSE, matn); console.log(`house-ui: ${yangi.rooms.filter((r) => r.ui).length} ta karta yozildi`); }
}
