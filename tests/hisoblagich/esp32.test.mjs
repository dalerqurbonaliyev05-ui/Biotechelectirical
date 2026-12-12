// ESP32 dasturining platformaga bog'liq bo'lmagan qismi (C++): kompyuterda yig'ib, ishga tushiriladi.
// g++ yo'q bo'lsa test o'tkazib yuboriladi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateReading } from '../../hisoblagich/engine/clean.js';

const root = fileURLToPath(new URL('../../hisoblagich-esp32/', import.meta.url));
let gpp = true;
try { execFileSync('g++', ['--version'], { stdio: 'ignore' }); } catch { gpp = false; }

test('ESP32: Modbus, vaqt, bufer, JSON va sozlash sahifasi (C++ host sinovi)', { skip: !gpp && 'g++ topilmadi' }, () => {
  const bin = join(mkdtempSync(join(tmpdir(), 'esp32-')), 'host_test');
  execFileSync('g++', ['-std=c++17', '-Wall', '-Wextra', '-Werror', '-I', join(root, 'lib/hisob'),
    join(root, 'test/host_test.cpp'), join(root, 'lib/hisob/pzem.cpp'), join(root, 'lib/hisob/paket.cpp'), join(root, 'lib/hisob/portal.cpp'), '-o', bin]);
  assert.match(execFileSync(bin, { encoding: 'utf8' }), /hammasi o'tdi/);
});

test('ESP32 yuboradigan JSON server tekshiruvidan o‘tadi', () => {
  // host_test.cpp dagi kutilgan satr bilan bir xil format
  const sent = JSON.parse('[{"ts":"2026-12-10T09:00:10Z","p_w":350.1,"v_v":230.4,"i_a":1.582,"f_hz":50.0}]');
  for (const r of sent) assert.equal(validateReading({ ...r, meterId: 'm1' }), null);
});
