// Sinf rejimi: Firestore hujjatlari turlari.
import type { Action, PlanMode, Window } from "../engine/types";

/** D — Dispetcher, S — Stansiya muhandisi, P — Prognoz va qayta tiklanuvchi muhandisi, I — Iqtisodchi */
export type RoleId = "D" | "S" | "P" | "I";

export interface ClassSettings {
  rounds: number;
  planMode: PlanMode;
  nTeams: number;
  /** Faza vaqtlari, soniya (0 — cheksiz) */
  draftSec: number;
  planSec: number;
  operateSec: number;
  settleSec: number;
  /** Ketma-ket rejimda bitta navbat vaqti (soniya, 0 — cheksiz) */
  turnSec: number;
  assign: "auto" | "manual";
}

export interface RoomDoc {
  code: string;
  hostUid: string;
  status: "lobby" | "playing" | "finished";
  seed: string;
  settings: ClassSettings;
  teamNames: string[];
  paused: boolean;
  pausedLeft: number | null;
  /** `${raund}:${faza}` — o'qituvchi shuni yozadi, muddat shunga bog'liq */
  phaseKey: string;
  phaseDeadline: number | null;
  createdAt: number;
}

export interface MemberDoc {
  uid: string;
  name: string;
  team: number | null;
  roles: RoleId[];
  /** Shu qiymat joriy phaseKey ga teng bo'lsa — «Tayyorman» bosilgan */
  readyKey: string;
  joinedAt: number;
  /** Server vaqti (ms) — onlayn belgisi va soat farqi uchun */
  ping: number;
}

export interface LogEntry {
  seq: number;
  by: string;
  at: number;
  a: Action;
}

export interface PlanDoc {
  round: number;
  team: number;
  windows: Record<string, Window[]>;
  submitted: boolean;
  rev: number;
  by: string;
}

export type Proposal =
  | { type: "window"; unit: string; index: number; window: Window | null }
  | { type: "buy"; offer: string };

export interface ChatDoc {
  id: string;
  team: number;
  by: string;
  name: string;
  role: string;
  text: string;
  kind: "msg" | "proposal";
  proposal?: Proposal;
  status?: "open" | "done" | "dismissed";
  at: number;
}

export const DEFAULT_CLASS: ClassSettings = {
  rounds: 6,
  planMode: "closed",
  nTeams: 2,
  draftSec: 90,
  planSec: 240,
  operateSec: 40,
  settleSec: 75,
  turnSec: 60,
  assign: "auto",
};
