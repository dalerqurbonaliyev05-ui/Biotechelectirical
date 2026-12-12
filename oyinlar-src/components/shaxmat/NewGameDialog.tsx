"use client";
import { useState } from "react";
import type { AiLevel } from "@/lib/shaxmat/rules.config";
import { DEFAULT_TIME, RATING, TIME_CONTROLS } from "@/lib/shaxmat/online/rating";
import type { Color, Options } from "@/lib/shaxmat/types";
import Modal from "./Modal";
import s from "./EnergyChess.module.css";

export interface Cfg {
  mode: "pvp" | "ai" | "online";
  level: AiLevel;
  /** Odam o'ynaydigan tomon (kompyuterga qarshi rejimda) */
  human: Color;
}

type SideChoice = Color | "random";

/** Onlayn rejimda nima qilinadi: yangi xona ochish yoki kod bilan qo'shilish */
export type OnlineIntent = { kind: "create"; color?: Color; time: number } | { kind: "join"; code: string };

export interface OnlineInfo {
  tg: "checking" | "inside" | "outside";
  botConfigured: boolean;
  botUsername: string;
  busy: boolean;
  error: string | null;
  /** Mening reytingim (ma'lum bo'lsa) */
  rating?: number;
}

const CODE_RE = /^[2-9A-HJ-NP-Z]{6}$/;

function Form({
  initial,
  onStart,
  onCancel,
  online,
}: {
  initial: { cfg: Cfg; options: Options };
  onStart: (cfg: Cfg, opts: Options, intent?: OnlineIntent) => void;
  onCancel: () => void;
  online: OnlineInfo;
}) {
  const [mode, setMode] = useState<Cfg["mode"]>(initial.cfg.mode);
  const [level, setLevel] = useState<AiLevel>(initial.cfg.level);
  const [side, setSide] = useState<SideChoice>(initial.cfg.human);
  const [extended, setExtended] = useState(initial.options.extended);
  const [power, setPower] = useState(initial.options.powerRules);
  const [onlineKind, setOnlineKind] = useState<"create" | "join">("create");
  const [codeText, setCodeText] = useState("");
  const [time, setTime] = useState<number>(DEFAULT_TIME);
  const code = codeText.trim().toUpperCase();
  const joining = mode === "online" && onlineKind === "join";
  const onlineReady = online.tg === "inside" && !online.busy;
  const codeOk = CODE_RE.test(code);

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const base = mode === "online" ? "w" : side === "random" ? (Math.random() < 0.5 ? "w" : "b") : side;
    const human: Color = base;
    const opts = { powerRules: power, extended: power && extended };
    if (mode === "online") {
      if (!onlineReady) return;
      if (onlineKind === "join") {
        if (codeOk) onStart({ mode, level, human }, opts, { kind: "join", code });
        return;
      }
      onStart({ mode, level, human }, opts, { kind: "create", color: side === "random" ? undefined : side, time });
      return;
    }
    onStart({ mode, level, human }, opts);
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
          <label className={s.choice}>
            <input type="radio" name="mode" checked={mode === "online"} onChange={() => setMode("online")} />
            <span>Onlayn (Telegram orqali)</span>
          </label>
        </div>
      </fieldset>

      {mode === "online" && (
        <fieldset className={s.field}>
          <legend>Onlayn o&apos;yin</legend>
          {online.tg === "checking" && <p className={s.hint}>Telegram tekshirilmoqda…</p>}
          {online.tg === "outside" && (
            <p className={s.hint} role="alert">
              Onlayn o&apos;yin faqat Telegram ichida ishlaydi (Mini App).{" "}
              {online.botConfigured ? (
                <a href={`https://t.me/${online.botUsername}`} target="_blank" rel="noreferrer">
                  @{online.botUsername} botini oching
                </a>
              ) : (
                "Telegram bot hali ulanmagan."
              )}
            </p>
          )}
          <div className={s.choices}>
            <label className={s.choice}>
              <input type="radio" name="okind" checked={onlineKind === "create"} onChange={() => setOnlineKind("create")} />
              <span>Yangi xona ochish</span>
            </label>
            <label className={s.choice}>
              <input type="radio" name="okind" checked={onlineKind === "join"} onChange={() => setOnlineKind("join")} />
              <span>Kod bilan qo&apos;shilish</span>
            </label>
          </div>
          {joining && (
            <>
              <input
                className={s.codeInput}
                value={codeText}
                onChange={(e) => setCodeText(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="Xona kodi (6 belgi)"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                aria-label="Xona kodi"
              />
              {codeText.length === 6 && !codeOk && <p className={s.hint}>Kod noto&apos;g&apos;ri: faqat harf va raqamlar (0, 1, O, I yo&apos;q).</p>}
            </>
          )}
          {!joining && (
            <>
              <div className={s.timeRow} role="radiogroup" aria-label="Soat (har o'yinchiga)">
                <span>Soat:</span>
                {TIME_CONTROLS.map((t) => (
                  <label key={t} className={`${s.timeChip} ${time === t ? s.timeChipOn : ""}`}>
                    <input type="radio" name="time" checked={time === t} onChange={() => setTime(t)} />
                    {t} daqiqa
                  </label>
                ))}
              </div>
              <p className={s.hint}>Xona yaratilgach do&apos;stingizga havola yuborasiz. Raqib qo&apos;shilishi bilan o&apos;yin va Janub soati boshlanadi.</p>
            </>
          )}
          <p className={s.hint}>
            🏆 Reytingli o&apos;yin{online.rating !== undefined ? <> · sizning reytingingiz <b>{online.rating}</b></> : null}. G&apos;alaba +
            {RATING.win.low}, mag&apos;lubiyat −{RATING.loss.low} ({RATING.highFrom} dan: +{RATING.win.high} / −{RATING.loss.high}). Durang
            taklif qilgan −{RATING.drawOfferPenalty}; chiqib ketib vaqti tugagan — mag&apos;lubiyat va yana −{RATING.leftPenalty}.
          </p>
          {online.error && (
            <p className={s.hint} role="alert">
              {online.error}
            </p>
          )}
        </fieldset>
      )}

      {mode === "ai" && (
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
      )}

      {(mode === "ai" || (mode === "online" && !joining)) && (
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
      )}

      {!joining && (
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
      )}

      <div className={s.formFoot}>
        <button type="button" className={s.tb} onClick={onCancel}>
          Bekor qilish
        </button>
        <button
          type="submit"
          className={`${s.tb} ${s.tbPrimary}`}
          disabled={mode === "online" && (!onlineReady || (joining && !codeOk))}
        >
          {mode === "online" ? (joining ? "Qo'shilish" : "Xona ochish") : "O'yinni boshlash"}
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
  online,
}: {
  open: boolean;
  onClose: () => void;
  initial: { cfg: Cfg; options: Options };
  onStart: (cfg: Cfg, opts: Options, intent?: OnlineIntent) => void;
  online: OnlineInfo;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Yangi o'yin">
      {open && <Form initial={initial} onStart={onStart} onCancel={onClose} online={online} />}
    </Modal>
  );
}
