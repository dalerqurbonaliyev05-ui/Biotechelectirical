// Har yurishdan keyin 1-2 jumlalik o'zbekcha energetik izoh (o'yin o'ynab o'rgatsin).
import { RULES } from "./rules.config";
import { FILE, RANK, cheb, colorOf, isColor, kindOf, sqName } from "./board";
import { analyze, type Analysis } from "./game";
import { isLinked } from "./power";
import { moveToSan } from "./game";
import {
  BATTERY,
  BISHOP,
  KING,
  KNIGHT,
  PAWN,
  QUEEN,
  RELAY,
  ROOK,
  SIDE_NAME,
  other,
  type Color,
  type GameState,
  type Move,
} from "./types";

/** Energetika nomlari (figura turi indeksi bo'yicha). */
export const PIECE_NAME = [
  "",
  "Elektromontyor brigadasi",
  "Transformator",
  "Quyosh/Shamol stansiyasi",
  "Magistral LEP",
  "IES/AES",
  "Dispetcher markazi",
  "Rele himoyasi",
  "Akkumulyator (BESS)",
] as const;

/** Qisqa nomlar */
export const PIECE_SHORT = ["", "Montyor", "Transformator", "Quyosh/Shamol st.", "LEP", "IES/AES", "Dispetcher", "Rele", "Akkumulyator"] as const;

/** Klassik shaxmatdagi nomi */
export const PIECE_CHESS = ["", "Piyoda", "Ot", "Fil", "Rux", "Farzin", "Shoh", "Rele", "Akkumulyator"] as const;

/** Tushum kelishigi ("-ni") bilan */
const ACC = ["", "brigadasini", "Transformatorni", "stansiyasini", "LEPni", "IES/AESni", "Dispetcherni", "Releni", "Akkumulyatorni"] as const;
const accName = (k: number): string =>
  [
    "",
    "Elektromontyor brigadasini",
    "Transformatorni",
    "Quyosh/Shamol stansiyasini",
    "Magistral LEPni",
    "IES/AESni",
    "Dispetcher markazini",
    "Rele himoyasini",
    "Akkumulyatorni",
  ][k] ?? ACC[k];

/** Muhandis (ko'tarilgan piyoda) nomi */
const PROMO_NAME: Record<number, string> = {
  2: "Transformator",
  3: "Quyosh/Shamol stansiyasi",
  4: "Magistral LEP",
  5: "IES/AES",
};

interface Note {
  prio: number;
  text: string;
}

function fmt(n: number): string {
  return String(n);
}

/** Yurishdan keyingi holatni tushuntiruvchi 1-2 jumla. */
export function explainMove(before: GameState, mv: Move, after: GameState, a0?: Analysis, a1?: Analysis): string[] {
  const me = before.turn;
  const you = other(me);
  const A0 = a0 ?? analyze(before);
  const A1 = a1 ?? analyze(after);
  const piece = before.board[mv.from];
  const kind = kindOf(piece);
  const from = sqName(mv.from);
  const to = sqName(mv.to);
  const cap = mv.capture ? kindOf(mv.capture) : 0;
  const notes: Note[] = [];

  // ---- Asosiy jumla ----
  let base: string;
  if (mv.kind === "castle-k" || mv.kind === "castle-q") {
    base = `Rokirovka: Dispetcher markazi ${to} ga o'tdi, Magistral LEP esa ${sqName(mv.kind === "castle-k" ? mv.to - 1 : mv.to + 1)} ga — markaz himoyalandi va LEP o'yinga kirdi.`;
  } else if (mv.promo) {
    base = `Elektromontyor brigadasi oxirgi qatorga yetdi va Muhandisga ko'tarildi: endi u ${PROMO_NAME[mv.promo]}.`;
  } else if (mv.kind === "ep") {
    base = `Montyor brigadasi yo'l-yo'lakay (en passant) o'tib, ${sqName((mv.to & 7) + (mv.from & 56))} dagi brigadani tutib oldi.`;
  } else if (cap) {
    const who = kind === PAWN ? "Montyor brigadasi" : PIECE_NAME[kind];
    base = `${who} ${to} da ${accName(cap)} tutib oldi.`;
  } else {
    const dir = (mv.to >> 3) - (mv.from >> 3);
    const fwd = me === "w" ? dir : -dir;
    switch (kind) {
      case KNIGHT:
        base =
          fwd > 0
            ? `Transformator ${from} dan ${to} ga o'tdi: kuchlanish 110 kV dan 10 kV ga tushdi.`
            : fwd < 0
              ? `Transformator ${from} dan ${to} ga qaytdi: kuchlanish 10 kV dan 110 kV ga ko'tarildi.`
              : `Transformator ${to} ga o'tdi: 35 kV li parallel tarmoq ulandi.`;
        break;
      case ROOK:
        base = `Magistral LEP ${from} dan ${to} gacha ${cheb(mv.from, mv.to)} katak cho'zildi (500/220 kV).`;
        break;
      case BISHOP:
        base = `Quyosh/Shamol stansiyasi ${to} ga ko'chdi: yangi hududni ta'minlaydi (+${RULES.production.B} MVt generator).`;
        break;
      case QUEEN:
        base = `IES/AES quvvati ${to} nuqtasiga yo'naltirildi (+${RULES.production.Q} MVt generator).`;
        break;
      case KING:
        base = `Dispetcher markazi ${from} dan ${to} ga o'tdi.`;
        break;
      case RELAY:
        base = `Rele himoyasi ${to} ga o'tdi: yonidagi figuralarni tutib olishdan saqlaydi.`;
        break;
      case BATTERY:
        base = `Akkumulyator (BESS) ${to} ga ko'chdi: zaxira quvvat manbai.`;
        break;
      default:
        base = `Elektromontyor brigadasi ${to} ga ilgarilab, tarmoq chegarasini kengaytirdi.`;
    }
  }

  // ---- Natija ----
  if (after.result) {
    const r = after.result;
    const loser = r.winner ? other(r.winner) : null;
    let t: string;
    switch (r.reason) {
      case "mate":
        t = `BLACKOUT! Dispetcherga xavf bartaraf etilmadi — ${SIDE_NAME[loser!]} qorong'ilikka cho'kdi, ${SIDE_NAME[r.winner!]} g'alaba qozondi.`;
        break;
      case "blackout-timer":
        t = `BLACKOUT! Dispetcher ${RULES.blackoutMoves} yurish ichida qayta ulanmadi — ${SIDE_NAME[r.winner!]} g'alaba qozondi.`;
        break;
      case "blackout-generator":
        t = `BLACKOUT! ${SIDE_NAME[loser!]}da generator (va akkumulyator buferi) qolmadi — Dispetcher abadiy quvvatsiz.`;
        break;
      case "blackout-stuck":
        t = `BLACKOUT! Dispetcher quvvatsiz va hech bir yurish uni qayta ulay olmaydi.`;
        break;
      case "move-limit": {
        const sc = r.score!;
        t = `${RULES.moveLimit} yurish tugadi. Ta'minlangan MVt: Janub ${sc.supply.w}, Shimol ${sc.supply.b}. ${
          r.winner ? `${SIDE_NAME[r.winner]} g'alaba qozondi.` : "Durang."
        }`;
        break;
      }
      case "stalemate":
        t = "Pat: Dispetcher xavf ostida emas, ammo yurish qolmadi — durang.";
        break;
      case "repetition":
        t = "Bir xil holat 3 marta takrorlandi — durang.";
        break;
      case "fifty-move":
        t = "50 yurish davomida piyoda yurmadi va olish bo'lmadi — durang.";
        break;
      case "insufficient":
        t = "Mat qo'yishga yetarli figura qolmadi — durang.";
        break;
      case "mutual-blackout":
        t = "Ikkala tomon bir vaqtda blackoutga tushdi — durang.";
        break;
      default:
        t = "O'yin tugadi.";
    }
    notes.push({ prio: 100, text: t });
  } else if (A1.check) {
    notes.push({ prio: 90, text: `Dispetcherga xavf! ${SIDE_NAME[you]} markazi hujum ostida.` });
  }

  if (!after.result && after.options.powerRules) {
    // ---- Quvvat o'zgarishlari ----
    const sup = (sq: number) => sq; // o'zgarmas belgi (o'qilishi uchun)
    void sup;
    const lost: { color: Color; kind: number; sq: number; viaLep: boolean }[] = [];
    const gained: { color: Color; kind: number; sq: number }[] = [];
    const capSq = mv.kind === "ep" ? (mv.to & 7) + (mv.from & 56) : mv.to;
    for (let s = 0; s < 64; s++) {
      const p = before.board[s];
      if (!p) continue;
      if (cap && s === capSq && p !== piece) continue; // olingan figura
      let ns = s;
      if (s === mv.from) ns = mv.to;
      else if (mv.kind === "castle-k" && s === mv.to + 1) ns = mv.to - 1;
      else if (mv.kind === "castle-q" && s === mv.to - 2) ns = mv.to + 1;
      const was = A0.powered[s] === 1;
      const now = A1.powered[ns] === 1;
      const c = colorOf(p);
      const k = kindOf(p);
      if (was && !now) lost.push({ color: c, kind: k, sq: ns, viaLep: viaRookLine(before, s) });
      else if (!was && now) gained.push({ color: c, kind: k, sq: ns });
    }
    const lostOpp = lost.filter((x) => x.color === you);
    const lostOwn = lost.filter((x) => x.color === me);
    const groupText = (list: { kind: number; sq: number }[]): string =>
      list
        .slice(0, 3)
        .map((x) => `${PIECE_SHORT[x.kind]} ${sqName(x.sq)}`)
        .join(", ") + (list.length > 3 ? ` va yana ${list.length - 3} ta` : "");
    for (const [list, own] of [
      [lostOpp, false],
      [lostOwn, true],
    ] as const) {
      if (!list.length) continue;
      const lep = list.some((x) => x.viaLep);
      const head = lep ? "LEP uzildi" : "Ulanish uzildi";
      const verb = list.length === 1 ? "orolga aylandi" : "orolga aylandi";
      notes.push({
        prio: own ? 78 : 82,
        text: `${head}: ${groupText(list)} ${verb} va yura olmaydi${own ? " (o'zingizning figuralaringiz!)" : ""}.`,
      });
    }
    if (gained.length) {
      notes.push({ prio: 66, text: `Ulanish tiklandi: ${groupText(gained)} yana quvvatli.` });
    }

    // ---- Dispetcher / blackout taymeri ----
    for (const c of ["w", "b"] as Color[]) {
      const t0 = before.blackout[c];
      const t1 = after.blackout[c];
      if (t1 !== null && t0 === null) {
        notes.push({
          prio: 88,
          text: `Dispetcher quvvatsiz qoldi! ${SIDE_NAME[c]} ${t1} yurish ichida uni qayta ulashi kerak, aks holda Blackout.`,
        });
      } else if (t1 !== null && t0 !== null && c === me && t1 < t0) {
        notes.push({ prio: 84, text: `Blackout taymeri: ${SIDE_NAME[c]}da ${t1} yurish qoldi!` });
      } else if (t1 === null && t0 !== null) {
        notes.push({ prio: 72, text: `${SIDE_NAME[c]} Dispetcherni qayta ulab, Blackoutdan qutuldi.` });
      }
    }

    // ---- Balans ----
    for (const c of ["w", "b"] as Color[]) {
      const o0 = A0.economy.overloaded[c];
      const o1 = A1.economy.overloaded[c];
      if (!o0 && o1) {
        notes.push({
          prio: 76,
          text: `${SIDE_NAME[c]} ORTIQCHA YUKLANDI: iste'mol ${fmt(A1.economy.consumption[c])} MVt > ishlab chiqarish ${fmt(A1.economy.production[c])} MVt. IES/LEP/Stansiya ko'pi bilan ${RULES.overload.maxSteps} katak yuradi.`,
        });
      } else if (o0 && !o1) {
        notes.push({ prio: 62, text: `${SIDE_NAME[c]} yuklanishdan chiqdi: quvvat balansi tiklandi.` });
      }
    }
    if (cap === QUEEN || cap === BISHOP) {
      const c = you;
      notes.push({
        prio: 74,
        text: `Generator yo'qotildi: ${SIDE_NAME[c]} ishlab chiqarishi ${A0.economy.production[c]} dan ${A1.economy.production[c]} MVt ga tushdi.`,
      });
    }

    // ---- Iste'molchi kataklar ----
    const changes: string[] = [];
    A1.supply.cells.forEach((cell, i) => {
      const old = A0.supply.cells[i];
      if (cell.owner !== old.owner && cell.owner) {
        changes.push(`${cell.kind === "city" ? "Shahar" : "Zavod"} (${sqName(cell.sq)}) ${SIDE_NAME[cell.owner]}ga ulandi: +${cell.mw} MVt`);
      }
    });
    if (changes.length) notes.push({ prio: 50, text: changes.slice(0, 2).join("; ") + "." });
  }

  // Tanlash: 2 jumladan oshmasin
  const sorted = notes.sort((x, y) => y.prio - x.prio);
  const out: string[] = [];
  if (after.result) {
    out.push(sorted[0].text);
    out.push(base);
  } else {
    out.push(base);
    if (sorted[0]) out.push(sorted[0].text);
  }
  return out.slice(0, 2);
}

/** Figura oldingi holatda faqat uzoq Rux (LEP) chizig'i orqali ulanganmi? */
function viaRookLine(st: GameState, s: number): boolean {
  const p = st.board[s];
  const c = colorOf(p);
  let hasShort = false;
  let hasLep = false;
  for (let t = 0; t < 64; t++) {
    if (t === s || !st.board[t] || !isColor(st.board[t], c)) continue;
    if (!isLinked(st.board, s, t)) continue;
    const d = cheb(s, t);
    if (d <= RULES.connection.maxDistance) hasShort = true;
    else if (kindOf(st.board[s]) === ROOK || kindOf(st.board[t]) === ROOK) {
      if (FILE[s] === FILE[t] || RANK[s] === RANK[t]) hasLep = true;
    } else hasShort = true;
  }
  return hasLep && !hasShort;
}

/** Yurish ro'yxati uchun: SAN + izoh */
export function describeMove(before: GameState, mv: Move, after: GameState): { san: string; notes: string[] } {
  return { san: moveToSan(before, mv, after), notes: explainMove(before, mv, after) };
}
