// Bitta jarayon: seed oralig'ini o'ynab, yig'ma natijani JSON qilib chiqaradi. par.ts shuni parallel chaqiradi.
import { playMatch, type Controller } from "./match";
import { AI_BUDGET, RULES, UNITS } from "../engine";

if (process.env.YJ_RULES) Object.assign(RULES, JSON.parse(process.env.YJ_RULES));
if (process.env.YJ_UNITS) for (const [k, v] of Object.entries(JSON.parse(process.env.YJ_UNITS) as Record<string, object>)) Object.assign((UNITS as Record<string, object>)[k], v);

if (process.env.YJ_EVALS) { AI_BUDGET.medium.climbEvals = AI_BUDGET.strong.climbEvals = Number(process.env.YJ_EVALS); }
if (process.env.YJ_EVALS_MED) AI_BUDGET.medium.climbEvals = Number(process.env.YJ_EVALS_MED);
if (process.env.YJ_EVALS_STR) AI_BUDGET.strong.climbEvals = Number(process.env.YJ_EVALS_STR);
if (process.env.YJ_SAMPLES) AI_BUDGET.strong.samples = Number(process.env.YJ_SAMPLES);
if (process.env.YJ_OPP) AI_BUDGET.strong.opponentRounds = Number(process.env.YJ_OPP);

export interface Agg {
  n: number; wins: number[]; caps: number[]; profitSum: number; profitCnt: number; ensSum: number; collapses: number; rounds: number;
  perRound: number[]; cnt: number[]; relSum: number; firstWins: number;
}

export function runChunk(ctrls: Controller[], from: number, to: number, settings?: object): Agg {
  const g: Agg = { n: 0, wins: ctrls.map(() => 0), caps: ctrls.map(() => 0), profitSum: 0, profitCnt: 0, ensSum: 0, collapses: 0, rounds: 0, perRound: [], cnt: [], relSum: 0, firstWins: 0 };
  for (let i = from; i < to; i++) {
    const m = playMatch(`sim-${i}`, ctrls, settings);
    g.n++;
    g.wins[m.winner]++;
    m.capital.forEach((c, f) => (g.caps[f] += c));
    m.profitsByRound.forEach((row, r) => {
      for (const p of row) { g.profitSum += p; g.profitCnt++; g.perRound[r] = (g.perRound[r] ?? 0) + p; g.cnt[r] = (g.cnt[r] ?? 0) + 1; }
    });
    g.ensSum += m.ens.reduce((x, y) => x + y, 0);
    g.collapses += m.collapses;
    g.rounds += m.ens.length;
    g.relSum += m.reliability.reduce((x, y) => x + y, 0);
  }
  return g;
}

if (process.argv[1] && /chunk\.ts$/.test(process.argv[1])) {
  const [ctrlStr, from, to, settingsStr] = process.argv.slice(2);
  console.log("@@" + JSON.stringify(runChunk(ctrlStr.split(",") as Controller[], Number(from), Number(to), settingsStr ? JSON.parse(settingsStr) : undefined)));
}
