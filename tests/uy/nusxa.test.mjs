// lab-v1 nusxasi va sxemalar: uy/vendor/lab-v1 dagi o‘zgartirilmagan fayllar lab-v1 bilan bayt-bayt bir xil,
// o‘zgartirilganlari UY-PATCH izohli; uy/schemes — lab-v1 sxemalarining aniq nusxasi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { farqlar, manbaRef } from '../../scripts/sync-lab-schemes.mjs';

const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NUSXA = path.join(ILDIZ, 'uy/vendor/lab-v1');
const meta = JSON.parse(readFileSync(path.join(NUSXA, 'nusxa.json'), 'utf8'));
const labFayl = (rel) => execFileSync('git', ['show', `${manbaRef()}:laboratoriya/${rel}`], { cwd: ILDIZ, maxBuffer: 64 << 20 });
const hammasi = (d, p = '') => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? hammasi(path.join(d, f), `${p}${f}/`) : [`${p}${f}`]));

test('nusxa: manba commit lab-v1 bilan bir xil, fayllar ro‘yxati to‘liq', () => {
  assert.equal(meta.manba.commit, '113313467adf3db91b2d3fc07000e50014eb1f75');
  const bor = hammasi(NUSXA).filter((f) => !['nusxa.json', 'README.md'].includes(f)).sort();
  assert.deepEqual(bor, [...meta.fayllar].sort());
});

test('nusxa: o‘zgartirilmagan fayllar lab-v1 bilan bayt-bayt bir xil; o‘zgartirilganlari UY-PATCH izohli', () => {
  for (const f of meta.fayllar) {
    const uy = readFileSync(path.join(NUSXA, f));
    if (meta.ozgartirilgan.includes(f)) {
      assert.ok(!uy.equals(labFayl(f)), `${f}: o‘zgartirilgan deb yozilgan, lekin lab-v1 bilan bir xil`);
      assert.ok(uy.toString().includes('UY-PATCH'), `${f}: UY-PATCH izohi yo‘q`);
    } else assert.ok(uy.equals(labFayl(f)), `${f}: lab-v1 dan farq qiladi (nusxa.json "ozgartirilgan" ga yozing va UY-PATCH izohi qo‘ying)`);
  }
});

test('sxemalar: uy/schemes — lab-v1 sxemalarining aniq nusxasi (scripts/sync-lab-schemes.mjs)', () => {
  assert.deepEqual(farqlar(), []);
});
