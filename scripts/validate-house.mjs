#!/usr/bin/env node
// uy/house.json ni tekshiradi (tuzilma + semantika); xato bo‘lsa exit 1. npm test (uy/tools) va CI da ishlaydi.
//   node scripts/validate-house.mjs [house.json yo‘li]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uyXatolari } from '../uy/src/uy-reja.js';
import { vrBlokXatolari } from '../uy/vendor/lab-v1/engine/vr-konfig.js';

const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function uyniTekshir(fayl = path.join(ILDIZ, 'uy', 'house.json')) {
  let uy;
  try { uy = JSON.parse(readFileSync(fayl, 'utf8')); } catch (e) { return { xatolar: [`${fayl}: JSON o‘qilmadi — ${e.message}`] }; }
  const sxemaIdlar = JSON.parse(readFileSync(path.join(ILDIZ, 'uy', 'schemes', 'royxat.json'), 'utf8')).sxemalar;
  return { uy, xatolar: uyXatolari(uy, { sxemaIdlar, vrTekshir: (vr) => vrBlokXatolari(vr) }) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { uy, xatolar } = uyniTekshir(process.argv[2] && path.resolve(process.argv[2]));
  if (xatolar.length) { console.error(`validate-house: XATO (${xatolar.length}):\n  ${xatolar.join('\n  ')}`); process.exit(1); }
  console.log(`validate-house: OK — ${uy.rooms.length} xona (${uy.rooms.filter((r) => r.type === 'scheme').length} sxema xonasi), start «${uy.start}»`);
}
