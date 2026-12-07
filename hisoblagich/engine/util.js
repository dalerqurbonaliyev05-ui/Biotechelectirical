// Kichik sof yordamchi funksiyalar.

export const HOUR = 3600000;
export const DAY = 24 * HOUR;

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Median absolute deviation. */
export function mad(values, center = median(values)) {
  return values.length ? median(values.map((v) => Math.abs(v - center))) : null;
}

/** Theil–Sen qiyaligi: [x, y] juftliklar bo'yicha medianli og'ish (chetga chiqishlarga chidamli). */
export function theilSen(points) {
  const slopes = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const dx = points[j][0] - points[i][0];
      if (dx !== 0) slopes.push((points[j][1] - points[i][1]) / dx);
    }
  }
  return slopes.length ? median(slopes) : 0;
}

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const round = (x, digits = 2) => (x == null ? null : Math.round(x * 10 ** digits) / 10 ** digits);

/** Mahalliy (UTC+offset) sutka raqami. */
export const localDay = (ms, tzOffsetMin) => Math.floor((ms + tzOffsetMin * 60000) / DAY);
/** Mahalliy soat 0…23. */
export const localHour = (ms, tzOffsetMin) => Math.floor((((ms + tzOffsetMin * 60000) % DAY) + DAY) % DAY / HOUR);

export const iso = (ms) => new Date(ms).toISOString();
