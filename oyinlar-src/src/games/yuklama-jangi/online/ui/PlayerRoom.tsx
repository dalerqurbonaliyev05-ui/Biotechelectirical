"use client";
// O'quvchi tomoni: nik bilan qo'shilish, lobbi, jamoa rollari bo'yicha o'yin.
import { useMemo, useState } from "react";
import { money } from "../../engine/explain";
import { apply } from "../../engine/game";
import type { Action, GameState } from "../../engine/types";
import AnalysisView from "../../ui/AnalysisView";
import DraftView from "../../ui/DraftView";
import FinalView from "../../ui/FinalView";
import OperateView from "../../ui/OperateView";
import PlanView from "../../ui/PlanView";
import { FIRM_COLORS } from "../../ui/theme";
import { readJSON, writeJSON } from "@/lib/games/storage";
import { UNITS } from "../../engine/config";
import type { RoomClient, RoomView } from "../client";
import { ROLE_DUTY, ROLE_NAME, ROLE_SHORT, actionAllowed, hasRole, rolesLabel, unitRole } from "../roles";
import { mmss } from "../fmt";
import { LAST_ROOM_KEY, NICK_KEY } from "./ClassHome";
import { goClass, leaveClass, useCountdown, usePing } from "./hooks";
import TeamChat from "./TeamChat";
import type { RoleId } from "../types";
import s from "../../ui/yuklama.module.css";

const PHASES: { id: GameState["phase"]; label: string }[] = [
  { id: "draft", label: "1. Bozor" }, { id: "plan", label: "2. Rejalashtirish" }, { id: "operate", label: "3. Ish" }, { id: "settle", label: "4. Hisob-kitob" },
];

export default function PlayerRoom({ client, view }: { client: RoomClient; view: RoomView }) {
  usePing(client, !!view.me);
  const room = view.room;
  if (!room) return <p className={s.hint}>{view.error ?? "Xona yuklanmoqda…"}</p>;
  if (!view.me) return <JoinForm client={client} code={room.code} />;
  return <PlayerShell client={client} view={view} />;
}

function JoinForm({ client, code }: { client: RoomClient; code: string }) {
  const [name, setName] = useState(readJSON<string>(NICK_KEY, ""));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const n = name.trim().slice(0, 24);
    if (!n) { setErr("Ismingiz yoki laqabingizni yozing"); return; }
    setBusy(true);
    const e = await client.join(n);
    setBusy(false);
    if (e) { setErr(e); return; }
    writeJSON(NICK_KEY, n);
    writeJSON(LAST_ROOM_KEY, code);
  };
  return (
    <div className={s.card} style={{ maxWidth: 460, marginInline: "auto" }}>
      <span className={s.menuTag}>xona {code}</span>
      <h2>Xonaga qo&apos;shilish</h2>
      <div className={s.field}>
        <label htmlFor="yj-nick">Ismingiz (laqab)</label>
        <input id="yj-nick" className={s.input} value={name} maxLength={24} autoComplete="nickname" onChange={(e) => { setName(e.target.value); setErr(null); }} onKeyDown={(e) => e.key === "Enter" && void go()} />
      </div>
      {err && <p className={s.bad} role="alert">{err}</p>}
      <div className={s.choices}>
        <button type="button" className={`${s.tb} ${s.tbGo}`} disabled={busy} onClick={() => void go()}>Qo&apos;shilish</button>
        <button type="button" className={s.tb} onClick={() => goClass(null)}>Orqaga</button>
      </div>
    </div>
  );
}

function PlayerShell({ client, view }: { client: RoomClient; view: RoomView }) {
  const room = view.room!;
  const me = view.me!;
  const st = view.st;
  const [toast, setToast] = useState<string | null>(null);
  const flash = (e: string | null) => { if (e) { setToast(e); setTimeout(() => setToast(null), 4200); } };

  const head = (
    <div className={s.phases}>
      <span className={s.roundTag}>Xona {room.code}<small>{me.name}</small></span>
      {me.team !== null && <span className={s.phase}><span className={s.dot} style={{ background: FIRM_COLORS[me.team], marginRight: 6 }} />{room.teamNames[me.team]} · {rolesLabel(me.roles)}</span>}
      <button type="button" className={s.tb} style={{ marginLeft: "auto" }} onClick={() => leaveClass()}>Chiqish</button>
    </div>
  );

  if (room.status === "lobby" || !st) {
    return <div>{head}<WaitRoom client={client} view={view} /></div>;
  }
  if (me.team === null) {
    return (
      <div>{head}
        <div className={s.card}><h2>Jamoa kutilmoqda</h2><p className={s.muted}>O&apos;qituvchi sizni jamoaga biriktirishi kerak. Bu orada sinf ekranini kuzating.</p></div>
        {st.phase === "final" && <FinalView st={st} names={room.teamNames} onMenu={() => goClass(null)} />}
      </div>
    );
  }
  return <div>{head}<PlayerGame client={client} view={view} st={st} team={me.team} roles={me.roles} flash={flash} />{toast && <div className={s.toast} role="alert">{toast}</div>}</div>;
}

function WaitRoom({ client, view }: { client: RoomClient; view: RoomView }) {
  const room = view.room!;
  const me = view.me!;
  const mates = me.team === null ? [] : view.members.filter((m) => m.team === me.team);
  return (
    <div className={s.layout}>
      <div className={s.mainCol}>
        <div className={`${s.card} ${s.cardGlow}`}>
          <h2>{room.status === "lobby" ? "O'qituvchi o'yinni boshlashini kuting" : "Yuklanmoqda…"}</h2>
          <p className={s.muted} style={{ font: "600 0.9rem/1.5 var(--font)" }}>Hozir xonada {view.members.length} kishi. Boshlanganda sizga jamoa va rol beriladi.</p>
          {room.settings.assign === "manual" && room.status === "lobby" && (
            <div className={s.field}>
              <label>Jamoani o&apos;zingiz tanlang</label>
              <div className={s.choices}>
                {room.teamNames.map((t, i) => (
                  <button key={i} type="button" className={s.choice} aria-pressed={me.team === i} onClick={() => void client.pickTeam(i)}>
                    <span className={s.dot} style={{ background: FIRM_COLORS[i], marginRight: 6 }} />{t} ({view.members.filter((m) => m.team === i).length}/4)
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {me.team !== null && (
          <div className={s.card}>
            <h2>Jamoangiz: {room.teamNames[me.team]}</h2>
            <ul style={{ margin: 0, paddingLeft: 18 }}>{mates.map((m) => <li key={m.uid}>{m.name}{m.uid === me.uid ? " (siz)" : ""} {m.roles.length > 0 && <span className={s.muted}>— {rolesLabel(m.roles)}</span>}</li>)}</ul>
          </div>
        )}
      </div>
      <div className={s.sideCol}><RolesCard roles={me.roles} /></div>
    </div>
  );
}

function RolesCard({ roles }: { roles: RoleId[] }) {
  return (
    <div className={s.card}>
      <h2>Sizning rolingiz</h2>
      {roles.length === 0 ? <p className={s.muted}>Rol o&apos;yin boshlanganda beriladi.</p> : roles.map((r) => (
        <div key={r} style={{ marginBottom: 8 }}>
          <b>{ROLE_NAME[r]}</b>
          <p className={s.muted} style={{ font: "600 0.82rem/1.45 var(--font)", margin: "2px 0 0" }}>{ROLE_DUTY[r]}</p>
        </div>
      ))}
    </div>
  );
}

function PlayerGame({ client, view, st, team, roles, flash }: { client: RoomClient; view: RoomView; st: GameState; team: number; roles: RoleId[]; flash: (e: string | null) => void }) {
  const room = view.room!;
  const names = room.teamNames;
  const me = view.me!;
  const left = useCountdown(client, room.phaseDeadline, room.paused, room.pausedLeft);
  const [band, setBand] = useState(false);
  const isP = hasRole(roles, "P");
  const stMe = useMemo(() => client.teamState(team) ?? st, [client, team, st, view.plans]); // eslint-disable-line react-hooks/exhaustive-deps
  const paused = room.paused;

  // Sinxron tekshiruv + rol tekshiruvi, so'ng asinxron yozuv; xato bo'lsa xabar chiqadi.
  const act = (a: Action): string | null => {
    if (paused) return "O'qituvchi o'yinni to'xtatgan";
    const r = apply(stMe, a);
    if (!r.ok) return r.error;
    const kind = a.t === "commitWindow" || a.t === "editWindow" ? stMe.units.find((u) => u.id === a.unit)?.kind : undefined;
    if (!actionAllowed(roles, a, kind, st.phase)) return "Bu amal sizning rolingizga mos emas — jamoadoshingizga taklif yuboring";
    void client.act(a).then(flash);
    return null;
  };

  const ready = !!room.phaseKey && me.readyKey === room.phaseKey;
  const phaseIdx = PHASES.findIndex((p) => p.id === st.phase);
  const myTurn = st.turn === team;
  const canBuy = hasRole(roles, "I") && st.phase === "draft" && myTurn && !paused;
  const closed = st.settings.planMode === "closed";
  const canPlan = (hasRole(roles, "S") || hasRole(roles, "D")) && !paused && (closed ? !st.firms[team].submitted : myTurn);

  let body: React.ReactNode = null;
  if (st.phase === "draft") {
    body = (
      <div className={s.layout}>
        <div className={s.mainCol} style={{ gridColumn: "1 / -1" }}>
          {!hasRole(roles, "I") && <div className={s.hint}>Bozorda sotib olishni <b>{ROLE_SHORT.I}</b> hal qiladi. Takliflaringizni chat orqali yuboring.</div>}
          <DraftView st={stMe} me={team} act={act} names={names} canAct={canBuy} thinking={null} onError={flash} />
          <TeamChat client={client} view={view} team={team} roles={roles} st={stMe} act={act} />
          {hasRole(roles, "I") && <EconPanel st={st} team={team} names={names} />}
        </div>
      </div>
    );
  } else if (st.phase === "plan") {
    const side = (
      <>
        <RolesCard roles={roles} />
        {hasRole(roles, "I") && <EconPanel st={st} team={team} names={names} />}
        <TeamChat client={client} view={view} team={team} roles={roles} st={stMe} act={act} />
      </>
    );
    const waiting = stMe.firms[team].submitted
      ? undefined
      : !canPlan ? (hasRole(roles, "S") || hasRole(roles, "D") ? (closed ? undefined : `Navbat: ${names[st.turn ?? 0]}`) : "Siz rejani kuzatasiz va taklif yuborasiz; oynalarni Dispetcher/Stansiya muhandisi qo'yadi.") : undefined;
    body = (
      <PlanView key={`${st.round}-${team}`} st={stMe} me={team} act={act} names={names} showBand={isP && band} onToggleBand={isP ? () => setBand((b) => !b) : undefined}
        canAct={canPlan} waitingText={waiting} locked={(id) => { const u = stMe.units.find((x) => x.id === id); return !u || !hasRole(roles, unitRole(u.kind)); }}
        canSubmit={hasRole(roles, "D")} extraSide={side} />
    );
  } else if (st.phase === "operate") {
    body = <OperateView key={st.round} st={st} names={names} onDone={() => void client.setReady(true)} />;
  } else if (st.phase === "settle") {
    body = (
      <div>
        <AnalysisView key={st.round} st={st} me={team} names={names} onNext={ready ? undefined : () => void client.setReady(true)} nextLabel={st.round >= st.settings.rounds ? "Tayyorman — yakun ▶" : `Tayyorman — raund ${st.round + 1} ▶`} />
        {ready && <p className={s.hint}>Tayyorligingiz qayd etildi. Boshqalar kutilmoqda…</p>}
        <div style={{ marginTop: 12 }}><TeamChat client={client} view={view} team={team} roles={roles} st={st} act={act} /></div>
      </div>
    );
  } else {
    body = <FinalView st={st} names={names} onMenu={() => { leaveClass(); }} />;
  }

  return (
    <div>
      {st.phase !== "final" && (
        <div className={s.phases}>
          <span className={s.roundTag}>Raund {st.round}/{st.settings.rounds}</span>
          {PHASES.map((p, i) => <span key={p.id} className={`${s.phase} ${i === phaseIdx ? s.phaseOn : i < phaseIdx ? s.phaseDone : ""}`}>{p.label}</span>)}
          {left !== null && <span className={`${s.phase} ${paused ? "" : s.phaseOn}`} aria-live="off">{paused ? "⏸ " : "⏱ "}{mmss(left)}</span>}
          <span className={s.note}>{st.firms.map((f, i) => `${names[i]}: ${money(f.capital)}`).join("  ·  ")}</span>
        </div>
      )}
      {paused && <div className={s.hint} role="status">O&apos;qituvchi o&apos;yinni to&apos;xtatdi. Davom ettirilishini kuting.</div>}
      {st.phase !== "final" && st.phase !== "operate" && (
        <div className={s.readyBar}>
          <label className={s.muted} style={{ display: "flex", gap: 8, alignItems: "center", font: "700 0.85rem var(--font)" }}>
            <input type="checkbox" checked={ready} disabled={!room.phaseKey} onChange={(e) => void client.setReady(e.target.checked)} /> Tayyorman
          </label>
          <span className={s.muted} style={{ font: "600 0.8rem var(--font)" }}>
            {view.members.filter((m) => m.team === team).map((m) => `${m.name}${m.readyKey === room.phaseKey && room.phaseKey ? " ✓" : ""}`).join(" · ")}
          </span>
        </div>
      )}
      {body}
    </div>
  );
}

/** Iqtisodchi: byudjet, narx tarixi va raqiblarning avvalgi natijalari. */
function EconPanel({ st, team, names }: { st: GameState; team: number; names: string[] }) {
  return (
    <div className={s.card}>
      <h2>Iqtisodchi: byudjet va tarix</h2>
      <div className={s.stat}><span>Byudjet</span><b>{money(st.firms[team].capital)}</b></div>
      {st.history.length === 0 ? <p className={s.muted} style={{ font: "600 0.8rem var(--font)" }}>Birinchi raund — tarix yo&apos;q.</p> : (
        <table className={s.unitTable}>
          <thead><tr><th>Raund</th><th className={s.num}>Narx</th>{names.map((n, i) => <th key={i} className={s.num} style={{ color: FIRM_COLORS[i] }}>{n.split(" ")[0]}</th>)}</tr></thead>
          <tbody>
            {st.history.map((h) => (
              <tr key={h.round}><td>{h.round}</td><td className={s.num}>{h.avgPrice.toFixed(1)}</td>{h.profits.map((p, i) => <td key={i} className={`${s.num} ${p < 0 ? s.bad : ""}`}>{Math.round(p)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={s.muted} style={{ font: "600 0.75rem var(--font)", marginTop: 6 }}>Birliklar: {st.units.filter((u) => u.owner === team).map((u) => UNITS[u.kind].short).join(", ")}</p>
    </div>
  );
}
