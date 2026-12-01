// Laboratoriya 3D/VR kodini BITTA ES-modul faylga yig‘ish (three.js bilan).
//
//   cd laboratoriya/tools && npm ci && npm run yig
//
// Natija (commit qilinadi — sayt Vercel'da build'siz, statik deploy qilinadi):
//   laboratoriya/engine/uch.min.js    — yig‘ilgan modul (mashq.js dinamik import qiladi)
//   laboratoriya/engine/uch.min.json  — manifest: manba fayllar xeshi (tests/laboratoriya/yigish.test.mjs
//                                       yig‘ilgan fayl manbaga nisbatan eskirmaganini tekshiradi)
//
// Nega: sahifa avval `<script type="importmap">` bilan three'ni ulagan. importmap Safari 16.4+ da bor —
// iOS 15 (iPhone 7 dagi Safari va Chrome — ikkalasi ham WebKit) da `import 'three'` yiqilardi.
// Target safari14.1 (iOS 14.5+): optional chaining, ??, class maydonlari, private # va h.k. eski WebKit uchun
// pastga tushiriladi. safari13 so‘ralgan edi, lekin esbuild unda destructuring'ni tushira olmaydi (yig‘ish xatosi).
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const LAB = path.resolve(TOOLS, '..');
const ILDIZ = path.resolve(LAB, '..');
const ENGINE = path.join(LAB, 'engine');
const KIRISH = path.join(ENGINE, 'uch-kirish.js');
const CHIQISH = path.join(ENGINE, 'uch.min.js');
const MANIFEST = path.join(ENGINE, 'uch.min.json');
const THREE = path.join(LAB, 'vendor', 'three');

// Sahifa (mashq.js) bilan umumiy modullar yig‘ilmaydi: aks holda ularning ikkinchi nusxasi paydo bo‘ladi
// (masalan i18n.js dagi joriy til holati 3D da boshqa bo‘lib qoladi). Chiqish fayli engine/ da turgani uchun
// ularning nisbiy yo‘li ('./i18n.js', './elements/index.js') o‘zgarmay ishlaydi.
// simulator.js — sahifa (state.js) allaqachon yuklaydi; VR C maslahati (vr-maslahat.js) undagi tarmoq() dan foydalanadi.
const UMUMIY = (rel) => rel === 'i18n.js' || rel === 'ranglar.js' || rel === 'simulator.js' || rel.startsWith('elements/');

const plagin = {
  name: 'energyvibe',
  setup(b) {
    // 'three' va 'three/addons/*' — loyiha ichidagi vendor nusxaga (r160)
    b.onResolve({ filter: /^three(\/.*)?$/ }, (a) => {
      if (a.path === 'three') return { path: path.join(THREE, 'three.module.min.js') };
      const m = a.path.match(/^three\/addons\/(.+)$/);
      if (m) return { path: path.join(THREE, 'addons', m[1]) };
      return { errors: [{ text: `Noma’lum three yo‘li: ${a.path}` }] };
    });
    b.onResolve({ filter: /^\.\.?\// }, (a) => {
      const abs = path.resolve(a.resolveDir, a.path);
      const rel = path.relative(ENGINE, abs).split(path.sep).join('/');
      if (a.resolveDir === ENGINE && UMUMIY(rel)) return { path: a.path, external: true };
      return undefined; // oddiy yig‘ish
    });
  },
};

const xesh = (fayl) => createHash('sha256').update(readFileSync(fayl)).digest('hex');
const nisbiy = (fayl) => path.relative(ILDIZ, fayl).split(path.sep).join('/');

const natija = await build({
  absWorkingDir: ILDIZ,
  entryPoints: [KIRISH],
  outfile: CHIQISH,
  bundle: true,
  format: 'esm',
  minify: true,
  target: ['safari14.1'], // esbuild safari13/13.1/14 da destructuring'ni pastga tushira olmaydi; 14.1 — eng pasti (iOS 15 dan past)
  legalComments: 'none',
  banner: { js: '/* AVTOMATIK YIG‘ILGAN — qo‘lda tahrirlamang. Manba: laboratoriya/engine/uch-kirish.js; yig‘ish: laboratoriya/tools/yig.mjs. three.js r160 (MIT, (c) 2010-2023 three.js authors). */' },
  metafile: true,
  plugins: [plagin],
  logLevel: 'warning',
});

const manbalar = Object.keys(natija.metafile.inputs).map((f) => path.resolve(ILDIZ, f)).sort();
const manifest = {
  _izoh: 'yig.mjs avtomatik yozadi. Manba fayl o‘zgarsa — qayta yig‘ing (tests/laboratoriya/yigish.test.mjs shuni tekshiradi).',
  esbuild: natija.metafile ? (await import('esbuild')).version : null,
  target: 'safari14.1',
  chiqish: { fayl: nisbiy(CHIQISH), sha256: xesh(CHIQISH) },
  manbalar: Object.fromEntries(manbalar.map((f) => [nisbiy(f), xesh(f)])),
  tashqi: [...new Set(Object.values(natija.metafile.outputs).flatMap((o) => (o.imports || []).filter((i) => i.external).map((i) => i.path)))].sort(),
};
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
const hajm = readFileSync(CHIQISH).length;
console.log(`uch.min.js: ${(hajm / 1024).toFixed(1)} KB, ${manbalar.length} ta manba, tashqi: ${manifest.tashqi.join(', ')}`);
