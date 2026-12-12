// uy/build eskirmaganmi: manifestdagi manbalar va chiqish fayllari xeshi hozirgi fayllar bilan bir xil.
// Manba o‘zgarsa: cd uy/tools && npm ci && npm run yig — va natijani commit qiling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUILD = path.join(ILDIZ, 'uy/build');
const m = JSON.parse(readFileSync(path.join(BUILD, 'manifest.json'), 'utf8'));
const xesh = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

test('uy/build: manbalar o‘zgarmagan, chiqishlar manifestdagidek (yig‘ilgan fayllar eskirmagan)', () => {
  const eski = Object.entries(m.manbalar).filter(([f, h]) => xesh(path.join(ILDIZ, f)) !== h).map(([f]) => f);
  assert.deepEqual(eski, [], `qayta yig‘ing (cd uy/tools && npm run yig): ${eski.join(', ')}`);
  assert.deepEqual(readdirSync(BUILD).filter((f) => f.endsWith('.js')).sort(), Object.keys(m.chiqishlar).sort());
  for (const [f, o] of Object.entries(m.chiqishlar)) assert.equal(xesh(path.join(BUILD, f)), o.sha256, f);
});

test('uy/build: laboratoriyadan hech narsa yig‘ilmagan; GSAP faqat alohida chunk da (main.js da emas)', () => {
  const f = Object.keys(m.manbalar);
  assert.ok(!f.some((x) => x.startsWith('laboratoriya/')), 'laboratoriya fayli yig‘ilgan');
  for (const k of ['uy/src/main.js', 'uy/src/xona-yuklash.js', 'uy/src/animatsiya.js', 'uy/vendor/lab-v1/engine/vr.js']) assert.ok(f.includes(k), k);
  assert.ok(f.some((x) => x.includes('/gsap/')), 'gsap yig‘ilgan');
  assert.equal(m.chiqishlar['main.js'].gsap, false, 'GSAP main.js ichida — dinamik import buzilgan');
  assert.ok(Object.values(m.chiqishlar).some((o) => o.gsap), 'GSAP chunk yo‘q');
  assert.equal(m.target, 'safari14.1');
});

test('uy/index.html: importmap yo‘q (iOS 15), build/main.js; laboratoriya fayllariga murojaat yo‘q', () => {
  const h = readFileSync(path.join(ILDIZ, 'uy/index.html'), 'utf8');
  assert.ok(!/importmap/.test(h));
  assert.ok(/<script type="module" src="build\/main\.js"><\/script>/.test(h));
  assert.ok(!/laboratoriya\//.test(h));
});
