"use client";
// ISH: 0–23 soat animatsiyasi. Haqiqiy talab prognozdan farq qiladi; yetishmovchilikda qizil chaqnash.
import { useEffect, useMemo, useRef, useState } from "react";
import { UNITS } from "../engine/config";
import { hh } from "../engine/explain";
import type { GameState } from "../engine/types";
import Board from "./Board";
import { fromResult } from "./data";
import { Legend } from "./Legend";
import { sfx } from "@/lib/games/audio";
import s from "./yuklama.module.css";

export default function OperateView({ st, names, onDone }: { st: GameState; names: string[]; onDone: () => void }) {
  const res = st.result!;
  const data = useMemo(() => fromResult(st, res), [st, res]);
  const [hour, setHour] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [flash, setFlash] = useState(0);
  const flashRef = useRef(0);
  const finished = hour >= 23;

  useEffect(() => {
    if (paused || finished) return;
    const t = setTimeout(() => setHour((h) => Math.min(23, h + 1)), 900 / speed);
    return () => clearTimeout(t);
  }, [hour, speed, paused, finished]);

  useEffect(() => {
    if (hour < 0) return;
    if (res.hours[hour].ens > 0.5) { flashRef.current++; setFlash(flashRef.current); sfx.tak(); }
  }, [hour, res]);

  const shown = Math.max(0, hour);
  const hr = res.hours[shown];
  const evNow = res.events.filter((e) => e.hour <= hour).slice(-3);
  const marks = res.events
    .filter((e) => e.kind !== "restore" && e.hour <= hour)
    .map((e) => {
      const u = res.units[e.unit];
      const span = e.kind === "n1" ? u?.tripped : u?.outage;
      return { start: e.hour, dur: Math.min(span?.dur ?? 3, 24 - e.hour), text: e.kind === "n1" ? "N-1" : "Avariya", kind: (e.kind === "n1" ? "n1" : "outage") as "n1" | "outage" };
    });

  return (
    <div className={s.mainCol}>
      <div className={`${s.card} ${s.opBar}`}>
        <span className={s.clock} aria-live="polite">{hour < 0 ? "00:00" : hh(hour)}</span>
        {!finished && (
          <>
            <button type="button" className={s.tb} onClick={() => setPaused((p) => !p)} aria-pressed={paused}>{paused ? "Davom etish" : "To'xtatish"}</button>
            {[1, 2, 4].map((x) => (
              <button key={x} type="button" className={s.tb} aria-pressed={speed === x} onClick={() => setSpeed(x)}>{x}×</button>
            ))}
            <button type="button" className={s.tb} onClick={() => { setHour(23); setPaused(false); }}>O&apos;tkazib yuborish</button>
          </>
        )}
        <div className={s.ticker} role="status" aria-live="polite">
          {hour >= 0 && hr.ens > 0.5 ? (
            <span>⚠ {hh(shown)}: {hr.ens.toFixed(1)} MVt yetishmayapti! Narx {hr.price} PB.</span>
          ) : (
            hour >= 0 && <span className={s.tickInfo}>{hh(shown)}: talab {hr.demand.toFixed(1)} MVt (prognoz {hr.demandF.toFixed(1)}), narx {hr.price} PB{hr.marginal ? `, marjinal: ${UNITS[res.units[hr.marginal].kind].short} (${names[res.units[hr.marginal].owner]})` : ""}</span>
          )}
          {evNow.map((e, i) => <div key={i} className={s.bad}>{e.text}</div>)}
        </div>
      </div>
      <div className={`${s.card} ${s.chartCard}`}>
        <div className={s.chartScroll}>
          <Board data={data} nFirms={st.settings.nFirms} upto={hour < 0 ? -1 : hour} flash={flash > 0 && hour >= 0 && res.hours[hour].ens > 0.5} key={flash % 2} marks={marks} title="Ish kuni: haqiqiy talab va ishlab chiqarish soatma-soat" />
        </div>
        <Legend real />
      </div>
      {finished && (
        <div className={s.card} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <b>Kun tugadi.</b>
          <span className={s.muted}>Tizim ishonchliligi: {res.reliability.toFixed(1)}% · O&apos;rtacha narx {res.avgPrice.toFixed(1)} PB{res.collapse ? " · TIZIM QULADI: foyda yarmiga kamaydi" : ""}</span>
          <button type="button" className={`${s.tb} ${s.tbGo}`} onClick={onDone} style={{ marginLeft: "auto" }}>Hisob-kitobga o&apos;tish</button>
        </div>
      )}
    </div>
  );
}
