// Yutuq nishonlari: o'yin oxirida (history asosida) hisoblanadi.
import { standings } from "../engine/game";
import type { GameState } from "../engine/types";

export function badgesOf(st: GameState): string[][] {
  const n = st.firms.length;
  const out: string[][] = Array.from({ length: n }, () => []);
  const st2 = standings(st);
  out[st2[0].firm].push("G'olib");
  const bestProfit = st.firms.reduce((b, f, i) => (f.profitTotal > st.firms[b].profitTotal ? i : b), 0);
  out[bestProfit].push("Eng katta foyda");
  const minBlame = st.firms.reduce((b, f, i) => (f.blame < st.firms[b].blame ? i : b), 0);
  if (st.firms.some((f) => f.blame > 0)) out[minBlame].push("Eng ishonchli dispetcher");
  else st.firms.forEach((_, i) => out[i].push("Yetishmovchiliksiz"));
  if (st.history.length) {
    const bigRound = st.history.reduce((best, h) => {
      const m = Math.max(...h.profits);
      return m > best.v ? { v: m, i: h.profits.indexOf(m) } : best;
    }, { v: -Infinity, i: 0 });
    out[bigRound.i].push("Eng yaxshi raund");
  }
  const noCollapse = st.history.every((h) => !h.collapse);
  if (noCollapse && st.history.length >= 3) st.firms.forEach((_, i) => out[i].push("Tizim qulamadi"));
  return out;
}
