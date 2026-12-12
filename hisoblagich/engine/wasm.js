// Rust yadrosi (hisoblagich-rust/ → dvigatel.wasm) uchun yuklovchi. Brauzer, Cloudflare Worker va Node'da ishlaydi.
// JS dvigateli asosiy bo'lib qoladi; WASM — o'sha hisobning tezroq nusxasi, natijalar testda solishtiriladi
// (tests/hisoblagich/wasm.test.mjs).
import { CONFIG } from './config.js';

const STEP_FIELDS = 8;
const nanToNull = (x) => (Number.isNaN(x) ? null : x);

/**
 * @param {BufferSource | WebAssembly.Module} source — .wasm baytlari yoki tayyor modul
 * @returns {Promise<{detectSteps: Function, median: Function, mad: Function}>}
 */
export async function loadWasm(source) {
  const instance = source instanceof WebAssembly.Module
    ? await WebAssembly.instantiate(source, {})
    : (await WebAssembly.instantiate(source, {})).instance;
  const x = instance.exports;
  const f64 = () => new Float64Array(x.memory.buffer); // xotira o'sganda buffer almashadi

  // Bir chaqiruvda ajratib, oxirida qaytarib beradi.
  function withBuffers(sizes, work) {
    const ptrs = sizes.map((n) => x.hm_alloc(n));
    try {
      return work(ptrs);
    } finally {
      ptrs.forEach((p, k) => x.hm_free(p, sizes[k]));
    }
  }

  function vector(values, work) {
    return withBuffers([values.length], ([p]) => {
      f64().set(values, p / 8);
      return work(p, values.length);
    });
  }

  /** JS `detectSteps(samples, config)` bilan bir xil natija. */
  function detectSteps(samples, config = CONFIG) {
    const e = config.edges;
    const n = samples.length;
    const maxSteps = Math.max(16, n >> 1);
    return withBuffers([n * 3, 6, maxSteps * STEP_FIELDS], ([inP, cfgP, outP]) => {
      const mem = f64();
      const input = mem.subarray(inP / 8, inP / 8 + n * 3);
      samples.forEach((s, i) => {
        input[3 * i] = s.ms;
        input[3 * i + 1] = s.p;
        input[3 * i + 2] = s.v ?? NaN;
      });
      mem.set([e.stepW, e.stepRel, e.settleSamples, e.settleRel, e.settleAbsW, e.maxTransientS], cfgP / 8);
      const count = Math.min(x.hm_detect_steps(inP, n, cfgP, outP, maxSteps), maxSteps);
      const out = f64().subarray(outP / 8, outP / 8 + count * STEP_FIELDS);
      const steps = [];
      for (let k = 0; k < count; k++) {
        const r = out.subarray(k * STEP_FIELDS, (k + 1) * STEP_FIELDS);
        steps.push({
          ms: r[0], delta: r[1], before: r[2], after: r[3], peakW: r[4], startS: r[5],
          vBefore: nanToNull(r[6]), vAfter: nanToNull(r[7]),
        });
      }
      return steps;
    });
  }

  return {
    detectSteps,
    median: (values) => (values.length ? vector(values, (p, n) => x.hm_median(p, n)) : null),
    mad: (values) => (values.length ? vector(values, (p, n) => x.hm_mad(p, n)) : null),
  };
}
