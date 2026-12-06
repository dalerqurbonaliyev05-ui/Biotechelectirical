// O'qituvchi avtomatikasi: faza muddatlari, navbat vaqti, yopiq rejalarni ochish, o'yinni tugatish.
// Sof funksiya (soat tashqaridan beriladi) — sinash oson.
import { draftComplete, planComplete } from "../engine/game";
import type { Action, GameState } from "../engine/types";
import { phaseKeyOf } from "./client";
import type { MemberDoc, RoomDoc } from "./types";

export type HostStep =
  | { kind: "none" }
  | { kind: "setPhase"; phaseKey: string; deadline: number | null }
  | { kind: "act"; action: Action }
  | { kind: "reveal" }
  | { kind: "finish" };

export interface HostCtx {
  room: RoomDoc;
  st: GameState;
  members: MemberDoc[];
  now: number;
  /** Joriy navbat qachondan beri (ms, server vaqti) kutilmoqda */
  turnSince: number;
}

export const ONLINE_MS = 60_000;

export function phaseSeconds(room: RoomDoc, phase: GameState["phase"]): number {
  const s = room.settings;
  return phase === "draft" ? s.draftSec : phase === "plan" ? s.planSec : phase === "operate" ? s.operateSec : phase === "settle" ? s.settleSec : 0;
}

/** Jamoa «tayyor»mi: onlayn a'zolarning hammasi tayyorman bosgan (onlayn a'zo bo'lmasa — to'sqinlik qilmaydi). */
export function teamsReady(room: RoomDoc, members: MemberDoc[], now: number): boolean {
  if (!members.some((m) => m.team !== null && now - m.ping < ONLINE_MS)) return false;
  for (let t = 0; t < room.settings.nTeams; t++) {
    const online = members.filter((m) => m.team === t && now - m.ping < ONLINE_MS);
    if (online.length && !online.every((m) => m.readyKey === room.phaseKey)) return false;
  }
  return true;
}

export function hostStep(c: HostCtx): HostStep {
  const { room, st, members, now } = c;
  if (room.status !== "playing") return { kind: "none" };
  if (st.phase === "final") return { kind: "finish" };
  if (room.paused) return { kind: "none" };
  const key = phaseKeyOf(st);
  if (room.phaseKey !== key) {
    const sec = phaseSeconds(room, st.phase);
    return { kind: "setPhase", phaseKey: key, deadline: sec > 0 ? now + sec * 1000 : null };
  }
  const expired = room.phaseDeadline !== null && now >= room.phaseDeadline;
  const seq = st.settings.planMode === "sequential";
  const turnLate = room.settings.turnSec > 0 && now - c.turnSince > room.settings.turnSec * 1000;

  switch (st.phase) {
    case "draft":
      if (draftComplete(st)) return { kind: "act", action: { t: "advancePhase" } };
      if (expired) return { kind: "act", action: { t: "advancePhase", force: true } };
      if (turnLate && st.turn !== null) return { kind: "act", action: { t: "pass", firm: st.turn } };
      return { kind: "none" };
    case "plan":
      if (seq) {
        if (planComplete(st)) return { kind: "act", action: { t: "advancePhase" } };
        if (expired) return { kind: "act", action: { t: "advancePhase", force: true } };
        if (turnLate && st.turn !== null) return { kind: "act", action: { t: "pass", firm: st.turn } };
        return { kind: "none" };
      }
      if (planComplete(st) || expired) return { kind: "reveal" };
      return { kind: "none" };
    case "operate":
    case "settle":
      if (expired || teamsReady(room, members, now)) return { kind: "act", action: { t: "advancePhase" } };
      return { kind: "none" };
    default:
      return { kind: "none" };
  }
}
