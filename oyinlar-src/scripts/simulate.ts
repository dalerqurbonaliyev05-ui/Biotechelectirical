// Simulyatsiya: tasodifiy-vs-tasodifiy va AI-vs-AI o'yinlar. Balansni tekshirish uchun.
//   npm run simulate                 — 200 tasodifiy + 20 AI (standart va kengaytirilgan)
//   npm run simulate -- random 500   — faqat tasodifiy, 500 o'yin
//   npm run simulate -- ai 10 medium 300   — 10 AI o'yin, daraja, yurish uchun ms
import { searchBest } from "../lib/shaxmat/ai";
import { applyMove, newGame } from "../lib/shaxmat/game";
import { legalMoves } from "../lib/shaxmat/moves";
import { RULES, type AiLevel } from "../lib/shaxmat/rules.config";
import type { GameState, Options } from "../lib/shaxmat/types";

function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Stat {
  plies: number;
  winner: "w" | "b" | null;
  reason: string;
  firstBlackout: number; // birinchi marta Dispetcher quvvatsiz qolgan ply (yoki -1)
  maxOverloadPlies: number;
  score?: { w: number; b: number };
}

function playGame(options: Options, pick: (st: GameState) => { from: number; to: number; promo?: number } | null): Stat {
  let st = newGame(options);
  let plies = 0;
  let firstBlackout = -1;
  const overload = 0;
  while (!st.result && plies < 400) {
    const m = pick(st);
    if (!m) throw new Error("Yurish topilmadi, lekin o'yin tugamagan");
    st = applyMove(st, m);
    plies++;
    if (firstBlackout < 0 && (st.blackout.w !== null || st.blackout.b !== null)) firstBlackout = plies;
  }
  void overload;
  const r = st.result;
  return {
    plies,
    winner: r?.winner ?? null,
    reason: r?.reason ?? "cheksiz",
    firstBlackout,
    maxOverloadPlies: 0,
    score: r?.score ? { w: r.score.supply.w, b: r.score.supply.b } : undefined,
  };
}

function report(title: string, stats: Stat[]): void {
  const n = stats.length;
  const byReason = new Map<string, number>();
  let w = 0;
  let b = 0;
  let d = 0;
  for (const s of stats) {
    byReason.set(s.reason, (byReason.get(s.reason) ?? 0) + 1);
    if (s.winner === "w") w++;
    else if (s.winner === "b") b++;
    else d++;
  }
  const lens = stats.map((s) => s.plies).sort((x, y) => x - y);
  const avg = lens.reduce((x, y) => x + y, 0) / n;
  const early = stats.filter((s) => s.plies <= 6 && s.reason !== "stalemate").length;
  const early20 = stats.filter((s) => s.plies <= 20).length;
  const bl = stats.filter((s) => s.firstBlackout >= 0).length;
  console.log(`\n=== ${title} (${n} o'yin) ===`);
  console.log(`G'alaba: Janub ${w} (${((100 * w) / n).toFixed(0)}%), Shimol ${b} (${((100 * b) / n).toFixed(0)}%), durang ${d} (${((100 * d) / n).toFixed(0)}%)`);
  console.log(`Uzunlik (ply): o'rtacha ${avg.toFixed(1)}, medianа ${lens[n >> 1]}, min ${lens[0]}, max ${lens[n - 1]}; ≤6 ply: ${early}, ≤20 ply: ${early20}`);
  console.log(`Taymer ishga tushgan o'yinlar: ${bl}/${n}`);
  console.log("Sabablar:", [...byReason.entries()].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}=${v}`).join(", "));
}

function runRandom(count: number, options: Options, seed: number): Stat[] {
  const rng = mulberry32(seed);
  const out: Stat[] = [];
  for (let i = 0; i < count; i++) {
    out.push(
      playGame(options, (st) => {
        const moves = legalMoves(st);
        return moves.length ? moves[Math.floor(rng() * moves.length)] : null;
      }),
    );
  }
  return out;
}

function runAi(count: number, options: Options, level: AiLevel, ms: number, seed: number): Stat[] {
  const rng = mulberry32(seed);
  const out: Stat[] = [];
  for (let i = 0; i < count; i++) {
    out.push(
      playGame(options, (st) => {
        // Xilma-xillik uchun birinchi 4 ply tasodifiy
        if (st.history.length <= 4) {
          const moves = legalMoves(st);
          return moves[Math.floor(rng() * moves.length)] ?? null;
        }
        return searchBest(st, level, { timeMs: ms, rng }).move;
      }),
    );
    process.stdout.write(".");
  }
  return out;
}

const args = process.argv.slice(2);
const mode = args[0] ?? "all";
const std: Options = { powerRules: true, extended: false };
const ext: Options = { powerRules: true, extended: true };
const classic: Options = { powerRules: false, extended: false };
const t0 = Date.now();

if (mode === "random" || mode === "all") {
  const n = Number(args[1] ?? 200);
  report("Tasodifiy vs tasodifiy — standart", runRandom(n, std, 1));
  report("Tasodifiy vs tasodifiy — kengaytirilgan", runRandom(n, ext, 2));
  report("Tasodifiy vs tasodifiy — klassik (powerRules: false)", runRandom(Math.min(n, 100), classic, 3));
}
if (mode === "ai" || mode === "all") {
  const n = Number(args[1] ?? 20);
  const level = (args[2] as AiLevel) ?? "medium";
  const ms = Number(args[3] ?? 250);
  report(`AI(${level}, ${ms}ms) vs AI — standart`, runAi(n, std, level, ms, 11));
  if (mode === "all") report(`AI(${level}, ${ms}ms) vs AI — kengaytirilgan`, runAi(n, ext, level, ms, 12));
}
console.log(`\nJami vaqt: ${((Date.now() - t0) / 1000).toFixed(1)} s. Konfig: moveLimit=${RULES.moveLimit}, blackoutMoves=${RULES.blackoutMoves}`);
