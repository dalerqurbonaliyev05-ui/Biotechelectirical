"use client";
import { useState } from "react";
import type { AiLevel } from "@/lib/shaxmat/rules.config";
import type { Color, Options } from "@/lib/shaxmat/types";
import Modal from "./Modal";
import s from "./EnergyChess.module.css";

export interface Cfg {
  mode: "pvp" | "ai";
  level: AiLevel;
  /** Odam o'ynaydigan tomon (kompyuterga qarshi rejimda) */
  human: Color;
}

type SideChoice = Color | "random";

function Form({
  initial,
  onStart,
  onCancel,
}: {
  initial: { cfg: Cfg; options: Options };
  onStart: (cfg: Cfg, opts: Options) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<Cfg["mode"]>(initial.cfg.mode);
  const [level, setLevel] = useState<AiLevel>(initial.cfg.level);
  const [side, setSide] = useState<SideChoice>(initial.cfg.human);
  const [extended, setExtended] = useState(initial.options.extended);
  const [power, setPower] = useState(initial.options.powerRules);

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const human: Color = side === "random" ? (Math.random() < 0.5 ? "w" : "b") : side;
    onStart({ mode, level, human }, { powerRules: power, extended: power && extended });
  };

  return (
    <form className={s.form} onSubmit={submit}>
      <fieldset className={s.field}>
        <legend>Rejim</legend>
        <div className={s.choices}>
          <label className={s.choice}>
            <input type="radio" name="mode" checked={mode === "ai"} onChange={() => setMode("ai")} />
            <span>Kompyuterga qarshi</span>
          </label>
          <label className={s.choice}>
            <input type="radio" name="mode" checked={mode === "pvp"} onChange={() => setMode("pvp")} />
            <span>Ikki o&apos;yinchi (bitta qurilma)</span>
          </label>
          <label className={`${s.choice} ${s.soon}`}>
            <input type="radio" name="mode" disabled />
            <span>Onlayn — tez orada</span>
          </label>
        </div>
      </fieldset>

      {mode === "ai" && (
        <>
          <fieldset className={s.field}>
            <legend>Kompyuter darajasi</legend>
            <div className={s.choices}>
              {(
                [
                  ["easy", "Oson"],
                  ["medium", "O'rta"],
                  ["hard", "Qiyin"],
                ] as const
              ).map(([v, label]) => (
                <label key={v} className={s.choice}>
                  <input type="radio" name="level" checked={level === v} onChange={() => setLevel(v)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <p className={s.hint}>Oson daraja ba&apos;zan xato qiladi; qiyin daraja ko&apos;proq o&apos;ylaydi (bir yurishga bir necha soniya).</p>
          </fieldset>
          <fieldset className={s.field}>
            <legend>Siz qaysi tarmoqsiz?</legend>
            <div className={s.choices}>
              {(
                [
                  ["w", "Janub (birinchi yuradi)"],
                  ["b", "Shimol"],
                  ["random", "Tasodifiy"],
                ] as const
              ).map(([v, label]) => (
                <label key={v} className={s.choice}>
                  <input type="radio" name="side" checked={side === v} onChange={() => setSide(v)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}

      <fieldset className={s.field}>
        <legend>Qoidalar</legend>
        <label className={s.check}>
          <input type="checkbox" checked={power} onChange={(e) => setPower(e.target.checked)} />
          <span>
            Energiya qoidalari (ulanish zanjiri)
            <small>O&apos;chirsangiz — oddiy klassik shaxmat: tarmoq, blackout va ta&apos;minot hisobi yo&apos;q.</small>
          </span>
        </label>
        <label className={s.check} style={{ marginTop: 10, opacity: power ? 1 : 0.5 }}>
          <input type="checkbox" checked={extended && power} disabled={!power} onChange={(e) => setExtended(e.target.checked)} />
          <span>
            Kengaytirilgan rejim
            <small>b2, g2 (va b7, g7) piyodalari o&apos;rniga Rele himoyasi va Akkumulyator (BESS) turadi.</small>
          </span>
        </label>
      </fieldset>

      <div className={s.formFoot}>
        <button type="button" className={s.tb} onClick={onCancel}>
          Bekor qilish
        </button>
        <button type="submit" className={`${s.tb} ${s.tbPrimary}`}>
          O&apos;yinni boshlash
        </button>
      </div>
    </form>
  );
}

export default function NewGameDialog({
  open,
  onClose,
  initial,
  onStart,
}: {
  open: boolean;
  onClose: () => void;
  initial: { cfg: Cfg; options: Options };
  onStart: (cfg: Cfg, opts: Options) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Yangi o'yin">
      {open && <Form initial={initial} onStart={onStart} onCancel={onClose} />}
    </Modal>
  );
}
