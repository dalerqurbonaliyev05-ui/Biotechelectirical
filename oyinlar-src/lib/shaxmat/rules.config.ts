// "Energetika shaxmati" — barcha sozlanadigan raqamlar SHU YERDA, bitta obyektda.
// Balansni o'zgartirish uchun faqat shu faylni tahrirlang (docs/RULES.md da izohlangan).
// Dvigatel qiymatlarni har chaqiruvda shu obyektdan o'qiydi, shuning uchun testlarda
// vaqtincha o'zgartirib (va qaytarib) sinash mumkin.

export interface RulesConfig {
  /** 1) ULANISH ZANJIRI */
  connection: {
    /** a) do'st figuralar orasidagi Chebyshev masofasi shundan oshmasa — ulanish bor */
    maxDistance: number;
    /** c) Ot (transformator) ulanish masofasini shu qiymatgacha kengaytiradi */
    knightDistance: number;
  };
  /** 3) QUVVAT BALANSI: generatorlar ishlab chiqarishi (MVt). Kalit — figura harfi. */
  production: { Q: number; B: number };
  /** Iste'mol (MVt). Farzin va Fil iste'mol qilmaydi (ular generator). */
  consumption: { K: number; Q: number; R: number; B: number; N: number; P: number; L: number; A: number };
  /** Ortiqcha yuklangan tomon cheklovlari */
  overload: {
    /** Farzin/Rux/Fil bir yurishda ko'pi bilan shuncha katak yuradi */
    maxSteps: number;
    /** Piyoda ikki katak yura olmaydi */
    blockDoublePush: boolean;
  };
  /** 4) ISTE'MOLCHI KATAKLAR (MVt) */
  consumers: {
    city: { squares: string[]; mw: number };
    factory: { squares: string[]; mw: number };
  };
  /** 2) BLACKOUT: Dispetcher quvvatsiz qolgach, egasining shuncha o'z yurishi bor */
  blackoutMoves: number;
  /** 5) Har tomon shuncha yurish qilgach o'yin hisob bo'yicha tugaydi */
  moveLimit: number;
  /** 6) Akkumulyator buferi: generatordan uzilgach shuncha o'z yurishi davomida quvvatli */
  bessBuffer: number;
  /** Klassik qoidalar */
  fiftyMoveHalfmoves: number;
  repetitionCount: number;
  /** Kompyuter raqib darajalari */
  ai: Record<AiLevel, AiLevelConfig>;
  /** Baholash og'irliklari (santipiyoda birligida) */
  eval: EvalWeights;
}

export type AiLevel = "easy" | "medium" | "hard";

export interface AiLevelConfig {
  /** Iterativ chuqurlashtirishning yuqori chegarasi */
  maxDepth: number;
  /** Bitta yurish uchun vaqt chegarasi (ms) */
  timeMs: number;
  /** Tasodifiy xato ehtimoli (0..1): yaxshi yurish o'rniga yaqin variant tanlanadi */
  blunder: number;
  /** Xato qilganda, eng yaxshidan shuncha santipiyoda ichidagi yurishlar orasidan tanlanadi */
  blunderMargin: number;
}

export interface EvalWeights {
  material: { P: number; N: number; B: number; R: number; Q: number; L: number; A: number };
  /** Quvvatsiz figura qiymatining qancha qismi yo'qotiladi (0..1) */
  unpoweredLoss: number;
  /** Quvvatsiz Dispetcher uchun jarima */
  kingUnpowered: number;
  /** Blackout taymeri ishlayotgan bo'lsa, qolgan har yurish uchun qo'shimcha jarima: base / qolgan */
  kingTimer: number;
  /** Ortiqcha yuklanish jarimasi (har ortiqcha MVt uchun) */
  overloadPerMw: number;
  overloadFlat: number;
  /** Ta'minlangan MVt farqi: base + perMoveProgress * (o'ynalgan yurishlar ulushi) */
  supplyBase: number;
  supplyEndgame: number;
  /** Zaxira (N-1): har bir "zaif bo'g'in" (olib tashlansa komponent bo'linadigan figura) uchun jarima */
  weakLink: number;
  /** Markazni egallash, Dispetcher xavfsizligi */
  centre: number;
  kingShield: number;
  /** Yurishlar soni bo'yicha kichik mobillik bonusi */
  mobility: number;
}

export const RULES: RulesConfig = {
  connection: { maxDistance: 2, knightDistance: 3 },
  production: { Q: 10, B: 4 },
  consumption: { K: 1, Q: 0, R: 2, B: 0, N: 2, P: 1, L: 1, A: 1 },
  overload: { maxSteps: 3, blockDoublePush: true },
  consumers: {
    city: { squares: ["d4", "e4", "d5", "e5"], mw: 2 },
    factory: { squares: ["c4", "f4", "c5", "f5"], mw: 1 },
  },
  blackoutMoves: 2,
  moveLimit: 40,
  bessBuffer: 3,
  fiftyMoveHalfmoves: 100,
  repetitionCount: 3,
  ai: {
    easy: { maxDepth: 2, timeMs: 400, blunder: 0.3, blunderMargin: 150 },
    medium: { maxDepth: 3, timeMs: 1500, blunder: 0.05, blunderMargin: 40 },
    hard: { maxDepth: 6, timeMs: 3500, blunder: 0, blunderMargin: 0 },
  },
  eval: {
    material: { P: 100, N: 320, B: 330, R: 500, Q: 900, L: 150, A: 150 },
    unpoweredLoss: 0.45,
    kingUnpowered: 250,
    kingTimer: 500,
    overloadPerMw: 12,
    overloadFlat: 60,
    supplyBase: 14,
    supplyEndgame: 70,
    weakLink: 12,
    centre: 6,
    kingShield: 10,
    mobility: 2,
  },
};
