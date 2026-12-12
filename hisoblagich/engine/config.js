// Barcha pragilar va og'irliklar SHU YERDA. Dvigatelning boshqa fayllarida "sehrli son" bo'lmaydi.
// Belgilar: [standart] — me'yoriy hujjatdan; [heuristic] — muhandislik taxmini, real uyda kalibrlanadi.

export const CONFIG = {
  // O'zbekiston vaqti (UTC+5, yozgi vaqt yo'q). Kunlik profil va "sutka vaqti" kesimlari shu bo'yicha.
  tzOffsetMin: 300,

  grid: {
    // [standart] 220 V, ±10 % va 50 ± 0,5 Hz — GOST 32144-2013 (EN 50160 asosida).
    // DIQQAT: O'zbekistonda amaldagi O'z DSt tahriri tekshirib tasdiqlanmagan — shu sababli sozlanadigan.
    nominalV: 220,
    voltageTolerancePct: 10,   // 198…242 V
    voltageSeverePct: 15,      // [heuristic] bundan tashqarisi — qizil
    freqMinHz: 49.5,
    freqMaxHz: 50.5,
    sustainedMin: 5,           // [heuristic] shuncha davom etsa signal (qisqa sakrashlar e'tiborsiz)
    severeAfterMin: 60,        // [heuristic] shuncha davom etsa qizil
    // 3 fazali kirish (deviceId L1/L2/L3). EN 50160: kuchlanish nosimmetriyasi odatda ≤ 2 %.
    phaseImbalancePct: 2,
    phaseImbalanceSeverePct: 4, // [heuristic]
    phaseLossV: 100,            // shundan past faza "yo'q" hisoblanadi
    phaseLossMin: 1,            // shuncha davom etsa signal
  },

  input: {
    maxPowerW: 100000,         // maishiy kirish uchun ochiq-oydin xato chegarasi
    maxVoltageV: 500,
    maxCurrentA: 1000,
    minFreqHz: 40,
    maxFreqHz: 70,
    futureToleranceS: 300,     // soat farqi uchun
  },

  quality: {
    // Namuna olish intervali (s) → dvigatel imkoniyati.
    startFeaturesMaxS: 2,      // ishga tushish cho'qqisi/davomiyligi faqat shunda ko'rinadi
    fullMaxS: 10,              // to'liq: qurilma aniqlash + statistik tahlil
    nilmMaxS: 60,              // qisman: yirik yuklar va xavfsizlik qoidalari
    limitedFromS: 300,         // faqat sutkalik profil
    gapFactor: 5,              // interval × shu = "ma'lumot yo'q" bo'shlig'i
    minGapS: 60,
  },

  edges: {
    stepW: 80,                 // [heuristic] eng kichik sezilarli sakrash
    stepRel: 0.03,             // katta yuk ustida shovqin sakrash deb olinmasin
    settleSamples: 3,          // barqarorlashish 2–3 o'qish
    settleRel: 0.045,
    settleAbsW: 20,
    maxTransientS: 20,
  },

  pairing: {
    tolRel: 0.18,              // ON va OFF sakrashlari farqi
    tolAbsW: 30,
    comboTolRel: 0.06,         // ikki qurilma bir vaqtda o'chsa
    loadDropMinRel: 0.2,       // ishlayotgan motor yukining kamayishi (quruq ishlash)
    loadDropMaxRel: 0.6,
    loadDropWithinS: 900,
    consistencyRel: 0.15,      // "fon + ochiq yuklar"dan shuncha ulushga past bo'lsa — kimdir o'chgan
  },

  nilm: {
    sigmaPowerRegistry: 0.12,  // ln(P/P_nom) bo'yicha (ro'yxatdagi qurilma)
    sigmaDuration: 0.7,        // ln(t/t_tipik) bo'yicha
    longRunFloor: 0.15,        // odatdagidan uzun sikl uchun eng kichik davomiylik bahosi
    loneP: 0.05,               // impulslar bilan ishlaydigan qurilma uchun yakka impuls jarimasi
    unknownScore: 0.01,
    minProbability: 0.5,       // bundan past — "noma'lum yuk"
    trackMinProbability: 0.6,  // ro'yxatdagi quvvatni shu ishonchdan yuqori sikllar siljitadi
    trackRate: 0.15,
    trackMaxJump: 0.2,         // bir siklda bundan katta farq siljitmaydi
    trackLimit: 0.4,           // ro'yxatdagi qiymatdan eng ko'p og'ish
    // Sakrashning quvvat koeffitsienti (PF) bo'lsa: yuk turi bo'yicha kutilgan qiymat va kenglik.
    // [heuristic] qizdirgich ≈ 1, asinxron motor ≈ 0,7–0,85, impuls blokli elektronika keng tarqaladi.
    pfByLoad: { resistive: [0.99, 0.05], motor: [0.8, 0.12], electronic: [0.85, 0.2] },
    sigmaPfRegistry: 0.06,     // ro'yxatda pasport PF bo'lsa
    pfFloor: 0.2,              // PF mos kelmasa ham butunlay chiqarib tashlanmaydi
    pfMinStepW: 100,           // shundan kichik sakrashda PF hisoblanmaydi (shovqin)
    // 3 fazali sakrash: har uchala fazada bir vaqtda (±s) va har biri umumiyning ulushi.
    threePhaseWindowS: 3,
    threePhaseShare: [0.15, 0.6],
    threePhaseMinW: 500,
    singleOnThreePhase: 0.3,   // uch fazali sakrash bir fazali qurilma bo'lish bahosi ko'paytuvchisi
  },

  baseline: {
    windowDays: 14,
    guardHours: 24,            // oxirgi sutka bazaga kirmaydi (rivojlanayotgan nosozlik bazani buzmasin)
    minDays: 3,                // o'rganish rejimi
    minCycles: 8,
    slotHours: 6,              // sutka 4 qismga: boyler/nasos davri vaqtga bog'liq
    minSlotSamples: 3,
  },

  anomaly: {
    recentWindowsH: [12, 24, 48, 96],  // yetarli sikl bo'lgan eng qisqa oyna olinadi
    minRecent: 5,
    minRecentShort: 10,        // 12 soatlik oyna uchun
    zMin: 1.5,                 // robust z-score
    sigmaFloor: 0.05,          // baza juda tekis bo'lsa ham 5 % dan kichik sigma olinmaydi
    persistence: 0.7,          // oxirgi sikllarning shuncha qismi og'gan bo'lsin
    holdHours: 12,             // signal "yo'qoldi" deyishdan oldin kutish (miltillamasin)
    trendDays: 7,
    trendPerDay: 0.03,         // kuniga 3 % o'sish — trend
  },

  risk: {
    yellow: 40,
    red: 70,
    // Statistik anomaliya bali = asos + kattalik + davomiylik + trend + ko'p belgi + yosh
    anomalyBase: 40,
    magnitudeMax: 20,          // og'ish minimal pragdan necha marta katta
    persistencePerDay: 5,
    persistenceMax: 15,
    trend: 10,
    multiFeature: 5,
    age: 5,
    oldAgeYears: 8,
  },

  notify: {
    cooldownH: { yellow: 24, red: 6 }, // shu muddatda faqat daraja OSHSA qayta yuboriladi
    falseStep: 5,              // "noto'g'ri signal" bosilganda shu turdagi prag shuncha ko'tariladi
    falseMax: 20,
    electricianQuietH: 72,     // "usta chaqirdim" — shuncha vaqt eslatma yuborilmaydi
    muteH: 8,
  },

  rules: {
    warnAtFraction: 0.8,       // uzluksiz ishlash chegarasining 80 % ida "ehtiyot"
    runWarnRisk: 55,
    runOverRisk: 85,
    shortCycleRisk: 55,
    shortCycleRedAfterH: 3,
    shortCycleRedFactor: 2,    // chegaradan 2 barobar ko'p start — qizil
    dryRunRisk: 80,
    dryRunMinDrop: 0.25,
    dryRunMinMin: 5,
    gridRisk: 50,
    gridSevereRisk: 75,
    looseContact: {
      // [heuristic, GIPOTEZA] R_est = ΔV / ΔI; tarmoq impedansidan to'liq ajratib bo'lmaydi.
      minStepW: 900,
      minEvents: 4,
      recentH: 24,
      warnRatio: 1.5,
      warnDeltaOhm: 0.15,
      redRatio: 2.5,
      redDeltaOhm: 0.5,
      risk: 55,
      redRisk: 75,
    },
    profile: {
      // Sekin hisoblagich (≥ 5 min): faqat sutkalik energiya va tungi baza yuk.
      minDays: 4,
      energyRel: 0.4,
      nightRel: 0.5,
      nightMinW: 50,
      zMin: 3,
      risk: 45,
    },
  },
};

/** Chuqur bo'lmagan qo'shish: testlar va "noto'g'ri signal" moslashuvi uchun. */
export function withConfig(overrides = {}) {
  const out = { ...CONFIG };
  for (const [key, value] of Object.entries(overrides)) {
    out[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? { ...CONFIG[key], ...value }
      : value;
  }
  return out;
}
