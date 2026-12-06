"use client";
import { useState } from "react";
import { evalGoals, TUTORIAL, tutorialSession, type TutorialLevel } from "./tutorial";
import type { GameState } from "../engine/types";
import type { Session } from "./session";
import s from "./yuklama.module.css";

export function TutorialSteps({ level }: { level: TutorialLevel }) {
  const [open, setOpen] = useState(true);
  return (
    <div className={`${s.card} ${s.cardGlow}`} style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Vazifa · {level.title}</h2>
        <button type="button" className={`${s.tb} ${s.tbSm}`} style={{ marginLeft: "auto" }} onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "Yashirish" : "Ko'rsatish"}</button>
      </div>
      <p style={{ font: "600 0.9rem/1.5 var(--font)", marginTop: 6 }}>{level.blurb}</p>
      {open && (
        <>
          <ol className={s.prose} style={{ paddingLeft: 20, marginTop: 6 }}>{level.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
          <div className={s.badges}>
            {level.goals.map((g) => <span key={g.text} className={s.badge}>Maqsad: {g.text}</span>)}
          </div>
        </>
      )}
    </div>
  );
}

export function TutorialResult({ st, level, onStart, onMenu }: { st: GameState; level: TutorialLevel; onStart: (x: Session) => void; onMenu: () => void }) {
  const goals = evalGoals(st, level);
  const passed = goals.every((g) => g.ok);
  const next = TUTORIAL.find((l) => l.id === level.id + 1);
  return (
    <div className={`${s.card} ${passed ? s.cardGlow : ""}`} style={{ marginBottom: 12 }}>
      <h2>Mashq natijasi — {passed ? "bajarildi!" : "yana urinib ko'ring"}</h2>
      <ul className={s.notes}>
        {goals.map((g) => <li key={g.text} className={g.ok ? s.nGood : s.nBad}>{g.ok ? "✓" : "✗"} {g.text}</li>)}
      </ul>
      <p className={s.prose} style={{ marginTop: 8 }}><b>Nimani o&apos;rgandingiz:</b> {level.lesson}</p>
      <div className={s.choices} style={{ marginTop: 10 }}>
        <button type="button" className={s.tb} onClick={() => onStart(tutorialSession(level))}>Qayta urinish</button>
        {passed && next && <button type="button" className={`${s.tb} ${s.tbGo}`} onClick={() => onStart(tutorialSession(next))}>Keyingi daraja: {next.title}</button>}
        <button type="button" className={s.tb} onClick={onMenu}>Menyu</button>
      </div>
    </div>
  );
}
