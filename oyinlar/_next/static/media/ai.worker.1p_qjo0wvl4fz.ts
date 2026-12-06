// Web Worker: kompyuter raqib hisoblashi UI ni qotirmaydi. Vaqt chegarasi bilan.
import { aiClosedPlan, aiStep, nextPlanAction, withTimeLimit, type AiLevel, type PlanCache } from "../engine/ai";
import { apply } from "../engine/game";
import type { Action, GameState } from "../engine/types";

export interface AiRequest {
  id: number;
  state: GameState;
  firm: number;
  level: AiLevel;
  cache: { value: PlanCache | null; recomputes: number };
  batch: boolean;
  limitMs: number;
}
export interface AiResponse {
  id: number;
  ok: boolean;
  actions?: Action[];
  cache?: AiRequest["cache"];
  error?: string;
}

/** Bitta so'rovni bajaradi (worker ichida ham, asosiy oqimda zaxira sifatida ham ishlatiladi). */
export function solve(r: Omit<AiRequest, "id">): { actions: Action[]; cache: AiRequest["cache"] } {
  const { state: st, firm, level, batch, limitMs } = r;
  const cache = r.cache;
  return withTimeLimit(limitMs, () => {
    if (!batch) return { actions: [aiStep(st, firm, level, cache)], cache };
    const plan = aiClosedPlan(st, firm, level);
    const out: Action[] = [];
    let cur = st;
    for (let i = 0; i < 80; i++) {
      const a = nextPlanAction(cur, firm, plan);
      out.push(a);
      const res = apply(cur, a);
      if (!res.ok) break;
      cur = res.state;
      if (a.t === "pass") break;
    }
    if (!out.length || out[out.length - 1].t !== "pass") out.push({ t: "pass", firm });
    return { actions: out, cache };
  });
}

if (typeof self !== "undefined" && typeof (self as unknown as { document?: unknown }).document === "undefined") {
  self.onmessage = (e: MessageEvent<AiRequest>) => {
    const { id, ...rest } = e.data;
    try {
      const out = solve(rest);
      (self as unknown as Worker).postMessage({ id, ok: true, actions: out.actions, cache: out.cache } satisfies AiResponse);
    } catch (err) {
      (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) } satisfies AiResponse);
    }
  };
}
