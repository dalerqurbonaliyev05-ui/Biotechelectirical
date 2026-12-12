// npx tsx src/games/yuklama-jangi/sim/par.ts <a> <b> [matches=100] [extra,firms] [settingsJSON]
import { spawn } from "node:child_process";
import { RULES } from "../engine";
import type { Agg } from "./chunk";

async function main() {
  const [a = "medium", b = "medium", nStr = "100", extra = "-", settings] = process.argv.slice(2);
  const ctrls = [a, b, ...(extra !== "-" ? extra.split(",") : [])];
  const N = Number(nStr);
  const W = 4;
  const per = Math.ceil(N / W);
  const t0 = Date.now();
  const jobs: Promise<Agg>[] = [];
  for (let w = 0; w < W; w++) {
    const from = w * per, to = Math.min(N, from + per);
    if (from >= to) continue;
    jobs.push(new Promise((res, rej) => {
      const args = ["tsx", "src/games/yuklama-jangi/sim/chunk.ts", ctrls.join(","), String(from), String(to)];
      if (settings) args.push(settings);
      const p = spawn("npx", args, { stdio: ["ignore", "pipe", "inherit"] });
      let out = "";
      p.stdout.on("data", (d) => (out += d));
      p.on("close", () => { const line = out.split("\n").find((l) => l.startsWith("@@")); if (line) res(JSON.parse(line.slice(2)));
        else rej(new Error("no output: " + out)); });
    }));
  }
  const all = await Promise.all(jobs);
  const g = all.reduce((x, y) => ({
    n: x.n + y.n, wins: x.wins.map((v, i) => v + y.wins[i]), caps: x.caps.map((v, i) => v + y.caps[i]), profitSum: x.profitSum + y.profitSum,
    profitCnt: x.profitCnt + y.profitCnt, ensSum: x.ensSum + y.ensSum, collapses: x.collapses + y.collapses, rounds: x.rounds + y.rounds,
    perRound: y.perRound.map((v, i) => v + (x.perRound[i] ?? 0)), cnt: y.cnt.map((v, i) => v + (x.cnt[i] ?? 0)), relSum: x.relSum + y.relSum, firstWins: 0,
  }));
  console.log(`${ctrls.join(" vs ")}  matches=${g.n}  time=${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log("wins by seat:", g.wins.map((w) => ((100 * w) / g.n).toFixed(1) + "%").join("  "));
  console.log("avg final capital:", g.caps.map((c) => Math.round(c / g.n)).join("  "));
  console.log(`avg profit/round/firm: ${(g.profitSum / g.profitCnt).toFixed(0)} = ${((100 * g.profitSum) / g.profitCnt / RULES.startCapital).toFixed(1)}% of start capital`);
  console.log("by round:", g.perRound.map((p, r) => (p / g.cnt[r]).toFixed(0)).join(" "));
  console.log(`avg ENS/round: ${(g.ensSum / g.rounds).toFixed(1)} MWh  reliability ${(g.relSum / g.rounds).toFixed(1)}%  collapses: ${((100 * g.collapses) / g.rounds).toFixed(1)}% of rounds`);
}
void main();
