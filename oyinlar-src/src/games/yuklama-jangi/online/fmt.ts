// Sinf rejimi yordamchilari: vaqt, CSV, o'rinlar.
import { standings } from "../engine/game";
import type { GameState } from "../engine/types";
import { rolesLabel } from "./roles";
import type { MemberDoc, RoomDoc } from "./types";

export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

const q = (x: string | number) => `"${String(x).replace(/"/g, '""')}"`;

/** Natijalar CSV: raund-jamoa jadvali + a'zolar + yakuniy o'rin. */
export function resultsCsv(room: RoomDoc, st: GameState, members: MemberDoc[]): string {
  const names = room.teamNames;
  const rank = new Map(standings(st).map((x) => [x.firm, x.rank]));
  const rows: string[] = [];
  rows.push(["Xona", room.code, "Raundlar", room.settings.rounds, "Rejim", room.settings.planMode === "closed" ? "yopiq" : "ketma-ket"].map(q).join(","));
  rows.push("");
  rows.push(["Raund", "Jamoa", "Foyda (PB)", "Jami foyda (PB)", "Yetishmagan energiya (MVt·s)", "Ishonchlilik (%)", "Tizim qulashi", "O'rtacha narx (PB)", "A'zolar"].map(q).join(","));
  const cap = st.firms.map(() => 0);
  st.history.forEach((h) => {
    h.profits.forEach((p, i) => {
      cap[i] += p;
      const ppl = members.filter((m) => m.team === i).map((m) => `${m.name} (${rolesLabel(m.roles)})`).join("; ");
      rows.push([h.round, names[i], Math.round(p), Math.round(cap[i]), h.ens.toFixed(1), h.reliability.toFixed(1), h.collapse ? "ha" : "yo'q", h.avgPrice.toFixed(1), ppl].map(q).join(","));
    });
  });
  rows.push("");
  rows.push(["Yakuniy o'rin", "Jamoa", "Kapital (PB)", "Jami foyda (PB)", "ENS uchun ayb"].map(q).join(","));
  st.firms.forEach((f, i) => rows.push([rank.get(i) ?? "", names[i], Math.round(f.capital), Math.round(f.profitTotal), f.blame.toFixed(1)].map(q).join(",")));
  return "﻿" + rows.join("\r\n");
}

export function downloadText(name: string, text: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const joinUrl = (code: string) => `${window.location.origin}${window.location.pathname}#sinf/${code}`;
