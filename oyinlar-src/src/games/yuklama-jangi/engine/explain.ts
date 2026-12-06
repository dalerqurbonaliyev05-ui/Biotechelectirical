// Tahlil: har soat uchun o'zbekcha izohlar va "keyingi safar nimani o'zgartirsang bo'ladi".
import { RULES, UNITS } from "./config";
import { simulateRound } from "./dispatch";
import { scenarioOf, simUnits } from "./game";
import type { GameState, RoundResult, Scenario, UnitResult } from "./types";

export type NoteLevel = "info" | "warn" | "bad" | "good";
export interface HourNote {
  hour: number;
  level: NoteLevel;
  text: string;
}

export const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
export const mw = (x: number) => `${Math.round(x * 10) / 10} MVt`;
export const money = (x: number) => `${x < 0 ? "−" : ""}${Math.abs(Math.round(x)).toLocaleString("ru-RU").replace(/ /g, " ")} PB`;

const label = (st: GameState, id: string) => {
  const u = st.units.find((x) => x.id === id);
  if (!u) return id;
  return `${st.firms[u.owner].name} ${UNITS[u.kind].short}`;
};

export interface RoundAnalysis {
  notes: HourNote[];
  advice: string[];
  unitTable: { id: string; name: string; owner: number; loadFactor: number; revenue: number; cost: number; net: number }[];
  n1: string | null;
}

/** firm — "men" nuqtai nazaridan (o'z birliklari haqida batafsilroq). */
export function analyzeRound(st: GameState, firm: number, res: RoundResult = st.result!, sc?: Scenario): RoundAnalysis {
  const notes: HourNote[] = [];
  const advice: string[] = [];
  const units = Object.values(res.units);
  const mine = units.filter((u) => u.owner === firm);

  for (const e of res.events) notes.push({ hour: e.hour, level: "warn", text: `${hh(e.hour)}: ${e.text.replace(/\((\w+-\d+)\)/, "")}` });

  for (let h = 0; h < 24; h++) {
    const hr = res.hours[h];
    const sun = units.filter((u) => u.kind === "sun").reduce((a, u) => a + u.out[h], 0);
    const wind = units.filter((u) => u.kind === "wind").reduce((a, u) => a + u.out[h], 0);
    if (hr.ens > 0.5) {
      const parts: string[] = [];
      const off = units.filter((u) => (u.limit[h] === "outage" || u.limit[h] === "trip"));
      for (const u of off) parts.push(`${label(st, u.id)} ${u.limit[h] === "trip" ? "N-1 sinovida uzildi" : "avariyada"} (${UNITS[u.kind].cap} MVt)`);
      for (const u of units.filter((x) => x.limit[h] === "ramp" && x.committed[h] && x.out[h] < UNITS[x.kind].cap - 0.5)) {
        const miss = UNITS[u.kind].cap - u.out[h];
        parts.push(`${label(st, u.id)} rampa cheklovi tufayli ${mw(miss)} yetmadi`);
      }
      for (const u of units.filter((x) => x.limit[h] === "energy")) parts.push(`${label(st, u.id)} suv zahirasi tugadi`);
      const idleMine = mine.filter((u) => UNITS[u.kind].cls !== "renewable" && !u.committed[h]);
      const idleOpp = units.filter((u) => u.owner !== firm && UNITS[u.kind].cls !== "renewable" && !u.committed[h]);
      const sunTxt = sun + wind < 0.5 ? "Quyosh/shamol 0" : `Quyosh ${mw(sun)}, shamol ${mw(wind)}`;
      let text = `${hh(h)}: talab ${mw(hr.demand)} (prognoz ${mw(hr.demandF)}); ${sunTxt}; ${mw(hr.ens)} yetishmadi.`;
      if (parts.length) text += " " + parts.join("; ") + ".";
      if (idleMine.length) {
        text += ` Sizning ${idleMine.map((u) => UNITS[u.kind].short + " " + UNITS[u.kind].cap + " MVt").join(", ")} birligingiz bu soatda oynasiz o'chiq turdi. Zaxira kerak edi.`;
      } else if (idleOpp.length) {
        text += ` Raqib ${idleOpp.reduce((a, u) => a + UNITS[u.kind].cap, 0)} MVt quvvatni o'chiq qoldirdi.`;
      } else if (!parts.length) text += " Barcha quvvat ishlayotgan edi — tizimda quvvat yetishmaydi (kengaytirish kerak).";
      notes.push({ hour: h, level: "bad", text });
    } else if (hr.surplus > 0.5) {
      notes.push({ hour: h, level: "warn", text: `${hh(h)}: ortiqcha ${mw(hr.surplus)} — majburiy minimumlar talabdan katta, narx 0 va ortiqcha-energiya jarimasi.` });
    } else if (hr.price === 0 && hr.curtail > 0.5) {
      notes.push({ hour: h, level: "info", text: `${hh(h)}: ${mw(hr.curtail)} qayta tiklanuvchi energiya qirqildi, narx 0 (arzon energiya ortiqcha).` });
    }
    for (const u of mine) {
      const s = UNITS[u.kind];
      if (u.out[h] > 0.5 && s.cls === "thermal" && hr.price < s.mc - 1e-9 && hr.ens < 0.5) {
        notes.push({ hour: h, level: "warn", text: `${hh(h)}: ${s.short} narx ${hr.price} < MC ${s.mc}: har MVt·soatda zarar (minimal chiqish majburiy).` });
        break;
      }
    }
  }
  notes.sort((a, b) => a.hour - b.hour);

  // Birliklar jadvali
  const unitTable = units.map((u) => ({
    id: u.id, name: label(st, u.id), owner: u.owner, loadFactor: u.loadFactor, revenue: u.revenue,
    cost: u.varCost + u.startCost + u.fixed + u.chargeCost + u.surplusPenalty, net: u.net,
  }));

  // Maslahatlar
  const ensHours = res.hours.map((h, i) => (h.ens > 0.5 ? i : -1)).filter((i) => i >= 0);
  if (ensHours.length > 0) {
    const myIdle = mine.filter((u) => UNITS[u.kind].cls !== "renewable" && ensHours.some((h) => !u.committed[h]));
    if (myIdle.length) {
      const hrs = ensHours.filter((h) => myIdle.some((u) => !u.committed[h]));
      advice.push(`Yetishmovchilik soatlari (${compact(ensHours)}) ichida ${compact(hrs)} da sizning ${[...new Set(myIdle.map((u) => UNITS[u.kind].short))].join(", ")} birligingiz o'chiq edi. Oynani shu soatlarga suring yoki yangisini qo'shing.`);
    }
    const ramp = units.filter((u) => u.limit.includes("ramp") && u.owner === firm);
    if (ramp.length) advice.push("Rampa cheklovi: sekin birliklar (IES, AES) talab tez o'sganda yetisha olmaydi. Ularni cho'qqidan 2–3 soat oldin yoqing va tez birliklarni (GTU, GES, akkumulyator) zaxira qilib qoldiring.");
    if (res.events.some((e) => e.kind === "outage" || e.kind === "n1")) {
      advice.push("Avariya/N-1 bo'lganda to'liq quvvatda ishlayotgan birlik yordam bera olmaydi. Eng katta ishlayotgan birlik quvvatiga teng zaxirani (headroom) oldindan qoldiring.");
    }
  }
  for (const u of mine) {
    const s = UNITS[u.kind];
    if (u.net < -50 && s.cls === "thermal") {
      advice.push(`${s.short} bu raundda ${money(u.net)} zarar keltirdi (yuklanish ${(u.loadFactor * 100).toFixed(0)}%, ${u.starts} marta yoqilgan). Oynani talab/narx baland soatlarga qisqartiring: minimal chiqish va ishga tushirish xarajatini qoplamaydi.`);
    }
    if (s.cls === "renewable" && u.curtailed > 20) advice.push(`${s.short} ${Math.round(u.curtailed)} MVt·soat energiyasi qirqildi. Akkumulyator qo'shsangiz, shu arzon energiyani kechki cho'qqiga siljitasiz.`);
    if (s.cls === "storage" && u.energy < 1) advice.push("Akkumulyator ishlamadi: zaryad oynasi razryaddan oldin, arzon (narx past) soatlarda bo'lishi kerak.");
  }
  const fr = res.firms[firm];
  if (fr.surplusPenalty > 1) advice.push(`Ortiqcha-energiya jarimasi ${money(fr.surplusPenalty)}: tunda/kunduzi majburiy minimumlar talabdan oshib ketdi — bazaviy birlik oynasini qisqartiring.`);
  if (fr.startCost > 0.25 * Math.max(1, fr.revenue)) advice.push(`Ishga tushirish xarajatlari (${money(fr.startCost)}) daromadning katta qismi: oynalar sonini kamaytiring (bitta uzun oyna arzonroq).`);
  if (res.collapse) advice.push(`Tizim qulashi: yetishmovchilik kunlik energiyaning ${Math.round(RULES.collapseShare * 100)}% idan oshdi, hamma foyda yarmiga tushdi. Ikkala tomon ham zaxira qoldirishi kerak.`);
  if (advice.length === 0) advice.push("Bu raund yaxshi o'tdi. Keyingi safar foydani oshirish uchun arzon birliklarni ko'proq soatga qo'yib ko'ring yoki akkumulyator bilan pikni siljiting.");

  const n1 = res.events.find((e) => e.kind === "n1");
  let n1txt: string | null = null;
  if (n1) {
    const hit = res.hours.slice(RULES.n1Hour, RULES.n1Hour + RULES.n1Dur).reduce((a, h) => a + h.ens, 0);
    n1txt = hit < 0.5
      ? `N-1 sinovi: ${n1.text.split(":")[1]?.trim() ?? ""} — tizim chidadi, yetishmovchilik yo'q.`
      : `N-1 sinovi: ${n1.text.split(":")[1]?.trim() ?? ""} — ${mw(hit)}·soat (MVt·soat) yetishmadi.`;
  }
  void sc;
  return { notes, advice, unitTable, n1: n1txt };
}

function compact(hs: number[]): string {
  if (hs.length === 0) return "—";
  const out: string[] = [];
  let a = hs[0], b = hs[0];
  for (let i = 1; i <= hs.length; i++) {
    if (i < hs.length && hs[i] === b + 1) { b = hs[i]; continue; }
    out.push(a === b ? hh(a) : `${hh(a)}–${hh(b + 1)}`);
    a = hs[i]; b = hs[i];
  }
  return out.join(", ");
}

export function unitResultLine(u: UnitResult): string {
  return `${UNITS[u.kind].short}: ${(u.loadFactor * 100).toFixed(0)}% yuklanish, daromad ${money(u.revenue)}`;
}

/** "Maslahat": hozirgi reja bo'yicha prognoz yetishmovchilik soatlari (yechimni aytmaydi). */
export function hintShortHours(st: GameState, onlyFirm?: number): { hours: number[]; text: string } {
  const sc = scenarioOf(st);
  let us = simUnits(st);
  if (onlyFirm !== undefined) us = us.filter((u) => u.owner === onlyFirm);
  const res = simulateRound(us, sc, st.settings.nFirms, { real: false, seed: st.seed, outages: [], noN1: true });
  const hours = res.hours.map((h, i) => (h.ens > 0.5 ? i : -1)).filter((i) => i >= 0);
  if (hours.length === 0) {
    const surplus = res.hours.map((h, i) => (h.surplus > 0.5 ? i : -1)).filter((i) => i >= 0);
    if (surplus.length) return { hours: [], text: `Prognoz bo'yicha yetishmovchilik yo'q, lekin ${compact(surplus)} da ortiqcha energiya bor. Majburiy minimumlarni qayta ko'rib chiqing.` };
    return { hours: [], text: "Prognoz bo'yicha yetishmovchilik ko'rinmayapti. Lekin real talab va avariyalar farq qiladi: zaxira qoldirdingizmi?" };
  }
  const worst = hours.reduce((a, h) => (res.hours[h].ens > res.hours[a].ens ? h : a), hours[0]);
  return { hours, text: `Hozirgi reja bo'yicha ${compact(hours)} da quvvat yetmaydi (eng og'ir soat: ${hh(worst)}, ${mw(res.hours[worst].ens)}). Qaysi birlik shu soatlarda o'chiq turibdi?` };
}
