// Mahalliy o'yin sessiyasi: action log + deterministik dvigatel = qayta tiklanadigan holat.
import { replay, apply, defaultSettings, type CreateOpts } from "../engine/game";
import { AI_LEVEL_NAME, type AiLevel } from "../engine/ai";
import type { Action, GameState, Settings, UnitKind } from "../engine/types";

export type Controller = "human" | AiLevel;

export interface SessionOpts {
  startUnits?: UnitKind[][];
  skipDraft?: boolean;
  round?: number;
  startCapital?: number;
}

export interface Session {
  v: 1;
  seed: string;
  settings: Settings;
  ctrl: Controller[];
  names: string[];
  actions: Action[];
  opts?: SessionOpts;
  /** O'quv darajasi raqami (1..4) yoki 0 */
  tutorial?: number;
}

export const SESSION_KEY = "yj:session:v1";

export const ctrlName = (c: Controller) => (c === "human" ? "O'yinchi" : `Kompyuter (${AI_LEVEL_NAME[c]})`);

export function newSeed(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
}

export function makeSession(o: { ctrl: Controller[]; names?: string[]; planMode?: Settings["planMode"]; rounds?: number; seed?: string; opts?: SessionOpts; tutorial?: number }): Session {
  const n = o.ctrl.length;
  const settings: Settings = { ...defaultSettings(n), planMode: o.planMode ?? "sequential", rounds: o.rounds ?? 6, ...(o.tutorial ? { tutorial: o.tutorial } : {}) };
  const names = o.names ?? o.ctrl.map((c, i) => (c === "human" ? `Kompaniya ${String.fromCharCode(65 + i)}` : `Kompyuter ${String.fromCharCode(65 + i)}`));
  return { v: 1, seed: o.seed ?? newSeed(), settings, ctrl: o.ctrl, names, actions: [], opts: o.opts, tutorial: o.tutorial };
}

export const createOptsOf = (s: Session): CreateOpts => ({ names: s.names, ...(s.opts ?? {}) });

export function stateOf(s: Session): GameState {
  return replay(s.seed, s.settings, s.actions, createOptsOf(s));
}

export function isSession(x: unknown): x is Session {
  if (!x || typeof x !== "object") return false;
  const s = x as Session;
  return s.v === 1 && typeof s.seed === "string" && Array.isArray(s.actions) && Array.isArray(s.ctrl) && !!s.settings;
}

export { apply };
