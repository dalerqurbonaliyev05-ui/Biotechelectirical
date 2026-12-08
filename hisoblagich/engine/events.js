// 2-bosqich: quvvatdagi pog'onali sakrashlarni topish (edge detection).
// Ishga tushish cho'qqisi (peak) va barqaror daraja (level) alohida ajratiladi.
import { CONFIG } from './config.js';
import { median } from './util.js';

function settledAt(samples, from, config) {
  const { settleSamples, settleRel, settleAbsW, maxTransientS } = config.edges;
  let j = from;
  for (; j + settleSamples <= samples.length; j++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = j; k < j + settleSamples; k++) {
      if (samples[k].p < lo) lo = samples[k].p;
      if (samples[k].p > hi) hi = samples[k].p;
    }
    if (hi - lo <= Math.max(settleAbsW, settleRel * lo)) return j;
    if ((samples[j].ms - samples[from].ms) / 1000 >= maxTransientS) return j;
  }
  return null; // ma'lumot oxiri: sakrash hali tasdiqlanmagan
}

/**
 * Bo'shliqsiz ketma-ket bo'lak ichidagi sakrashlar.
 * @returns {{ms:number, delta:number, before:number, after:number, peakW:number, startS:number, vBefore:number|null, vAfter:number|null}[]}
 */
export function detectSteps(samples, config = CONFIG) {
  const { stepW, stepRel, settleSamples } = config.edges;
  const steps = [];
  if (samples.length < settleSamples + 1) return steps;
  let level = samples[0].p;
  let i = 1;
  while (i < samples.length) {
    const threshold = Math.max(stepW, stepRel * level);
    if (Math.abs(samples[i].p - level) < threshold) {
      level += 0.2 * (samples[i].p - level); // shovqinni silliqlash
      i++;
      continue;
    }
    const j = settledAt(samples, i, config);
    if (j == null) break;
    const settled = samples.slice(j, j + settleSamples);
    const after = median(settled.map((s) => s.p));
    const delta = after - level;
    if (Math.abs(delta) >= threshold) {
      let peak = after;
      for (let k = i; k < j; k++) if (samples[k].p > peak) peak = samples[k].p;
      const volts = settled.map((s) => s.v).filter((v) => v != null);
      steps.push({
        ms: samples[i].ms,
        delta,
        before: level,
        after,
        peakW: delta > 0 ? Math.max(delta, peak - level) : 0,
        startS: (samples[j].ms - samples[i].ms) / 1000,
        vBefore: samples[i - 1].v,
        vAfter: volts.length ? median(volts) : null,
      });
      level = after;
    }
    i = Math.max(j, i + 1);
  }
  return steps;
}
