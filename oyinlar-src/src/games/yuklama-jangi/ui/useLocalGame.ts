"use client";
// Mahalliy o'yin: sessiya localStorage da, kompyuter raqiblar navbat bo'yicha o'ynaydi.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStored, writeJSON } from "@/lib/games/storage";
import { apply, currentActor } from "../engine/game";
import type { PlanCache } from "../engine/ai";
import type { Action, GameState } from "../engine/types";
import { requestAi } from "./aiClient";
import { SESSION_KEY, isSession, stateOf, type Session } from "./session";

export interface LocalGame {
  session: Session | null;
  state: GameState | null;
  start: (s: Session) => void;
  quit: () => void;
  /** Action ni qo'llaydi; xato bo'lsa matn qaytaradi */
  act: (a: Action) => string | null;
  /** Kompyuter hozir o'ylayaptimi */
  thinking: number | null;
  /** Yopiq rejimda qurilmani uzatish pardasi: shu firma uchun */
  curtain: number | null;
  clearCurtain: () => void;
  /** Hozir ekran qaysi firma nazarida (odam) */
  viewer: number;
}

const NONE: Session | null = null;

export function useLocalGame(): LocalGame {
  const stored = useStored<Session | null>(SESSION_KEY, NONE);
  const session = isSession(stored) ? stored : null;
  const state = useMemo(() => (session ? stateOf(session) : null), [session]);
  const [thinking, setThinking] = useState<number | null>(null);
  const [seen, setSeen] = useState<string>("");
  const caches = useRef<Map<string, { value: PlanCache | null; recomputes: number }>>(new Map());
  const sessionRef = useRef(session);
  useEffect(() => { sessionRef.current = session; }, [session]);

  const commit = useCallback((a: Action | Action[]): string | null => {
    const s = sessionRef.current;
    if (!s) return "Sessiya yo'q";
    let st = stateOf(s);
    const list = Array.isArray(a) ? a : [a];
    const good: Action[] = [];
    for (const x of list) {
      const r = apply(st, x);
      if (!r.ok) return good.length ? null : r.error;
      st = r.state;
      good.push(x);
    }
    const next: Session = { ...s, actions: [...s.actions, ...good] };
    sessionRef.current = next;
    writeJSON(SESSION_KEY, next);
    return null;
  }, []);

  const start = useCallback((s: Session) => {
    caches.current.clear();
    sessionRef.current = s;
    writeJSON(SESSION_KEY, s);
    setSeen("");
  }, []);
  const quit = useCallback(() => {
    sessionRef.current = null;
    writeJSON<Session | null>(SESSION_KEY, null);
  }, []);

  // ---- kompyuter harakatlari ----
  const actorKey = state ? `${state.round}|${state.phase}|${state.turn}|${session!.actions.length}` : "";
  useEffect(() => {
    if (!session || !state) return;
    const st = state;
    const closed = st.settings.planMode === "closed";
    let cancelled = false;

    const run = async (firm: number, batch: boolean) => {
      const level = session.ctrl[firm];
      if (level === "human") return;
      setThinking(firm);
      const key = `${st.round}|${firm}`;
      let cache = caches.current.get(key);
      if (!cache) { cache = { value: null, recomputes: 0 }; caches.current.set(key, cache); }
      const t0 = Date.now();
      const actions = await requestAi(st, firm, level, cache, batch);
      const wait = Math.max(0, 650 - (Date.now() - t0));
      await new Promise((r) => setTimeout(r, wait));
      if (cancelled) return;
      setThinking(null);
      commit(actions);
    };

    if (st.phase === "draft" && st.turn !== null && session.ctrl[st.turn] !== "human") {
      void run(st.turn, false);
    } else if (st.phase === "plan" && !closed && st.turn !== null && session.ctrl[st.turn] !== "human") {
      void run(st.turn, false);
    } else if (st.phase === "plan" && closed) {
      const f = st.firms.findIndex((x, i) => !x.submitted && session.ctrl[i] !== "human");
      if (f >= 0) void run(f, true);
    }
    return () => { cancelled = true; setThinking(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorKey]);

  // ---- "qurilmani uzating" pardasi (yopiq rejim, bir nechta odam) ----
  const humans = session ? session.ctrl.map((c, i) => (c === "human" ? i : -1)).filter((i) => i >= 0) : [];
  const closedHot = !!state && state.settings.planMode === "closed" && state.phase === "plan" && humans.length > 1;
  const activeHuman = closedHot ? (humans.find((i) => !state!.firms[i].submitted) ?? -1) : -1;
  const curtainKey = closedHot && activeHuman >= 0 ? `${state!.round}|${activeHuman}` : "";
  const curtain = curtainKey && curtainKey !== seen ? activeHuman : null;

  // viewer
  let viewer = humans[0] ?? 0;
  if (state) {
    if (state.phase === "draft" || (state.phase === "plan" && !closedHot)) {
      const actor = currentActor(state);
      if (actor !== null && session!.ctrl[actor] === "human") viewer = actor;
      else if (humans.length === 1) viewer = humans[0];
      else viewer = actor !== null && session!.ctrl[actor] === "human" ? actor : (state.phase === "plan" ? viewer : viewer);
    } else if (closedHot && activeHuman >= 0) viewer = activeHuman;
  }

  const act = useCallback((a: Action) => commit(a), [commit]);
  return { session, state, start, quit, act, thinking, curtain, clearCurtain: () => setSeen(curtainKey), viewer };
}
