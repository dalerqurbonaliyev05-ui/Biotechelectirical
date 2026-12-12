// «Uy» kodini BITTA ES-modul faylga yig‘ish (three.js va lab-v1 nusxasi bilan):
//   cd uy/tools && npm ci && npm run yig
// Natija (commit qilinadi — sayt build'siz deploy qilinadi): uy/build/ (kirish fayllari main.js, yurish-testi.js va
// umumiy/dinamik chunk'lar — GSAP alohida chunk, faqat kerak bo‘lganda yuklanadi) va manifest uy/build/manifest.json
// (tests/uy/yigish.test.mjs manba o‘zgarsa yig‘ilgan fayl eskirganini aniqlaydi).
// importmap yo‘q (iOS 15), target safari14.1 — laboratoriya bilan bir xil sabab. Laboratoriyadan import YO‘Q:
// 'three' va barcha engine fayllari — uy/vendor/lab-v1 nusxasidan.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const UY = path.resolve(TOOLS, '..');
const ILDIZ = path.resolve(UY, '..');
const THREE = path.join(UY, 'vendor', 'lab-v1', 'vendor', 'three');
const KIRISHLAR = { main: path.join(UY, 'src', 'main.js') };
if (existsSync(path.join(UY, 'src', 'yurish-testi.js'))) KIRISHLAR['yurish-testi'] = path.join(UY, 'src', 'yurish-testi.js');
const CHIQISH = path.join(UY, 'build');
const MANIFEST = path.join(CHIQISH, 'manifest.json');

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

rmSync(CHIQISH, { recursive: true, force: true });
const natija = await build({
  absWorkingDir: ILDIZ,
  entryPoints: KIRISHLAR,
  outdir: CHIQISH,
  splitting: true,
  chunkNames: 'chunk-[hash]',
  entryNames: '[name]',
  nodePaths: [path.join(TOOLS, 'node_modules')], // gsap — uy/tools/node_modules dan
  bundle: true,
  format: 'esm',
  minify: !process.env.UY_DEBUG,
  target: ['safari14.1'],
  legalComments: 'none',
  banner: { js: '/* AVTOMATIK YIG‘ILGAN — qo‘lda tahrirlamang. Manba: uy/src + uy/vendor/lab-v1; yig‘ish: uy/tools/yig.mjs. three.js r160 (MIT, (c) 2010-2023 three.js authors); GSAP (standard no-charge license, gsap.com/standard-license). */' },
  metafile: true,
  plugins: [plagin],
  logLevel: 'warning',
});

const manbalar = Object.keys(natija.metafile.inputs).map((f) => path.resolve(ILDIZ, f)).sort();
if (manbalar.some((f) => nisbiy(f).startsWith('laboratoriya/'))) throw new Error('laboratoriya fayli yig‘ilgan faylga tushdi');
const chiqishlar = readdirSync(CHIQISH).filter((f) => f.endsWith('.js')).sort();
const manifest = {
  _izoh: 'yig.mjs avtomatik yozadi. Manba fayl o‘zgarsa — qayta yig‘ing (tests/uy/yigish.test.mjs shuni tekshiradi).',
  esbuild: (await import('esbuild')).version,
  gsap: JSON.parse(readFileSync(path.join(TOOLS, 'node_modules', 'gsap', 'package.json'), 'utf8')).version,
  target: 'safari14.1',
  chiqishlar: Object.fromEntries(chiqishlar.map((f) => { const p = path.join(CHIQISH, f); return [f, { sha256: xesh(p), kb: +(readFileSync(p).length / 1024).toFixed(1), gsap: Object.keys(natija.metafile.outputs[nisbiy(p)]?.inputs || {}).some((i) => i.includes('/gsap/')) }]; })),
  manbalar: Object.fromEntries(manbalar.map((f) => [nisbiy(f), xesh(f)])),
};
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`uy/build: ${chiqishlar.map((f) => `${f} ${manifest.chiqishlar[f].kb} KB${manifest.chiqishlar[f].gsap ? ' (gsap)' : ''}`).join(', ')}; ${manbalar.length} ta manba`);
