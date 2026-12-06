"use client";
// O'qituvchi paneli: lobbi (kod + QR + jamoalar), o'yin boshqaruvi, jonli holat, rejalar, CSV, sinf ekrani.
import { useState } from "react";
import { UNITS } from "../../engine/config";
import { money } from "../../engine/explain";
import { standings } from "../../engine/game";
import type { GameState } from "../../engine/types";
import FinalView from "../../ui/FinalView";
import { FIRM_COLORS, UnitIcon } from "../../ui/theme";
import type { RoomClient, RoomView } from "../client";
import { ONLINE_MS } from "../host";
import { rolesLabel } from "../roles";
import { downloadText, joinUrl, mmss, resultsCsv } from "../fmt";
import { goClass, leaveClass, useCountdown, useHostDriver } from "./hooks";
import Qr from "./Qr";
import s from "../../ui/yuklama.module.css";

const PHASE_LABEL: Record<GameState["phase"], string> = { draft: "Bozor", plan: "Rejalashtirish", operate: "Ish kuni", settle: "Hisob-kitob", final: "Yakun" };

export default function TeacherRoom({ client, view }: { client: RoomClient; view: RoomView }) {
  useHostDriver(client);
  const room = view.room;
  const [toast, setToast] = useState<string | null>(null);
  const say = (e: string | null) => { if (e) { setToast(e); setTimeout(() => setToast(null), 4000); } };
  const left = useCountdown(client, room?.phaseDeadline ?? null, room?.paused ?? false, room?.pausedLeft ?? null);
  if (!room) return <p className={s.hint}>{view.error ?? "Xona yuklanmoqda…"}</p>;

  return (
    <div>
      <div className={s.phases}>
        <span className={s.roundTag}>Xona {room.code}<small>O&apos;qituvchi paneli</small></span>
        <span className={`${s.phase} ${room.status === "playing" ? s.phaseOn : ""}`}>{room.status === "lobby" ? "Kutish" : room.status === "playing" ? "O'yin ketmoqda" : "Tugadi"}</span>
        {view.st && room.status !== "lobby" && <span className={s.phase}>Raund {Math.min(view.st.round, room.settings.rounds)}/{room.settings.rounds} · {PHASE_LABEL[view.st.phase]}</span>}
        {left !== null && room.status === "playing" && <span className={`${s.phase} ${room.paused ? "" : s.phaseOn}`}>{room.paused ? "⏸ " : "⏱ "}{mmss(left)}</span>}
        <button type="button" className={s.tb} style={{ marginLeft: "auto" }} onClick={() => { leaveClass(); }}>Chiqish</button>
      </div>
      {view.error && <div className={s.hint} role="alert" style={{ borderColor: "var(--bad)" }}>{view.error}</div>}
      {room.status === "lobby" ? <Lobby client={client} view={view} say={say} /> : <Live client={client} view={view} say={say} left={left} />}
      {toast && <div className={s.toast} role="alert">{toast}</div>}
    </div>
  );
}

const online = (m: { ping: number }, now: number) => now - m.ping < ONLINE_MS;

function Lobby({ client, view, say }: { client: RoomClient; view: RoomView; say: (e: string | null) => void }) {
  const room = view.room!;
  const url = joinUrl(room.code);
  const now = client.now();
  const n = room.settings.nTeams;
  const sizes = Array.from({ length: n }, (_, t) => view.members.filter((m) => m.team === t).length);
  const unassigned = view.members.filter((m) => m.team === null).length;
  const [copied, setCopied] = useState(false);
  return (
    <div className={s.layout}>
      <div className={s.mainCol}>
        <div className={`${s.card} ${s.cardGlow}`} style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
          <Qr text={url} size={190} label={`Xonaga qo'shilish QR kodi: ${room.code}`} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <small className={s.muted}>Xona kodi</small>
            <div style={{ font: "900 clamp(2.4rem,7vw,3.6rem)/1 var(--font)", letterSpacing: "0.18em", color: "#ffd23f" }} aria-label={`Xona kodi ${room.code.split("").join(" ")}`}>{room.code}</div>
            <p className={s.muted} style={{ font: "600 0.85rem/1.5 var(--font)", margin: "8px 0" }}>O&apos;quvchilar QR kodni skanerlaydi yoki shu sahifada kodni kiritadi: <br /><code style={{ wordBreak: "break-all" }}>{url}</code></p>
            <div className={s.choices}>
              <button type="button" className={s.tb} onClick={() => { void navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? "Nusxalandi ✓" : "Havolani nusxalash"}</button>
              <a className={s.tb} href={`#sinf/${room.code}/ekran`} target="_blank" rel="noreferrer">Sinf ekrani ↗</a>
            </div>
          </div>
        </div>

        <div className={s.card}>
          <h2>O&apos;quvchilar ({view.members.length})</h2>
          {view.members.length === 0 ? <p className={s.muted}>Hali hech kim qo&apos;shilmadi. Kodni e&apos;lon qiling.</p> : (
            <table className={s.unitTable}>
              <thead><tr><th>Ism</th><th>Jamoa</th><th>Rol</th><th /></tr></thead>
              <tbody>
                {view.members.slice().sort((a, b) => a.joinedAt - b.joinedAt).map((m) => (
                  <tr key={m.uid}>
                    <td><span className={s.dot} style={{ background: online(m, now) ? "#3ddc97" : "#5a6483", marginRight: 6 }} title={online(m, now) ? "onlayn" : "oflayn"} />{m.name}</td>
                    <td>
                      <select className={s.input} style={{ padding: "4px 6px", minHeight: 0 }} aria-label={`${m.name} jamoasi`} value={m.team ?? ""} onChange={(e) => void client.hostMove(m.uid, e.target.value === "" ? null : Number(e.target.value)).then(say)}>
                        <option value="">— biriktirilmagan</option>
                        {room.teamNames.map((t, i) => <option key={i} value={i}>{t}</option>)}
                      </select>
                    </td>
                    <td className={s.muted}>{m.team === null ? "—" : rolesLabel(m.roles)}</td>
                    <td><button type="button" className={`${s.tb} ${s.tbSm} ${s.tbDanger}`} onClick={() => void client.hostKick(m.uid)}>Chiqarish</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <div className={s.sideCol}>
        <div className={s.card}>
          <h2>Jamoalar</h2>
          {room.teamNames.map((t, i) => (
            <div key={i} className={s.stat}><span><span className={s.dot} style={{ background: FIRM_COLORS[i], marginRight: 6 }} />{t}</span><b>{sizes[i]} / 4</b></div>
          ))}
          {unassigned > 0 && <p className={s.muted} style={{ font: "600 0.8rem var(--font)", marginTop: 6 }}>{unassigned} ta o&apos;quvchi jamoasiz — «Boshlash» bosilganda avtomatik taqsimlanadi.</p>}
          <div className={s.choices} style={{ marginTop: 10 }}>
            <button type="button" className={s.tb} onClick={() => void client.hostReshuffle().then(say)}>Qayta aralashtirish</button>
            <button type="button" className={`${s.tb} ${s.tbGo}`} disabled={view.members.length < n} onClick={() => void client.hostStart().then(say)}>O&apos;yinni boshlash ▶</button>
          </div>
          {view.members.length < n && <p className={s.muted} style={{ font: "600 0.8rem var(--font)", marginTop: 6 }}>Kamida {n} ta o&apos;quvchi kerak (har jamoada 1 kishi).</p>}
        </div>
        <div className={s.card}>
          <h2>Sozlamalar</h2>
          <div className={s.stat}><span>Raundlar</span><b>{room.settings.rounds}</b></div>
          <div className={s.stat}><span>Rejalashtirish</span><b>{room.settings.planMode === "closed" ? "yopiq" : "ketma-ket"}</b></div>
          <div className={s.stat}><span>Bozor / reja</span><b>{room.settings.draftSec || "∞"} / {room.settings.planSec || "∞"} s</b></div>
          <div className={s.stat}><span>Ish / hisob-kitob</span><b>{room.settings.operateSec || "∞"} / {room.settings.settleSec || "∞"} s</b></div>
          <div className={s.stat}><span>Jamoa tarkibi</span><b>{room.settings.assign === "auto" ? "avtomatik" : "o'quvchi tanlaydi"}</b></div>
        </div>
      </div>
    </div>
  );
}

function Live({ client, view, say, left }: { client: RoomClient; view: RoomView; say: (e: string | null) => void; left: number | null }) {
  const room = view.room!;
  const st = view.st;
  const now = client.now();
  const [teamSel, setTeamSel] = useState(0);
  if (!st) return <p className={s.hint}>Holat yuklanmoqda…</p>;
  const names = room.teamNames;
  const finished = st.phase === "final" || room.status === "finished";

  const status = (t: number): string => {
    const f = st.firms[t];
    if (st.phase === "draft") return f.draftPassed ? "bozor tugadi" : st.turn === t ? "navbat shunda" : "kutmoqda";
    if (st.phase === "plan") return f.submitted ? "reja topshirildi ✓" : st.settings.planMode === "sequential" && st.turn === t ? "navbat shunda" : "reja tuzmoqda…";
    if (st.phase === "operate" || st.phase === "settle") {
      const ms = view.members.filter((m) => m.team === t && online(m, now));
      const ready = ms.filter((m) => m.readyKey === room.phaseKey).length;
      return `tayyor: ${ready}/${ms.length}`;
    }
    return "";
  };

  const csv = () => downloadText(`yuklama-jangi-${room.code}.csv`, resultsCsv(room, st, view.members));

  return (
    <div>
      <div className={s.card} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        {!finished && (
          <>
            <button type="button" className={s.tb} aria-pressed={room.paused} onClick={() => void client.hostPause(!room.paused).then(say)}>{room.paused ? "▶ Davom ettirish" : "⏸ Pauza"}</button>
            <button type="button" className={s.tb} onClick={() => { if (confirm("Joriy fazani hozir tugatamizmi? Topshirmaganlarning rejasi shu holatda hisoblanadi.")) void client.hostSkipPhase().then(say); }}>Keyingi faza ⏭</button>
          </>
        )}
        <a className={s.tb} href={`#sinf/${room.code}/ekran`} target="_blank" rel="noreferrer">Sinf ekrani ↗</a>
        <button type="button" className={s.tb} onClick={csv} disabled={st.history.length === 0}>Natijalar (CSV)</button>
        {!finished && <button type="button" className={`${s.tb} ${s.tbDanger}`} style={{ marginLeft: "auto" }} onClick={() => { if (confirm("O'yinni tugatamizmi?")) void client.hostUpdateRoom({ status: "finished", phaseDeadline: null }).then(say); }}>O&apos;yinni tugatish</button>}
      </div>
      {room.paused && <div className={s.hint} role="status">O&apos;yin to&apos;xtatilgan. O&apos;quvchilar hozir harakat qila olmaydi.</div>}

      <div className={s.menuGrid} style={{ marginBottom: 14 }}>
        {names.map((nm, t) => {
          const ms = view.members.filter((m) => m.team === t);
          return (
            <div key={t} className={`${s.card} ${st.turn === t ? s.cardGlow : ""}`} style={{ borderTop: `4px solid ${FIRM_COLORS[t]}` }}>
              <h2 style={{ display: "flex", justifyContent: "space-between" }}><span>{nm}</span><span className={s.firmCap}>{money(st.firms[t].capital)}</span></h2>
              <p className={s.muted} style={{ font: "700 0.82rem var(--font)", margin: "2px 0 6px" }}>{status(t)}</p>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, font: "600 0.82rem/1.5 var(--font)" }}>
                {ms.map((m) => (
                  <li key={m.uid}>
                    <span className={s.dot} style={{ background: online(m, now) ? "#3ddc97" : "#5a6483", marginRight: 6 }} />
                    {m.name} <span className={s.muted}>· {rolesLabel(m.roles)}</span>{m.readyKey === room.phaseKey && room.phaseKey ? " ✓" : ""}
                  </li>
                ))}
                {ms.length === 0 && <li className={s.muted}>a&apos;zo yo&apos;q</li>}
              </ul>
            </div>
          );
        })}
      </div>
      <p className={s.muted} style={{ font: "600 0.8rem var(--font)", marginBottom: 12 }}>Joriy faza: <b>{PHASE_LABEL[st.phase]}</b>{left !== null ? ` · qolgan vaqt ${mmss(left)}` : ""}. Jonli kuzatish: sinf ekranini proyektorda oching.</p>

      {!finished && st.phase !== "draft" && <Plans view={view} st={st} names={names} team={teamSel} setTeam={setTeamSel} />}
      {finished ? (
        <FinalView st={st} names={names} onMenu={() => goClass(null)} />
      ) : st.history.length > 0 ? <Ranking st={st} names={names} /> : null}
    </div>
  );
}

function Plans({ view, st, names, team, setTeam }: { view: RoomView; st: GameState; names: string[]; team: number; setTeam: (t: number) => void }) {
  const plan = view.plans.find((p) => p.round === st.round && p.team === team);
  const closedPre = st.phase === "plan" && st.settings.planMode === "closed";
  const units = st.units.filter((u) => u.owner === team);
  return (
    <div className={s.card} style={{ marginBottom: 14 }}>
      <h2>Jamoa rejalari</h2>
      <div className={s.choices} style={{ marginBottom: 8 }}>
        {names.map((n, i) => <button key={i} type="button" className={s.choice} aria-pressed={team === i} onClick={() => setTeam(i)}>{n}</button>)}
      </div>
      <p className={s.muted} style={{ font: "600 0.8rem var(--font)", marginBottom: 6 }}>
        {closedPre ? "Yopiq rejim: o'quvchilar bunday ko'ra olmaydi, siz — o'qituvchi sifatida — jonli ko'ryapsiz." : "Rejalar ochiq."}
      </p>
      <table className={s.unitTable}>
        <thead><tr><th>Birlik</th><th>Oynalar</th></tr></thead>
        <tbody>
          {units.map((u) => {
            const ws = closedPre ? (plan?.windows[u.id] ?? []) : u.windows;
            return (
              <tr key={u.id}>
                <td><span className={s.unitName}><UnitIcon kind={u.kind} color={FIRM_COLORS[team]} /> {UNITS[u.kind].short}</span></td>
                <td>{ws.length ? ws.map((w) => `${String(w.start).padStart(2, "0")}–${String(w.start + w.dur).padStart(2, "0")}${w.mode === "charge" ? " (zaryad)" : w.mode === "discharge" ? " (razryad)" : w.mode === "curtail" ? " (qirqish)" : ""}`).join(", ") : <span className={s.muted}>—</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Ranking({ st, names }: { st: GameState; names: string[] }) {
  const stand = standings(st);
  return (
    <div className={s.card}>
      <h2>Reyting</h2>
      {stand.map((x) => (
        <div key={x.firm} className={s.stat}><span><b>{x.rank}.</b> <span className={s.dot} style={{ background: FIRM_COLORS[x.firm], marginRight: 6 }} />{names[x.firm]}</span><b>{money(x.capital)}</b></div>
      ))}
    </div>
  );
}
