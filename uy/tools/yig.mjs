// «Uy» kodini BITTA ES-modul faylga yig‘ish (three.js va lab-v1 nusxasi bilan):
//   cd uy/tools && npm ci && npm run yig
// Natija (commit qilinadi — sayt build'siz deploy qilinadi): uy/uy.min.js va manifest uy/uy.min.json
// (tests/uy/yigish.test.mjs manba o‘zgarsa yig‘ilgan fayl eskirganini aniqlaydi).
// importmap yo‘q (iOS 15), target safari14.1 — laboratoriya bilan bir xil sabab. Laboratoriyadan import YO‘Q:
// 'three' va barcha engine fayllari — uy/vendor/lab-v1 nusxasidan.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const UY = path.resolve(TOOLS, '..');
const ILDIZ = path.resolve(UY, '..');
const THREE = path.join(UY, 'vendor', 'lab-v1', 'vendor', 'three');
const KIRISH = path.join(UY, 'src', 'main.js');
const CHIQISH = path.join(UY, 'uy.min.js');
const MANIFEST = path.join(UY, 'uy.min.json');

const plagin = {
  name: 'uy',
  setup(b) {
    b.onResolve({ filter: /^three(\/.*)?$/ }, (a) => {
      if (a.path === 'three') return { path: path.join(THREE, 'three.module.min.js') };
      const m = a.path.match(/^three\/addons\/(.+)$/);
      if (m) return { path: path.join(THREE, 'addons', m[1]) };
      return { errors: [{ text: `Noma’lum three yo‘li: ${a.path}` }] };
    });
    // Himoya: laboratoriya papkasidan import qilinmasin (lab-v1 muzlatilgan, uy faqat nusxadan foydalanadi)
    b.onResolve({ filter: /laboratoriya\// }, (a) => ({ errors: [{ text: `laboratoriyadan import taqiqlangan: ${a.path} (${a.importer})` }] }));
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
  minify: !process.env.UY_DEBUG,
  target: ['safari14.1'],
  legalComments: 'none',
  banner: { js: '/* AVTOMATIK YIG‘ILGAN — qo‘lda tahrirlamang. Manba: uy/src/main.js + uy/vendor/lab-v1; yig‘ish: uy/tools/yig.mjs. three.js r160 (MIT, (c) 2010-2023 three.js authors). */' },
  metafile: true,
  plugins: [plagin],
  logLevel: 'warning',
});

const manbalar = Object.keys(natija.metafile.inputs).map((f) => path.resolve(ILDIZ, f)).sort();
if (manbalar.some((f) => nisbiy(f).startsWith('laboratoriya/'))) throw new Error('laboratoriya fayli yig‘ilgan faylga tushdi');
const manifest = {
  _izoh: 'yig.mjs avtomatik yozadi. Manba fayl o‘zgarsa — qayta yig‘ing (tests/uy/yigish.test.mjs shuni tekshiradi).',
  esbuild: (await import('esbuild')).version,
  target: 'safari14.1',
  chiqish: { fayl: nisbiy(CHIQISH), sha256: xesh(CHIQISH) },
  manbalar: Object.fromEntries(manbalar.map((f) => [nisbiy(f), xesh(f)])),
};
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`uy.min.js: ${(readFileSync(CHIQISH).length / 1024).toFixed(1)} KB, ${manbalar.length} ta manba`);
