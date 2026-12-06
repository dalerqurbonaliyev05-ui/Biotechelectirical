// Kompyuter raqib so'rovi: Web Worker orqali (UI qotmaydi), ishlamasa asosiy oqimda.
import type { AiLevel, PlanCache } from "../engine/ai";
import type { Action, GameState } from "../engine/types";
import type { AiRequest, AiResponse } from "./ai.worker";

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, (r: AiResponse) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    const w = new Worker(new URL("./ai.worker.ts", import.meta.url));
    w.onmessage = (e: MessageEvent<AiResponse>) => {
      const cb = waiting.get(e.data.id);
      if (cb) { waiting.delete(e.data.id); cb(e.data); }
    };
    w.onerror = () => {
      // worker buzildi — barcha kutayotganlarni asosiy oqimga o'tkazamiz
      worker = null;
      for (const [id, cb] of waiting) { waiting.delete(id); cb({ id, ok: false, error: "worker" }); }
    };
    worker = w;
  } catch {
    worker = null;
  }
  return worker;
}

/** Daraja bo'yicha vaqt chegarasi (ms). */
export const LIMIT_MS: Record<AiLevel, number> = { easy: 400, medium: 2500, strong: 7000 };

export async function requestAi(
  st: GameState,
  firm: number,
  level: AiLevel,
  cache: { value: PlanCache | null; recomputes: number },
  batch: boolean,
): Promise<Action[]> {
  const req = { state: st, firm, level, cache, batch, limitMs: LIMIT_MS[level] };
  const w = getWorker();
  if (w) {
    const id = nextId++;
    const r = await new Promise<AiResponse>((res) => { waiting.set(id, res); w.postMessage({ id, ...req } satisfies AiRequest); });
    if (r.ok && r.actions) {
      if (r.cache) { cache.value = r.cache.value; cache.recomputes = r.cache.recomputes; }
      return r.actions;
    }
  }
  const { solve } = await import("./ai.worker");
  return solve(req).actions;
}
