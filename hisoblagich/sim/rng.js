// Seed'li tasodif: Math.random ishlatilmaydi, shuning uchun har bir natija takrorlanadi.

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mix(a) {
  let t = (a + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** mulberry32 oqimi: [0, 1). */
export function rng(seed, stream = '') {
  let state = hashString(`${seed}|${stream}`);
  return () => {
    const x = mix(state);
    state = (state + 0x6d2b79f5) | 0;
    return x;
  };
}

const cache = new Map();

/** Holatsiz tasodif: (nom, k) → [0, 1). Istalgan vaqtga to'g'ridan-to'g'ri kirish uchun. */
export function hashUnit(name, k) {
  let h = cache.get(name);
  if (h === undefined) cache.set(name, (h = hashString(name)));
  return mix((h ^ Math.imul(k | 0, 2654435761)) | 0);
}
