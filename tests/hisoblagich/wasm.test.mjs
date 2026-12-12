// Rust → WASM yadrosi JS dvigateli bilan bir xil natija berishini tekshiradi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadWasm } from '../../hisoblagich/engine/wasm.js';
import { detectSteps } from '../../hisoblagich/engine/events.js';
import { median, mad } from '../../hisoblagich/engine/util.js';
import { cleanReadings } from '../../hisoblagich/engine/clean.js';
import { simulate } from '../../hisoblagich/sim/simulator.js';
import { START, HOUR } from './_yordam.mjs';

const wasm = await loadWasm(readFileSync(new URL('../../hisoblagich/engine/dvigatel.wasm', import.meta.url)));

function samplesFor(options) {
  const { readings } = simulate(options);
  return cleanReadings(readings).samples;
}

test('WASM: median va MAD JS bilan bir xil', () => {
  for (const xs of [[1], [3, 1, 2], [4, 1, 2, 3], [10, 11, 9, 10, 1000], [0.1, -5, 7.25, 7.25]]) {
    assert.equal(wasm.median(xs), median(xs));
    assert.equal(wasm.mad(xs), mad(xs));
  }
  assert.equal(wasm.median([]), null);
});

test('WASM: sakrashlar JS bilan aynan bir xil (bir sutkalik uy, 5 s)', () => {
  const samples = samplesFor({ startMs: START, endMs: START + 24 * HOUR, intervalS: 5, seed: 7 });
  const js = detectSteps(samples);
  const rs = wasm.detectSteps(samples);
  assert.ok(js.length > 40, `sakrashlar kam: ${js.length}`);
  assert.deepEqual(rs, js);
});

test('WASM: nosozlik inyektsiyasi va 1 s interval bilan ham bir xil', () => {
  const samples = samplesFor({
    startMs: START, endMs: START + 3 * HOUR, intervalS: 1, seed: 3,
    faults: [{ device: 'fridge', type: 'startup_creep', from: START, severity: 1 }],
  });
  assert.deepEqual(wasm.detectSteps(samples), detectSteps(samples));
});
