// uy/uy.min.js eskirmaganmi: manifestdagi har manba fayl xeshi hozirgi fayl bilan bir xil va chiqish fayli manifestdagidek.
// Manba o‘zgarsa: cd uy/tools && npm ci && npm run yig — va natijani commit qiling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const m = JSON.parse(readFileSync(path.join(ILDIZ, 'uy/uy.min.json'), 'utf8'));
const xesh = (f) => createHash('sha256').update(readFileSync(path.join(ILDIZ, f))).digest('hex');

test('uy.min.js: manbalar o‘zgarmagan (yig‘ilgan fayl eskirmagan)', () => {
  const eski = Object.entries(m.manbalar).filter(([f, h]) => xesh(f) !== h).map(([f]) => f);
  assert.deepEqual(eski, [], `qayta yig‘ing (cd uy/tools && npm run yig): ${eski.join(', ')}`);
  assert.equal(xesh(m.chiqish.fayl), m.chiqish.sha256, 'uy.min.js manifestdagi bilan mos emas');
});

test('uy.min.js: laboratoriyadan hech narsa yig‘ilmagan, uy manbalari va lab-v1 nusxasi bor', () => {
  const f = Object.keys(m.manbalar);
  assert.ok(!f.some((x) => x.startsWith('laboratoriya/')), 'laboratoriya fayli yig‘ilgan');
  for (const k of ['uy/src/main.js', 'uy/src/xona-yuklash.js', 'uy/src/progress.js', 'uy/vendor/lab-v1/engine/vr.js', 'uy/vendor/lab-v1/engine/view3d.js']) assert.ok(f.includes(k), k);
  assert.equal(m.target, 'safari14.1');
});

test('uy/index.html: importmap yo‘q (iOS 15), faqat uy.min.js va nusxa/uy uslublari', () => {
  const h = readFileSync(path.join(ILDIZ, 'uy/index.html'), 'utf8');
  assert.ok(!/importmap/.test(h));
  assert.ok(/<script type="module" src="uy\.min\.js"><\/script>/.test(h));
  assert.ok(!/laboratoriya\//.test(h), 'uy sahifasi laboratoriya fayllariga murojaat qilmaydi');
});
