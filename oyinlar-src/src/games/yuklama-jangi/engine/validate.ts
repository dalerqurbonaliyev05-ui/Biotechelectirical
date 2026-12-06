import { UNITS } from "./config";
import type { UnitKind, UnitSpec, Window, WindowMode } from "./types";

export function modesFor(spec: UnitSpec): WindowMode[] {
  if (spec.cls === "storage") return ["charge", "discharge"];
  if (spec.cls === "renewable") return ["curtail"];
  return ["run"];
}

export function defaultMode(kind: UnitKind): WindowMode {
  return modesFor(UNITS[kind])[0];
}

export const covers = (w: Window, h: number) => h >= w.start && h < w.start + w.dur;
export const endOf = (w: Window) => w.start + w.dur;

/** Oyna qo'yish/o'zgartirishning qat'iy tekshiruvi. Xato matni bo'lsa — rad etiladi. */
export function checkWindow(spec: UnitSpec, windows: Window[], w: Window, ignoreIndex = -1): string | null {
  if (!Number.isInteger(w.start) || !Number.isInteger(w.dur)) return "Oyna soatlari butun son bo'lishi kerak";
  if (w.start < 0 || w.start > 23) return "Boshlanish soati 0–23 oralig'ida bo'lishi kerak";
  if (w.dur < 1) return "Oyna kamida 1 soat bo'lishi kerak";
  if (w.start + w.dur > 24) return "Oyna sutka chegarasidan chiqmasligi kerak (24:00 gacha)";
  if (!modesFor(spec).includes(w.mode)) return `${spec.short} uchun bunday oyna turi yo'q`;
  if (spec.cls === "thermal" && w.dur < spec.minUp) return `${spec.short}: minimal ishlash vaqti ${spec.minUp} soat — oyna qisqa`;
  const others = windows.filter((_, i) => i !== ignoreIndex);
  const same = others.filter((o) => (spec.cls === "storage" ? o.mode === w.mode : true));
  if (same.length >= spec.maxWindows) {
    return spec.cls === "storage"
      ? `${spec.short}: ${w.mode === "charge" ? "zaryad" : "razryad"} oynalari soni ${spec.maxWindows} tadan oshmasin`
      : `${spec.short}: oynalar soni ${spec.maxWindows} tadan oshmasin`;
  }
  for (const o of others) {
    const overlap = w.start < endOf(o) && o.start < endOf(w);
    if (overlap) return "Oyna boshqa oyna bilan kesishadi";
    // Issiqlik/GES oynalari orasida kamida 1 soat tanaffus (aks holda ular bitta oyna bo'lardi)
    if (spec.cls !== "storage" && (w.start === endOf(o) || o.start === endOf(w))) return "Oynalar orasida kamida 1 soat tanaffus bo'lsin (yoki bitta oyna qiling)";
  }
  return null;
}

/** Ogohlantirishlar (rad etmaydi): start xarajati, rampa, minimal yuklanish, GES energiyasi... */
export function adviseWindows(spec: UnitSpec, windows: Window[], hydroFactor = 1): string[] {
  const msgs: string[] = [];
  if (spec.cls === "thermal" || spec.cls === "hydro") {
    const runs = windows.filter((w) => w.mode === "run");
    if (spec.startCost > 0 && runs.length > 0) {
      msgs.push(`${spec.short}: har bir oyna boshida ishga tushirish xarajati ${spec.startCost} PB (jami ${spec.startCost * runs.length} PB).`);
    }
    if (spec.cls === "thermal" && runs.length > 0) {
      msgs.push(`${spec.short}: ishlayotgan paytda kamida ${Math.round(spec.cap * spec.minFrac)} MVt beradi; talab pasaysa bu ortiqcha bo'lib zarar keltiradi.`);
      msgs.push(`Rampa: soatiga ±${spec.ramp} MVt, talab tez o'zgarsa yetishmay qolishi mumkin.`);
    }
    if (spec.cls === "hydro") {
      const hours = runs.reduce((a, w) => a + w.dur, 0);
      const full = Math.round((spec.hydroHours ?? 8) * hydroFactor * 10) / 10;
      if (hours > full) msgs.push(`GES zahirasi bugun ≈ ${full} soatlik to'liq yuklanishga yetadi; oynalar ${hours} soat — oxiri suvsiz qolishi mumkin.`);
    }
  }
  if (spec.cls === "storage") {
    const ch = windows.filter((w) => w.mode === "charge");
    const di = windows.filter((w) => w.mode === "discharge");
    if (di.length > 0 && ch.length === 0) msgs.push("Zaryad oynasi yo'q: akkumulyator kun boshida bo'sh, razryad qilib bo'lmaydi.");
    if (di.length > 0 && ch.length > 0) {
      const firstCharge = Math.min(...ch.map((w) => w.start));
      if (di.every((d) => d.start < firstCharge)) msgs.push("Razryad oynasi zaryaddan oldin: energiya yo'q bo'ladi.");
    }
    const chH = ch.reduce((a, w) => a + w.dur, 0);
    const needH = (spec.energyMWh ?? 80) / (spec.cap * Math.sqrt(0.85));
    if (chH > needH + 0.5) msgs.push(`Sig'im ${spec.energyMWh} MVt·soat ≈ ${needH.toFixed(1)} soatlik zaryadga yetadi; ortiqcha zaryad oynasi befoyda.`);
  }
  if (spec.cls === "renewable" && windows.length > 0) {
    msgs.push("Qirqish oynasida stansiya o'chiriladi: bepul energiyadan voz kechasiz (narx 0 bo'lib qolgan soatlardagina foydali).");
  }
  return msgs;
}
