// "Yuklama Jangi" — barcha sozlanadigan raqamlar shu yerda. Boshqa joyda raqam yozilmaydi.
// Narxlar nisbiy (pul birligi, PB). Kalibrlash natijalari: docs/YUKLAMA_JANGI_RULES.md
// buyPrice: kalibrlashda −25% (oldin IES 4500, PGU 4000, GTU 2200, GES 3400, Quyosh 3200, Shamol 3500, BESS 3800, AES 14000).
import type { Round, UnitKind, UnitSpec } from "./types";

export const UNITS: Record<UnitKind, UnitSpec> = {
  ies: {
    kind: "ies", label: "IES (eski bug' turbinali)", short: "IES", cls: "thermal",
    cap: 40, minFrac: 0.6, mc: 6, startCost: 400, minUp: 12, ramp: 10, maxWindows: 1,
    buyPrice: 3400, fixed: 120,
    blurb: "Eski bug' turbinali stansiya: sekin, minimal yuklanishi baland (60%), ishga tushirish qimmat. Bitta uzoq oyna — baza.",
  },
  pgu: {
    kind: "pgu", label: "PGU (zamonaviy parogaz)", short: "PGU", cls: "thermal",
    cap: 30, minFrac: 0.4, mc: 4, startCost: 200, minUp: 6, ramp: 15, maxWindows: 2,
    buyPrice: 3000, fixed: 80,
    blurb: "Zamonaviy parogaz: arzon, tez-tez ishlaydi. Ikki oyna — yarim-pik.",
  },
  gtu: {
    kind: "gtu", label: "GTU (gaz turbina, pik)", short: "GTU", cls: "thermal",
    cap: 20, minFrac: 0.2, mc: 9, startCost: 50, minUp: 1, ramp: 20, maxWindows: 3,
    buyPrice: 1650, fixed: 30,
    blurb: "Tez va moslashuvchan, lekin qimmat yoqilg'i. Pik va zaxira uchun.",
  },
  ges: {
    kind: "ges", label: "GES (gidroelektrostansiya)", short: "GES", cls: "hydro",
    cap: 30, minFrac: 0, mc: 1, startCost: 0, minUp: 1, ramp: 30, maxWindows: 4,
    buyPrice: 2550, fixed: 40, hydroHours: 8,
    blurb: "Arzon va juda tez, lekin kunlik suv zahirasi cheklangan: uni eng kerakli soatlarga sarflang.",
  },
  sun: {
    kind: "sun", label: "Quyosh stansiyasi", short: "Quyosh", cls: "renewable",
    cap: 30, minFrac: 0, mc: 0, startCost: 0, minUp: 1, ramp: 30, maxWindows: 2,
    buyPrice: 2400, fixed: 40,
    blurb: "Yoqilg'isiz, lekin faqat kunduzi va ob-havoga bog'liq. Oyna — ixtiyoriy qirqish (o'chirish) oynasi.",
  },
  wind: {
    kind: "wind", label: "Shamol stansiyasi", short: "Shamol", cls: "renewable",
    cap: 30, minFrac: 0, mc: 0, startCost: 0, minUp: 1, ramp: 30, maxWindows: 2,
    buyPrice: 2630, fixed: 45,
    blurb: "Yoqilg'isiz, tasodifiy profil, prognoz xatosi katta. Oyna — ixtiyoriy qirqish oynasi.",
  },
  bess: {
    kind: "bess", label: "Akkumulyator (BESS)", short: "BESS", cls: "storage",
    cap: 20, minFrac: 0, mc: 2, startCost: 0, minUp: 1, ramp: 20, maxWindows: 2,
    buyPrice: 2850, fixed: 40, energyMWh: 80,
    blurb: "Arzon paytda zaryadlanadi, qimmat paytda beradi. Aylanma samaradorlik 85%. Zaryad va razryad oynalari alohida.",
  },
  aes: {
    kind: "aes", label: "AES (atom stansiya)", short: "AES", cls: "thermal",
    cap: 60, minFrac: 0.8, mc: 1, startCost: 1500, minUp: 24, ramp: 5, maxWindows: 1,
    buyPrice: 10500, fixed: 400,
    blurb: "Juda arzon, lekin bir kunlik uzluksiz ish (24 soat) va yuqori minimum (80%). Faqat katta tizimga mos.",
  },
};

export const UNIT_ORDER: UnitKind[] = ["ies", "pgu", "gtu", "ges", "sun", "wind", "bess", "aes"];

export const START_UNITS: UnitKind[] = ["ies", "gtu", "sun"];

export const RULES = {
  startCapital: 8000,
  priceCap: 12, // talab qoplanmaganda narx
  voll: 40, // ENS jarimasi, PB / MVt·soat (ishtirokchilar o'rtasida teng bo'linadi)
  surplusPenalty: 4, // ortiqcha (qirqib bo'lmaydigan) energiya, PB / MVt·soat
  collapseShare: 0.1, // ENS > kunlik energiyaning 10% -> "tizim qulashi"
  collapseOn: true,
  collapseProfitFactor: 0.5,
  demandSigma: 0.03,
  demandAr: 0.8,
  sunCloudSigma: 0.18,
  sunCloudMean: -0.04,
  windSigma: 0.2,
  forecastBandZ: 1.64,
  outageProb: 0.17,
  outageMin: 3,
  outageMax: 6,
  n1Hour: 18,
  n1Dur: 4,
  roundEff: 0.85,
  bessInitSoc: 0,
  offerCount: (n: number) => 3 + n, // 2 firma -> 5
  priceJitter: 0.1,
  aesFromRound: 3,
  offerWeights: { ies: 1.0, pgu: 2.0, gtu: 1.6, ges: 1.0, sun: 1.1, wind: 1.0, bess: 1.2, aes: 0.35 } as Record<UnitKind, number>,
  maxActionsPerFirm: 60,
  /** Talab shu firmalar soniga ko'paytiriladi: n / 2 */
  demandPerFirm: 0.5,
  draftSeconds: 60,
  planSeconds: 240,
};

export const WINTER = [0.62, 0.58, 0.56, 0.55, 0.56, 0.62, 0.74, 0.86, 0.9, 0.88, 0.85, 0.84, 0.82, 0.8, 0.8, 0.82, 0.88, 0.96, 1.0, 1.0, 0.96, 0.88, 0.76, 0.67];
export const SUMMER = [0.7, 0.66, 0.63, 0.61, 0.6, 0.62, 0.68, 0.76, 0.84, 0.9, 0.94, 0.97, 0.99, 1.0, 1.0, 0.99, 0.97, 0.94, 0.92, 0.93, 0.92, 0.87, 0.8, 0.74];
export const BLEND_FACTOR = 0.85;

export const ROUNDS: Round[] = [
  { name: "Bahor", season: "spring", peak: 110, shape: "blend", solarPeak: 0.8, sunrise: 6, sunset: 19, wind: 0.35, hydro: 1.0, note: "Mo'tadil kun. Tungi vodiy chuqur, kunduzi quyosh ko'p." },
  { name: "Yoz", season: "summer", peak: 130, shape: "summer", solarPeak: 0.95, sunrise: 5, sunset: 20, wind: 0.25, hydro: 1.3, note: "GES suvi ko'p. Kunduzi quyosh to'liq, kechqurun cho'qqi." },
  { name: "Kuz", season: "autumn", peak: 120, shape: "blend", solarPeak: 0.65, sunrise: 6, sunset: 18, wind: 0.4, hydro: 0.9, note: "Quyosh kuchsizroq, shamol kuchliroq." },
  { name: "Qish", season: "winter", peak: 150, shape: "winter", solarPeak: 0.3, sunrise: 8, sunset: 17, wind: 0.45, hydro: 0.6, note: "Quyosh past, GES suvi kam, kechki cho'qqi baland." },
  { name: "Jazirama", season: "summer", peak: 160, shape: "summer", heat: { from: 12, to: 18, boost: 0.1 }, solarPeak: 0.95, sunrise: 5, sunset: 20, wind: 0.2, hydro: 0.8, note: "12–18 soatlarda konditsionerlar tufayli talab +10%." },
  { name: "Qish cho'qqisi", season: "winter", peak: 170, shape: "winter", solarPeak: 0.25, sunrise: 8, sunset: 17, wind: 0.35, hydro: 0.6, n1: true, note: "Eng yuqori talab. N-1 sinovi: 18:00 da eng katta ishlayotgan birlik 4 soatga uziladi." },
];

export const ROUND_NAMES_HINT = "Bahor, Yoz, Kuz, Qish, Jazirama, Qish cho'qqisi";
