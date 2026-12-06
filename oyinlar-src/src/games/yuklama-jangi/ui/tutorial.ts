// Mashq (o'quv) rejimi: 4 daraja. Har biri — bitta raund, qisqa tushuntirish va tekshiriladigan maqsad.
import { RULES } from "../engine/config";
import type { AiLevel } from "../engine/ai";
import type { GameState, RoundResult, UnitKind } from "../engine/types";
import { makeSession, type Session } from "./session";

export interface Goal {
  text: string;
  check: (res: RoundResult, firm: number) => boolean;
}
export interface TutorialLevel {
  id: number;
  title: string;
  blurb: string;
  round: number; // 1..6 (raund sharoiti)
  mine: UnitKind[];
  opp: UnitKind[];
  oppLevel: AiLevel;
  steps: string[];
  goals: Goal[];
  /** Tahlilda ko'rsatiladigan "nima o'rgandingiz" */
  lesson: string;
}

const ensIn = (res: RoundResult, a: number, b: number) => res.hours.slice(a, b).reduce((s, h) => s + h.ens, 0);

export const TUTORIAL: TutorialLevel[] = [
  {
    id: 1,
    title: "1. Baza va vodiy",
    blurb: "IES ni bazaviy, GTU ni pik uchun qo'ying. Tun vodiysida ortiqcha ishlab chiqarishdan qoching.",
    round: 1,
    mine: ["ies", "pgu", "gtu"],
    opp: ["ies", "gtu", "sun"],
    oppLevel: "medium",
    steps: [
      "Taxtadagi oq chiziq — kunlik talab. Uning ostini qurilmalar to'ldirishi kerak. Qizil shtrix — yetishmovchilik.",
      "IES — sekin va minimal yuklanishi baland (60%). Uni 12 soatdan uzun, uzluksiz oynaga qo'ying (masalan 0–24): har yoqilish 400 PB turadi.",
      "PGU arzon va tez: kunduzgi va kechki soatlarga (ikki oyna) qo'ying.",
      "GTU qimmat, lekin tez: faqat kechki cho'qqini yoping.",
      "«Tayyorman» ni bosing. Boy kompaniya oxirida yuradi — shuning uchun boshqa kompaniya oynalarini ko'rib turasiz.",
    ],
    goals: [
      { text: "Tizim ishonchliligi kamida 92%", check: (r) => r.reliability >= 92 },
      { text: "Raund foydasi musbat", check: (r, f) => r.firms[f].profit > 0 },
    ],
    lesson: "Baza — arzon va sekin birlik sutka bo'yi ishlaydi, pik — qimmat va tez birlik faqat cho'qqida. Narxni oxirgi (eng qimmat) ishlayotgan birlik belgilaydi.",
  },
  {
    id: 2,
    title: "2. Quyosh qo'shamiz",
    blurb: "Quyosh kunduzi bepul energiya beradi, lekin kechqurun 0. Kechki bo'shliqni toping va yoping.",
    round: 2,
    mine: ["ies", "gtu", "sun", "ges"],
    opp: ["ies", "pgu", "gtu"],
    oppLevel: "medium",
    steps: [
      "Quyosh stansiyasining oynasi — QIRQISH oynasi (ixtiyoriy o'chirish). Oyna qo'ymasangiz u to'liq beradi.",
      "Taxtada quyosh energiyasi kunduzi ko'rinadi. 18–22 soatlarda quyosh yo'q — talab esa eng baland!",
      "«Maslahat» tugmasi yetishmovchilik soatlarini ko'rsatadi (yechimni aytmaydi).",
      "GES — suv zahirasi cheklangan (≈8 soat to'liq yuk). Uni kechki cho'qqiga sarflang.",
    ],
    goals: [
      { text: "18:00–22:00 oralig'ida yetishmovchilik 10 MVt·soatdan kam", check: (r) => ensIn(r, 18, 22) < 10 },
      { text: "Tizim ishonchliligi kamida 95%", check: (r) => r.reliability >= 95 },
    ],
    lesson: "Quyosh kechqurun tugaydi, talab esa baland qoladi: «o'rdak egri chizig'i». Uni tez va qayta ishga tushadigan manbalar (GES, GTU, akkumulyator) yopadi.",
  },
  {
    id: 3,
    title: "3. Akkumulyator bilan pikni siljitish",
    blurb: "Kunduzi ortiqcha quyosh energiyasi bilan akkumulyatorni zaryadlang, kechqurun razryad qiling.",
    round: 2,
    mine: ["ies", "sun", "sun", "bess"],
    opp: ["ies", "pgu", "gtu"],
    oppLevel: "medium",
    steps: [
      "Akkumulyatorda ikki xil oyna bor: «zaryad» (energiya olish) va «razryad» (berish).",
      "Zaryad oynasini quyosh eng ko'p beradigan soatlarga (taxminan 10–15) qo'ying: narx past, energiya ortiqcha.",
      "Razryad oynasini kechki cho'qqiga (18–22) qo'ying. Aylanma samaradorlik 85% — bir oz energiya yo'qoladi.",
      "Sig'im 80 MVt·soat: 20 MVt da ≈ 4–5 soatlik zaryad yetadi.",
    ],
    goals: [
      { text: "Akkumulyator kechqurun energiya berdi", check: (r) => Object.values(r.units).some((u) => u.kind === "bess" && u.owner === 0 && u.energy > 5) },
      { text: "Raund foydasi musbat", check: (r, f) => r.firms[f].profit > 0 },
    ],
    lesson: "Akkumulyator energiyani arzon paytdan qimmat paytga siljitadi: kunduzgi ortiqchani kechki cho'qqiga. Bu pikni «silliqlaydi».",
  },
  {
    id: 4,
    title: "4. N-1: avariya va zaxira",
    blurb: `Soat ${RULES.n1Hour}:00 da eng katta ishlayotgan birlik ${RULES.n1Dur} soatga uziladi. Zaxira qoldiring!`,
    round: 6,
    mine: ["ies", "pgu", "pgu", "gtu", "ges"],
    opp: ["ies", "pgu", "gtu", "sun"],
    oppLevel: "strong",
    steps: [
      "Bu — «Qish cho'qqisi» kuni. Talab eng baland. 18:00 da ishlayotgan eng katta birlik (qaysi kompaniyaniki bo'lsa) uziladi.",
      "Faqat to'liq yuklangan birliklar bilan reja tuzsangiz, uzilishda zaxira bo'lmaydi.",
      "Ishlayotgan, lekin to'liq yuklanmagan (zaxirali) tez birliklar — GTU, GES — qoldiring.",
      "Hamma soatlarda ham zaxira saqlash qimmat: faqat cho'qqi va N-1 oynasida kerak.",
      "Kuchli kompyuter raqib ham zaxirani hisobga oladi.",
    ],
    goals: [
      { text: "Qulash bo'lmadi (yetishmovchilik 10% dan kam)", check: (r) => !r.collapse },
      { text: "N-1 oynasida (18–22) yetishmovchilik 40 MVt·soatdan kam", check: (r) => ensIn(r, 18, 22) < 40 },
    ],
    lesson: "N-1: tizim eng katta birlik uzilganda ham ishlashi kerak. Zaxira (rezerv) — ishlamay turgan, lekin tayyor quvvat; u pul turadi, lekin blackout dan saqlaydi.",
  },
];

export function tutorialSession(level: TutorialLevel): Session {
  return makeSession({
    ctrl: ["human", level.oppLevel],
    names: ["Siz", "Raqib"],
    planMode: "sequential",
    rounds: 6,
    tutorial: level.id,
    opts: { startUnits: [level.mine, level.opp], skipDraft: true, round: level.round },
  });
}

export function evalGoals(st: GameState, level: TutorialLevel, firm = 0): { text: string; ok: boolean }[] {
  const res = st.result;
  return level.goals.map((g) => ({ text: g.text, ok: !!res && g.check(res, firm) }));
}
