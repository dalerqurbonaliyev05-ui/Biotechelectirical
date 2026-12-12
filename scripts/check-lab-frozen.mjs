#!/usr/bin/env node
// Laboratoriya muzlatilgan (lab-v1): muzlatilgan yo‘llarda lab-v1 ga nisbatan o‘zgarish bo‘lsa — xato (exit 1).
//   node scripts/check-lab-frozen.mjs
// Tekshiriladi: lab-v1 → HEAD commit'lari va ishchi daraxtdagi commit qilinmagan/kuzatilmagan fayllar.
// Teg yo‘q bo‘lsa (masalan CI da teglar olinmagan) — LAB_V1_COMMIT (docs/LAB_FROZEN.md dagi commit) ishlatiladi.
import { execFileSync } from 'node:child_process';

export const LAB_V1_TEG = 'lab-v1';
export const LAB_V1_COMMIT = '113313467adf3db91b2d3fc07000e50014eb1f75';
export const MUZLATILGAN = [
  'laboratoriya/',           // laboratoriya: kod, sxemalar, vendor, tools, sahifalar
  'laboratoriya.html', 'laborat/',
  'vr-test.html',
  'tests/laboratoriya/',
  'docs/vr-audit.md', 'docs/vr-pult-spec.md', 'docs/vr-reja.md', 'docs/vr-unumdorlik-byudjeti.md',
  'docs/vr-barcha-sxemalar-audit.md', 'docs/vr-barcha-sxemalar-hisobot.md',
  // eski trenajorlar («Vositalar»)
  'shit-montaji/', 'avtomat-yigish/', 'chastota-yigish/', 'reversiv-yuritma/', 'uy-elektr-shiti/', 'podstansiya-simulyatori/', 'transformator-yigish/',
];

const gitXom = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...a) => gitXom(...a).trim();
const bor = (ref) => { try { return git('rev-parse', '--verify', '-q', `${ref}^{commit}`); } catch { return null; } };

export function tekshir() {
  const teg = bor(LAB_V1_TEG);
  if (teg && teg !== LAB_V1_COMMIT) return { xato: `${LAB_V1_TEG} tegi ${teg} ga qaraydi, kutilgan ${LAB_V1_COMMIT}` };
  const asos = teg || bor(LAB_V1_COMMIT);
  if (!asos) return { xato: `${LAB_V1_TEG} tegi ham, ${LAB_V1_COMMIT} commit ham topilmadi (git fetch --tags yoki to‘liq tarix kerak)` };
  const commitda = git('diff', '--name-only', asos, 'HEAD', '--', ...MUZLATILGAN).split('\n').filter(Boolean);
  const ishchida = gitXom('status', '--porcelain', '--untracked-files=all', '--', ...MUZLATILGAN).split('\n').filter(Boolean).map((s) => s.slice(3));
  return { asos, manba: teg ? LAB_V1_TEG : 'commit', ozgargan: [...new Set([...commitda, ...ishchida])].sort() };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = tekshir();
  if (r.xato) { console.error(`check-lab-frozen: XATO — ${r.xato}`); process.exit(1); }
  if (r.ozgargan.length) {
    console.error(`check-lab-frozen: XATO — muzlatilgan laboratoriya fayllari ${r.manba === 'commit' ? LAB_V1_COMMIT.slice(0, 7) : LAB_V1_TEG} ga nisbatan o‘zgargan:`);
    for (const f of r.ozgargan) console.error(`  ${f}`);
    console.error('Qoida: docs/LAB_FROZEN.md — lab-v1 dan keyin laboratoriya fayllariga o‘zgartirish kiritilmaydi.');
    process.exit(1);
  }
  console.log(`check-lab-frozen: OK — ${MUZLATILGAN.length} yo‘l ${r.manba === 'commit' ? `${LAB_V1_COMMIT.slice(0, 7)} (teg yo‘q)` : LAB_V1_TEG} bilan bir xil`);
}
