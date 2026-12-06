"use client";
// Sinf ekrani (proyektor): katta taxta, reyting, faza va taymer. Hech narsa bosish shart emas.
import { useMemo } from "react";
import { money } from "../../engine/explain";
import { standings } from "../../engine/game";
import type { GameState } from "../../engine/types";
import Board from "../../ui/Board";
import { fromPreview, fromResult, previewResult } from "../../ui/data";
import FinalView from "../../ui/FinalView";
import { Legend } from "../../ui/Legend";
import OperateView from "../../ui/OperateView";
import { FIRM_COLORS, LogoMark } from "../../ui/theme";
import type { RoomClient, RoomView } from "../client";
import { mmss } from "../fmt";
import { useCountdown } from "./hooks";
import s from "../../ui/yuklama.module.css";

const LABEL: Record<GameState["phase"], string> = { draft: "Bozor", plan: "Rejalashtirish", operate: "Ish kuni", settle: "Hisob-kitob", final: "Yakun" };

export default function ProjectorScreen({ client, view }: { client: RoomClient; view: RoomView }) {
  const room = view.room;
  const st = view.st;
  const left = useCountdown(client, room?.phaseDeadline ?? null, room?.paused ?? false, room?.pausedLeft ?? null);
  if (!room) return <div className={s.screenRoot}><p className={s.hint}>{view.error ?? "Xona yuklanmoqda…"}</p></div>;
  const names = room.teamNames;

  if (room.status === "lobby" || !st) {
    return (
      <div className={s.screenRoot}>
        <ScreenHead room={room.code} sub="O'yin boshlanishini kutmoqda" />
        <div className={s.card} style={{ textAlign: "center" }}>
          <div style={{ font: "900 clamp(3rem,12vw,7rem)/1 var(--font)", letterSpacing: "0.2em", color: "#ffd23f" }}>{room.code}</div>
          <p className={s.muted} style={{ font: "700 1.2rem var(--font)" }}>Telefondan shu sahifaga kirib kodni kiriting yoki o&apos;qituvchining QR kodini skanerlang.</p>
        </div>
      </div>
    );
  }

  const stand = standings(st);
  return (
    <div className={s.screenRoot}>
      <ScreenHead room={room.code} sub={st.phase === "final" ? "O'yin tugadi" : `Raund ${st.round}/${st.settings.rounds} · ${LABEL[st.phase]}${left !== null ? ` · ${room.paused ? "⏸" : "⏱"} ${mmss(left)}` : ""}`} />
      {st.phase === "final" ? (
        <FinalView st={st} names={names} onMenu={() => undefined} />
      ) : (
        <div className={s.screenGrid}>
          <div className={s.screenMain}>
            <ScreenBoard st={st} names={names} />
          </div>
          <div className={s.screenSide}>
            <div className={s.card}>
              <h2>Reyting</h2>
              {stand.map((x) => (
                <div key={x.firm} className={s.rankRow} style={{ marginBottom: 8 }}>
                  <span className={s.rankNo}>{x.rank}</span>
                  <span className={s.dot} style={{ background: FIRM_COLORS[x.firm], width: 18, height: 18 }} />
                  <div style={{ flex: 1 }}>
                    <div className={s.firmName} style={{ fontSize: "1.25rem" }}>{names[x.firm]}</div>
                    <small className={s.muted}>{statusOf(st, x.firm)}</small>
                  </div>
                  <div className={s.firmCap} style={{ fontSize: "1.3rem" }}>{money(x.capital)}</div>
                </div>
              ))}
            </div>
            {st.history.length > 0 && (
              <div className={s.card}>
                <h2>Raundlar</h2>
                <table className={s.unitTable}>
                  <thead><tr><th>#</th>{names.map((n, i) => <th key={i} className={s.num} style={{ color: FIRM_COLORS[i] }}>{n.split(" ")[0]}</th>)}<th className={s.num}>Ishonch</th></tr></thead>
                  <tbody>{st.history.map((h) => <tr key={h.round}><td>{h.round}</td>{h.profits.map((p, i) => <td key={i} className={`${s.num} ${p < 0 ? s.bad : ""}`}>{Math.round(p)}</td>)}<td className={s.num}>{h.reliability.toFixed(0)}%{h.collapse ? " ⚠" : ""}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function statusOf(st: GameState, t: number): string {
  const f = st.firms[t];
  if (st.phase === "draft") return f.draftPassed ? "bozor tugadi" : st.turn === t ? "tanlamoqda…" : "kutmoqda";
  if (st.phase === "plan") return f.submitted ? "reja topshirildi ✓" : "reja tuzmoqda…";
  return "";
}

function ScreenHead({ room, sub }: { room: string; sub: string }) {
  return (
    <header className={s.screenHead}>
      <LogoMark size={52} />
      <div>
        <h1 className={s.title} style={{ fontSize: "clamp(1.4rem,3vw,2.2rem)" }}>Yuklama Jangi</h1>
        <div className={s.sub} style={{ fontSize: "1.1rem" }}>{sub}</div>
      </div>
      <div style={{ marginLeft: "auto", textAlign: "right" }}>
        <small className={s.muted}>Xona kodi</small>
        <div style={{ font: "900 2rem/1 var(--font)", letterSpacing: "0.15em", color: "#ffd23f" }}>{room}</div>
      </div>
    </header>
  );
}

function ScreenBoard({ st, names }: { st: GameState; names: string[] }) {
  if (st.phase === "operate") return <OperateView key={st.round} st={st} names={names} onDone={() => undefined} />;
  return <StaticBoard st={st} />;
}

function StaticBoard({ st }: { st: GameState }) {
  const data = useMemo(() => {
    if (st.phase === "settle" && st.result) return fromResult(st, st.result);
    const d = fromPreview(st, previewResult(st), false);
    return { ...d, ens: d.ens.map(() => 0), surplus: d.surplus.map(() => 0) };
  }, [st]);
  return (
    <div className={`${s.card} ${s.chartCard}`}>
      <div className={s.chartScroll}>
        <Board data={data} nFirms={st.settings.nFirms} title={st.phase === "settle" ? "Kun natijasi" : "Talab prognozi"} />
      </div>
      <Legend real={st.phase === "settle"} />
    </div>
  );
}
