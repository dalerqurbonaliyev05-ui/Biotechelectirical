#!/usr/bin/env node
// Laboratoriya sxemalari → uy/schemes/ (FAQAT O‘QISH nusxasi, lab-v1 dan; qo‘lda tahrirlanmaydi).
//   node scripts/sync-lab-schemes.mjs            — nusxalash (royxat.json va har bir <id>.json)
//   node scripts/sync-lab-schemes.mjs --tekshir  — nusxa lab-v1 bilan bayt-bayt bir xilmi (farq bo‘lsa exit 1)
// Manba: git dagi lab-v1 tegi (yo‘q bo‘lsa — docs/LAB_FROZEN.md dagi commit). Ishchi daraxtdagi laboratoriya o‘qilmaydi.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAB_V1_TEG, LAB_V1_COMMIT } from './check-lab-frozen.mjs';

const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CHIQISH = path.join(ILDIZ, 'uy', 'schemes');
const git = (...a) => execFileSync('git', a, { cwd: ILDIZ, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });

export function manbaRef() {
  for (const r of [LAB_V1_TEG, LAB_V1_COMMIT]) { try { git('rev-parse', '--verify', '-q', `${r}^{commit}`); return r; } catch { /* keyingisi */ } }
  throw new Error(`${LAB_V1_TEG} ham, ${LAB_V1_COMMIT} ham topilmadi`);
}

/** lab-v1 dagi fayllar: { 'royxat.json': matn, '<id>.json': matn } */
export function labSxemalari(ref = manbaRef()) {
  const royxat = git('show', `${ref}:laboratoriya/schemes/royxat.json`);
  const res = { 'royxat.json': royxat };
  for (const id of JSON.parse(royxat).sxemalar) res[`${id}.json`] = git('show', `${ref}:laboratoriya/schemes/${id}.json`);
  return res;
}

/** Nusxadagi farqlar ro‘yxati (bo‘sh — bir xil). */
export function farqlar(ref = manbaRef()) {
  const lab = labSxemalari(ref);
  const x = [];
  for (const [f, matn] of Object.entries(lab)) {
    const p = path.join(CHIQISH, f);
    if (!existsSync(p)) x.push(`yo‘q: uy/schemes/${f}`);
    else if (readFileSync(p, 'utf8') !== matn) x.push(`farq: uy/schemes/${f}`);
  }
  if (existsSync(CHIQISH)) for (const f of readdirSync(CHIQISH)) if (!lab[f]) x.push(`ortiqcha: uy/schemes/${f}`);
  return x;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ref = manbaRef();
  if (process.argv.includes('--tekshir')) {
    const x = farqlar(ref);
    if (x.length) { console.error(`sync-lab-schemes: XATO — uy/schemes/ ${ref} bilan mos emas:\n  ${x.join('\n  ')}\nTuzatish: node scripts/sync-lab-schemes.mjs`); process.exit(1); }
    console.log(`sync-lab-schemes: OK — uy/schemes/ ${ref} bilan bir xil`);
  } else {
    mkdirSync(CHIQISH, { recursive: true });
    const lab = labSxemalari(ref);
    for (const [f, matn] of Object.entries(lab)) writeFileSync(path.join(CHIQISH, f), matn);
    console.log(`sync-lab-schemes: ${Object.keys(lab).length} fayl ${ref} dan uy/schemes/ ga nusxalandi (faqat o‘qish)`);
  }
}
