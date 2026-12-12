// 1-bosqich: tekshirish, dublikatlarni olib tashlash, vaqt bo'yicha tartiblash, interval va bo'shliqlar.
import { CONFIG } from './config.js';
import { median } from './util.js';

const OPTIONAL = [
  ['v_v', 0, (c) => c.input.maxVoltageV],
  ['i_a', 0, (c) => c.input.maxCurrentA],
  ['f_hz', (c) => c.input.minFreqHz, (c) => c.input.maxFreqHz],
  ['e_kwh', 0, () => Number.MAX_SAFE_INTEGER],
  ['q_var', (c) => -c.input.maxPowerW, (c) => c.input.maxPowerW],
  ['pf', 0, () => 1],
];

/** Bitta o'qishni tekshiradi. Xato bo'lsa sababini (o'zbekcha) qaytaradi, aks holda null. */
export function validateReading(r, { now = null, config = CONFIG } = {}) {
  if (!r || typeof r !== 'object') return 'o‘qish obyekt emas';
  if (typeof r.meterId !== 'string' || !r.meterId) return 'meterId yo‘q';
  // Vaqt zonasiz satr serverda boshqacha talqin qilinadi, shuning uchun 'Z' yoki +hh:mm majburiy.
  if (typeof r.ts !== 'string' || !/(Z|[+-]\d{2}:?\d{2})$/.test(r.ts)) return 'ts ISO 8601 (UTC) bo‘lishi kerak';
  const ms = Date.parse(r.ts);
  if (Number.isNaN(ms)) return 'ts noto‘g‘ri';
  if (now != null && ms > now + config.input.futureToleranceS * 1000) return 'ts kelajakda';
  if (typeof r.p_w !== 'number' || !Number.isFinite(r.p_w)) return 'p_w son emas';
  if (r.p_w < 0) return 'p_w manfiy';
  if (r.p_w > config.input.maxPowerW) return 'p_w chegaradan katta';
  for (const [field, lo, hi] of OPTIONAL) {
    const x = r[field];
    if (x === undefined || x === null) continue;
    const min = typeof lo === 'function' ? lo(config) : lo;
    if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > hi(config)) return `${field} noto‘g‘ri`;
  }
  return null;
}

/**
 * @returns {{ samples: object[], rejected: {index:number, reason:string}[], duplicates: number }}
 * samples — vaqt bo'yicha tartiblangan; (meterId, deviceId, ts) takrorlari bitta.
 */
export function cleanReadings(readings, options = {}) {
  const seen = new Map();
  const rejected = [];
  let duplicates = 0;
  for (let index = 0; index < readings.length; index++) {
    const r = readings[index];
    const reason = validateReading(r, options);
    if (reason) {
      rejected.push({ index, reason });
      continue;
    }
    const ms = Date.parse(r.ts);
    const key = `${r.meterId}|${r.deviceId ?? ''}|${ms}`;
    const sample = {
      meterId: r.meterId, deviceId: r.deviceId ?? null, ms,
      p: r.p_w, v: r.v_v ?? null, f: r.f_hz ?? null, pf: r.pf ?? null,
    };
    const prev = seen.get(key);
    if (prev) {
      duplicates++;
      // Natija kelish tartibiga bog'liq bo'lmasin: kattaroq qiymat tanlanadi.
      if (sample.p < prev.p || (sample.p === prev.p && (sample.v ?? 0) <= (prev.v ?? 0))) continue;
    }
    seen.set(key, sample);
  }
  const samples = [...seen.values()].sort((a, b) => a.ms - b.ms || String(a.deviceId).localeCompare(String(b.deviceId)));
  return { samples, rejected, duplicates };
}

/** Namuna olish intervali (s): ketma-ket farqlar medianasi. */
export function detectInterval(samples) {
  const diffs = [];
  for (let i = 1; i < samples.length && diffs.length < 5000; i++) {
    const d = (samples[i].ms - samples[i - 1].ms) / 1000;
    if (d > 0) diffs.push(d);
  }
  return median(diffs);
}

export function gapThresholdS(intervalS, config = CONFIG) {
  return Math.max(config.quality.minGapS, (intervalS ?? 1) * config.quality.gapFactor);
}

/** Ma'lumot sifati: intervalga qarab dvigatel nimaga qodir. */
export function describeQuality(intervalS, config = CONFIG) {
  const q = config.quality;
  if (intervalS == null) {
    return { tier: 'none', label: 'Ma’lumot yo‘q', explain: 'Tahlil uchun o‘qishlar yetarli emas.', nilm: false, deviceStats: false, startFeatures: false };
  }
  const text = intervalS >= 60 ? `${Math.round(intervalS / 60)} min` : `${Math.round(intervalS)} s`;
  if (intervalS <= q.fullMaxS) {
    return {
      tier: 'high', label: `${text}: yuqori aniqlik`,
      explain: intervalS <= q.startFeaturesMaxS
        ? 'Qurilmalar, ularning sikllari va ishga tushish cho‘qqisi ko‘rinadi.'
        : 'Qurilmalar va sikllar ko‘rinadi; ishga tushish cho‘qqisi uchun 1–2 s kerak.',
      nilm: true, deviceStats: true, startFeatures: intervalS <= q.startFeaturesMaxS,
    };
  }
  if (intervalS <= q.nilmMaxS) {
    return {
      tier: 'medium', label: `${text}: o‘rtacha aniqlik`,
      explain: 'Qisqa sikllar o‘tkazib yuborilishi mumkin: faqat uzoq ishlash va tarmoq qoidalari ishlaydi.',
      nilm: true, deviceStats: false, startFeatures: false,
    };
  }
  return {
    tier: 'limited', label: `${text}: cheklangan`,
    explain: 'Bunday kam o‘qishda kompressor sikllari va qurilmalarni ajratib bo‘lmaydi. Faqat sutkalik sarf profili tekshiriladi.',
    nilm: false, deviceStats: false, startFeatures: false,
  };
}
