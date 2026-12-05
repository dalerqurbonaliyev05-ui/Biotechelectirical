// Web Worker: kompyuter raqib hisoblashi UI ni qotirmaydi.
import { searchBest } from "./ai";
import type { AiLevel } from "./rules.config";
import type { GameState } from "./types";

export interface AiRequest {
  id: number;
  state: GameState;
  level: AiLevel;
}

self.onmessage = (e: MessageEvent<AiRequest>) => {
  const { id, state, level } = e.data;
  try {
    const info = searchBest(state, level);
    (self as unknown as Worker).postMessage({ id, ok: true, info });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
