"use client";
// Jamoa chati va takliflar («ko'rsatma»): rol egasi taklifni «Qo'llash» bilan bajaradi.
import { useEffect, useRef, useState } from "react";
import { UNITS } from "../../engine/config";
import { modesFor } from "../../engine/validate";
import type { Action, GameState, Window, WindowMode } from "../../engine/types";
import { Stepper } from "../../ui/Stepper";
import type { RoomClient, RoomView } from "../client";
import { ROLE_SHORT, actionAllowed, rolesLabel } from "../roles";
import type { ChatDoc, Proposal, RoleId } from "../types";
import s from "../../ui/yuklama.module.css";

const MODE: Record<WindowMode, string> = { run: "ishlash", charge: "zaryad", discharge: "razryad", curtail: "qirqish" };
const h2 = (n: number) => String(n).padStart(2, "0");

export function describeProposal(p: Proposal, st: GameState): string {
  if (p.type === "buy") {
    const o = st.offers.find((x) => x.id === p.offer);
    return o ? `Sotib olish: ${UNITS[o.kind].label} (${o.price} PB)` : "Sotib olish taklifi";
  }
  const u = st.units.find((x) => x.id === p.unit);
  const nm = u ? UNITS[u.kind].short : p.unit;
  if (!p.window) return `${nm}: ${p.index + 1}-oynani o'chirish`;
  const w = p.window;
  return `${nm}: ${h2(w.start)}:00–${h2(w.start + w.dur)}:00 (${MODE[w.mode]})`;
}

function toAction(p: Proposal, team: number): Action {
  if (p.type === "buy") return { t: "buy", firm: team, offer: p.offer };
  if (p.index < 0 && p.window) return { t: "commitWindow", firm: team, unit: p.unit, window: p.window };
  return { t: "editWindow", firm: team, unit: p.unit, index: p.index, window: p.window };
}

export default function TeamChat({ client, view, team, roles, st, act }: {
  client: RoomClient; view: RoomView; team: number; roles: RoleId[]; st: GameState; act: (a: Action) => string | null;
}) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const roleName = rolesLabel(roles);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [view.chat.length]);

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    setErr(await client.say(t, roleName));
  };

  const apply = (m: ChatDoc) => {
    if (!m.proposal) return;
    const a = toAction(m.proposal, team);
    const kind = m.proposal.type === "window" ? st.units.find((u) => u.id === (m.proposal as { unit: string }).unit)?.kind : undefined;
    if (!actionAllowed(roles, a, kind, st.phase)) { setErr("Bu taklifni jamoadagi tegishli rol egasi qo'llaydi."); return; }
    const e = act(a);
    if (e) { setErr(e); return; }
    setErr(null);
    void client.markProposal(m.id, "done");
  };

  return (
    <div className={s.card}>
      <h2>Jamoa chati</h2>
      <div ref={box} className={s.chatBox} role="log" aria-live="polite" aria-label="Jamoa xabarlari">
        {view.chat.length === 0 && <p className={s.muted} style={{ font: "600 0.8rem var(--font)" }}>Hali xabar yo&apos;q. Rejani birga muhokama qiling.</p>}
        {view.chat.map((m) => (
          <div key={m.id} className={`${s.chatMsg} ${m.by === client.uid ? s.chatMine : ""}`}>
            <small className={s.muted}>{m.name} · {m.role}</small>
            {m.kind === "proposal" && m.proposal ? (
              <div className={s.proposal}>
                <b>Taklif:</b> {describeProposal(m.proposal, st)}
                {m.text && <div>{m.text}</div>}
                {m.status === "open" ? (
                  <div className={s.choices} style={{ marginTop: 4 }}>
                    <button type="button" className={`${s.tb} ${s.tbSm} ${s.tbGo}`} onClick={() => apply(m)}>Qo&apos;llash</button>
                    <button type="button" className={`${s.tb} ${s.tbSm}`} onClick={() => void client.markProposal(m.id, "dismissed")}>Rad etish</button>
                  </div>
                ) : <small className={s.muted}>{m.status === "done" ? "✓ qo'llandi" : "rad etildi"}</small>}
              </div>
            ) : <div>{m.text}</div>}
          </div>
        ))}
      </div>
      {err && <p className={s.bad} role="alert" style={{ font: "600 0.8rem var(--font)" }}>{err}</p>}
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <input className={s.input} aria-label="Xabar" value={text} maxLength={400} placeholder="Xabar yozing…" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void send()} />
        <button type="button" className={s.tb} onClick={() => void send()}>Yuborish</button>
      </div>
      <ProposeForm client={client} team={team} roles={roles} st={st} setErr={setErr} />
    </div>
  );
}

function ProposeForm({ client, team, roles, st, setErr }: { client: RoomClient; team: number; roles: RoleId[]; st: GameState; setErr: (e: string | null) => void }) {
  const units = st.units.filter((u) => u.owner === team);
  const [unit, setUnit] = useState("");
  const [mode, setMode] = useState<WindowMode>("run");
  const [start, setStart] = useState(8);
  const [dur, setDur] = useState(6);
  const [offer, setOffer] = useState("");
  const [note, setNote] = useState("");
  const role = rolesLabel(roles);
  const cur = units.find((u) => u.id === unit) ?? units[0];
  const modes = cur ? modesFor(UNITS[cur.kind]) : [];
  const m = modes.includes(mode) ? mode : (modes[0] ?? "run");

  if (st.phase === "draft") {
    const open = st.offers.filter((o) => !o.taken);
    const sel = open.find((o) => o.id === offer) ?? open[0];
    return (
      <details style={{ marginTop: 8 }}>
        <summary className={s.muted} style={{ cursor: "pointer", font: "700 0.82rem var(--font)" }}>Taklif yuborish ({ROLE_SHORT.I}ga)</summary>
        {open.length === 0 ? <p className={s.muted}>Sotiladigan birlik qolmadi.</p> : (
          <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
            <select className={s.input} aria-label="Birlik" value={sel?.id} onChange={(e) => setOffer(e.target.value)}>
              {open.map((o) => <option key={o.id} value={o.id}>{UNITS[o.kind].label} — {o.price} PB</option>)}
            </select>
            <input className={s.input} aria-label="Izoh" placeholder="Nega? (ixtiyoriy)" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className={`${s.tb} ${s.tbSm}`} disabled={!sel} onClick={async () => { setErr(await client.propose({ type: "buy", offer: sel!.id }, note, role)); setNote(""); }}>Taklif qilish</button>
          </div>
        )}
      </details>
    );
  }
  if (st.phase !== "plan" || !cur) return null;
  return (
    <details style={{ marginTop: 8 }}>
      <summary className={s.muted} style={{ cursor: "pointer", font: "700 0.82rem var(--font)" }}>Oyna taklif qilish</summary>
      <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
        <select className={s.input} aria-label="Birlik" value={cur.id} onChange={(e) => setUnit(e.target.value)}>
          {units.map((u) => <option key={u.id} value={u.id}>{UNITS[u.kind].short}</option>)}
        </select>
        {modes.length > 1 && (
          <select className={s.input} aria-label="Tur" value={m} onChange={(e) => setMode(e.target.value as WindowMode)}>
            {modes.map((x) => <option key={x} value={x}>{MODE[x]}</option>)}
          </select>
        )}
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <small className={s.muted}>boshi</small><Stepper value={start} min={0} max={23} onChange={setStart} label="Boshlanish soati" />
          <small className={s.muted}>davomi</small><Stepper value={dur} min={1} max={24} onChange={setDur} label="Davomiyligi" />
        </div>
        <input className={s.input} aria-label="Izoh" placeholder="Nega? (ixtiyoriy)" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className={`${s.tb} ${s.tbSm}`} onClick={async () => {
          const w: Window = { start, dur: Math.min(dur, 24 - start), mode: m };
          setErr(await client.propose({ type: "window", unit: cur.id, index: -1, window: w }, note, role));
          setNote("");
        }}>Taklif qilish</button>
      </div>
    </details>
  );
}
