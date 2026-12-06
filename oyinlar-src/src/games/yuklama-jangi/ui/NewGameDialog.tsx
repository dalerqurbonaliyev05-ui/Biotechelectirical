"use client";
import { useState } from "react";
import { AI_LEVEL_NAME, AI_LEVELS, type AiLevel } from "../engine/ai";
import type { Settings } from "../engine/types";
import Modal from "./Modal";
import { makeSession, type Controller, type Session } from "./session";
import s from "./yuklama.module.css";

export type NewMode = "ai" | "hot";

export default function NewGameDialog({ mode, open, onClose, onStart }: { mode: NewMode; open: boolean; onClose: () => void; onStart: (s: Session) => void }) {
  const [level, setLevel] = useState<AiLevel>("medium");
  const [n, setN] = useState(2);
  const [rounds, setRounds] = useState(6);
  const [planMode, setPlanMode] = useState<Settings["planMode"]>(mode === "hot" ? "closed" : "sequential");
  const [names, setNames] = useState(["", "", "", ""]);
  const [human, setHuman] = useState(0);

  const start = () => {
    const ctrl: Controller[] = Array.from({ length: n }, (_, i) => (mode === "hot" ? "human" : i === human ? "human" : level));
    const nm = ctrl.map((c, i) => names[i].trim() || (c === "human" ? `Kompaniya ${String.fromCharCode(65 + i)}` : `Kompyuter ${String.fromCharCode(65 + i)}`));
    onStart(makeSession({ ctrl, names: nm, planMode, rounds }));
  };

  return (
    <Modal open={open} onClose={onClose} title={mode === "hot" ? "Bir qurilmada o'ynash" : "Kompyuterga qarshi"}>
      <div className={s.field}>
        <label>Kompaniyalar soni</label>
        <div className={s.choices}>
          {[2, 3, 4].map((x) => <button key={x} type="button" className={s.choice} aria-pressed={n === x} onClick={() => setN(x)}>{x}</button>)}
        </div>
      </div>
      {mode === "ai" && (
        <>
          <div className={s.field}>
            <label>Kompyuter darajasi</label>
            <div className={s.choices}>
              {AI_LEVELS.map((l) => <button key={l} type="button" className={s.choice} aria-pressed={level === l} onClick={() => setLevel(l)}>{AI_LEVEL_NAME[l]}</button>)}
            </div>
          </div>
          <div className={s.field}>
            <label>Siz qaysi o&apos;rindasiz</label>
            <div className={s.choices}>
              {Array.from({ length: n }, (_, i) => <button key={i} type="button" className={s.choice} aria-pressed={human === i} onClick={() => setHuman(i)}>{String.fromCharCode(65 + i)}</button>)}
            </div>
          </div>
        </>
      )}
      <div className={s.field}>
        <label>Rejalashtirish tartibi</label>
        <div className={s.choices}>
          <button type="button" className={s.choice} aria-pressed={planMode === "sequential"} onClick={() => setPlanMode("sequential")}>Navbatma-navbat (ochiq)</button>
          <button type="button" className={s.choice} aria-pressed={planMode === "closed"} onClick={() => setPlanMode("closed")}>Yopiq (yashirin, bir vaqtda)</button>
        </div>
        <small className={s.muted}>{planMode === "sequential" ? "Har navbatda bitta oyna; raqib o'ynaganini ko'rasiz. Boy kompaniya oxirida yuradi." : "Hamma yashirin reja tuzadi, topshirilgach ochiladi. Bir qurilmada «qurilmani uzating» ekrani chiqadi."}</small>
      </div>
      <div className={s.field}>
        <label>Raundlar soni</label>
        <div className={s.choices}>
          {[3, 4, 6].map((x) => <button key={x} type="button" className={s.choice} aria-pressed={rounds === x} onClick={() => setRounds(x)}>{x}</button>)}
        </div>
      </div>
      <div className={s.field}>
        <label>Kompaniya nomlari (ixtiyoriy)</label>
        {Array.from({ length: n }, (_, i) => (
          <input key={i} className={s.input} placeholder={`Kompaniya ${String.fromCharCode(65 + i)}`} maxLength={20} value={names[i]} onChange={(e) => setNames((p) => p.map((v, j) => (j === i ? e.target.value : v)))} aria-label={`${i + 1}-kompaniya nomi`} />
        ))}
      </div>
      <button type="button" className={`${s.tb} ${s.tbGo}`} style={{ minHeight: 48, justifyContent: "center", width: "100%" }} onClick={start}>O&apos;yinni boshlash</button>
    </Modal>
  );
}
