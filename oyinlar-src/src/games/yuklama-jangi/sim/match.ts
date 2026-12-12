// Avto-o'yin: kompyuter raqiblar o'zaro va "buzuvchi" strategiyalar bilan. Kalibrlash va testlar uchun.
import {
  aiDraftAction, aiPlanAction, apply, createGame, exploitPlan, nextPlanAction, standings, defaultSettings,
  type AiLevel, type BotKind, type GameState, type PlanCache, type Settings,
} from "../engine";

/** "nobuy" — o'rta darajali rejalashtirish, lekin bozorda hech narsa sotib olmaydi (investitsiya foydaliligini o'lchash uchun). */
export type Controller = AiLevel | BotKind | "nobuy";
const isBot = (c: Controller): c is BotKind => c === "idle" || c === "withhold" || c === "baseload";

export interface MatchOut {
  state: GameState;
  winner: number;
  capital: number[];
  profitsByRound: number[][];
  ens: number[];
  reliability: number[];
  collapses: number;
}

export function playMatch(seed: string, ctrls: Controller[], settings?: Partial<Settings>, hook?: (st: GameState) => void): MatchOut {
  const s: Settings = { ...defaultSettings(ctrls.length), ...settings, nFirms: ctrls.length };
  let st = createGame(seed, s);
  const step = (a: Parameters<typeof apply>[1]) => {
    const r = apply(st, a);
    if (!r.ok) throw new Error(`${a.t}: ${r.error} (round ${st.round}, phase ${st.phase})`);
    st = r.state;
  };
  let guard = 0;
  while (st.phase !== "final" && guard++ < 5000) {
    if (st.phase === "draft") {
      while (st.turn !== null) {
        const f = st.turn;
        const c = ctrls[f];
        step(isBot(c) || c === "nobuy" ? { t: "pass", firm: f } : aiDraftAction(st, f, c));
      }
      step({ t: "advancePhase" });
    } else if (st.phase === "plan") {
      const caches = ctrls.map(() => ({ value: null as PlanCache | null, recomputes: 0 }));
      const botPlans = new Map<number, ReturnType<typeof exploitPlan>>();
      let g2 = 0;
      while (st.turn !== null && g2++ < 400) {
        const f = st.turn;
        const c = ctrls[f];
        if (isBot(c)) {
          if (!botPlans.has(f)) botPlans.set(f, exploitPlan(st, f, c));
          step(nextPlanAction(st, f, botPlans.get(f)!));
        } else step(aiPlanAction(st, f, c === "nobuy" ? "medium" : c, caches[f]));
      }
      step({ t: "advancePhase", force: true });
      hook?.(st);
    } else step({ t: "advancePhase" });
  }
  const stand = standings(st);
  return {
    state: st,
    winner: stand[0].firm,
    capital: st.firms.map((f) => f.capital),
    profitsByRound: st.history.map((h) => h.profits),
    ens: st.history.map((h) => h.ens),
    reliability: st.history.map((h) => h.reliability),
    collapses: st.history.filter((h) => h.collapse).length,
  };
}
