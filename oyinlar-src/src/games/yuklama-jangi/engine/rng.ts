// Seed li, deterministik tasodifiy sonlar. Holat saqlanmaydi: har bir tasodifiy oqim
// (seed + kontekst) dan qayta hosil qilinadi, shuning uchun o'yin holati oddiy JSON bo'lib qoladi.

/** Matn -> 32 bitli son (cyrb53 ning 32 bitli varianti). */
export function hash32(str: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

export type Rng = () => number;

/** mulberry32: [0,1) oralig'ida tekis taqsimlangan son beradi. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed va kontekst (raund, birlik id va h.k.) dan mustaqil oqim. */
export function streamFor(seed: string, ...ctx: (string | number)[]): Rng {
  return mulberry32(hash32([seed, ...ctx].join("|")));
}

/** Standart normal (Box–Muller). */
export function gauss(r: Rng): number {
  let u = 0;
  while (u === 0) u = r();
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function shuffled<T>(arr: readonly T[], r: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
