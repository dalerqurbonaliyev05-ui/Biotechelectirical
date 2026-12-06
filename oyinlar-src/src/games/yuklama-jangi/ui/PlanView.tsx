"use client";
// REJALASHTIRISH: taxta + Gantt + yon panel. Ketma-ket rejimda har navbatda bitta o'zgarish tasdiqlanadi.
import { useMemo, useState } from "react";
import { RULES, UNITS } from "../engine/config";
import { adviseWindows, checkWindow } from "../engine/validate";
import { scenarioOf } from "../engine/game";
import { simulateRound } from "../engine/dispatch";
import { sampleScenario } from "../engine/scenario";
import { hintShortHours, hh, money } from "../engine/explain";
import type { Action, GameState, Window } from "../engine/types";
import Board from "./Board";
import Gantt, { type Sel } from "./Gantt";
import { fromPreview, previewResult } from "./data";
import { FIRM_COLORS, UnitIcon } from "./theme";
import { Legend } from "./Legend";
import { Stepper } from "./Stepper";
import s from "./yuklama.module.css";

export interface PendingEdit {
  unit: string;
  index: number; // -1 — yangi oyna
  window: Window | null; // null — o'chirish
}

export default function PlanView({
  st, me, act, names, showBand, onToggleBand, canAct, waitingText, locked, canSubmit = true, extraSide,
}: {
  st: GameState;
  me: number;
  act: (a: Action) => string | null;
  names: string[];
  showBand: boolean;
  onToggleBand?: () => void;
  canAct: boolean;
  waitingText?: string;
  /** Sinf rejimi: rol bo'yicha qulflangan birliklar */
  locked?: (unitId: string) => boolean;
  /** Rejani topshirish/o'tkazish huquqi (faqat dispetcher) */
  canSubmit?: boolean;
  extraSide?: React.ReactNode;
}) {
  const closed = st.settings.planMode === "closed";
  const [pending, setPending] = useState<PendingEdit | null>(null);
  const [sel, setSel] = useState<Sel | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const submitted = st.firms[me].submitted;
  const active = canAct && !submitted;
  const sc = useMemo(() => scenarioOf(st), [st]);

  // kutilayotgan o'zgarishni qo'llab, "ko'rinadigan" holat (+ ko'rinish indeksi -> haqiqiy indeks xaritasi)
  const { viewState, viewMap } = useMemo(() => {
    const map: Record<string, number[]> = {};
    const units = st.units.map((u) => {
      let tagged = u.windows.map((w, i) => ({ w: { ...w }, i }));
      if (pending && u.id === pending.unit) {
        if (pending.index < 0) { if (pending.window) tagged.push({ w: { ...pending.window }, i: -1 }); }
        else if (pending.window) tagged = tagged.map((x) => (x.i === pending.index ? { w: { ...pending.window! }, i: x.i } : x));
        else tagged = tagged.filter((x) => x.i !== pending.index);
      }
      tagged.sort((a, b) => a.w.start - b.w.start);
      map[u.id] = tagged.map((x) => x.i);
      return { ...u, windows: tagged.map((x) => x.w) };
    });
    return { viewState: { ...st, units } as GameState, viewMap: map };
  }, [st, pending]);

  const only = closed ? [me] : undefined;
  const res = useMemo(() => previewResult(viewState, only), [viewState, only?.[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useMemo(() => {
    const d = fromPreview(viewState, res, showBand);
    // Yopiq rejimda raqib rejalari noma'lum: yetishmovchilik/ortiqchani ko'rsatish chalg'itadi
    return closed ? { ...d, ens: d.ens.map(() => 0), surplus: d.surplus.map(() => 0) } : d;
  }, [viewState, res, showBand, closed]);
  const shortHours = useMemo(() => (closed ? undefined : res.hours.map((h) => h.ens > 0.5)), [closed, res]);

  const risk = useMemo(() => {
    if (closed) return null;
    const base = sc;
    let bad = 0, ens = 0;
    const N = 40;
    const us = viewState.units.map((u) => ({ id: u.id, kind: u.kind, owner: u.owner, windows: u.windows }));
    for (let k = 0; k < N; k++) {
      const r = simulateRound(us, sampleScenario(base, st.seed + "ui", k), st.settings.nFirms, { real: true, seed: `${st.seed}ui${k}`, noN1: true });
      if (r.ensTotal > 1) bad++;
      ens += r.ensTotal;
    }
    return { p: bad / N, ens: ens / N };
  }, [closed, viewState, sc, st.seed, st.settings.nFirms]);

  const myUnits = viewState.units.filter((u) => u.owner === me);
  const otherUnits = closed ? [] : viewState.units.filter((u) => u.owner !== me);

  const idxIn = (unit: string, index: number, w: Window): number => {
    const u = st.units.find((x) => x.id === unit);
    if (!u) return 0;
    const ws = u.windows.map((x) => ({ ...x }));
    if (index < 0) ws.push(w); else ws[index] = w;
    ws.sort((a, b) => a.start - b.start);
    return Math.max(0, ws.findIndex((x) => x.start === w.start && x.dur === w.dur && x.mode === w.mode));
  };

  const onEdit = (unit: string, viewIndex: number, w: Window | null) => {
    setErr(null);
    const index = viewIndex < 0 ? -1 : (viewMap[unit]?.[viewIndex] ?? viewIndex);
    if (closed) {
      const a: Action = index < 0 ? { t: "commitWindow", firm: me, unit, window: w! } : { t: "editWindow", firm: me, unit, index, window: w };
      const e = act(a);
      if (e) setErr(e);
      else setSel(w ? { unit, index: idxIn(unit, index, w) } : null);
      return;
    }
    if (viewIndex >= 0 && index < 0) {
      // kutilayotgan yangi oynani tahrirlash
      if (w === null) { setPending(null); setSel(null); return; }
      setPending({ unit, index: -1, window: w });
      setSel({ unit, index: idxIn(unit, -1, w) });
      return;
    }
    setPending({ unit, index, window: w });
    setSel(w ? { unit, index: idxIn(unit, index, w) } : null);
  };

  const confirm = () => {
    if (!pending) return;
    const a: Action = pending.index < 0
      ? { t: "commitWindow", firm: me, unit: pending.unit, window: pending.window! }
      : { t: "editWindow", firm: me, unit: pending.unit, index: pending.index, window: pending.window };
    const e = act(a);
    if (e) setErr(e);
    else { setPending(null); setErr(null); }
  };

  const finish = () => {
    if (pending) { setPending(null); }
    const e = act({ t: "submitPlan", firm: me });
    if (e) setErr(e);
  };

  const selUnit = sel ? myUnits.find((u) => u.id === sel.unit) : null;
  const selWin = selUnit && sel ? selUnit.windows[sel.index] : null;
  const nudge = (patch: Partial<Window>) => {
    if (!selUnit || !selWin || !sel) return;
    const w = { ...selWin, ...patch };
    const e = checkWindow(UNITS[selUnit.kind], selUnit.windows, w, sel.index);
    if (e) { setErr(e); return; }
    onEdit(selUnit.id, sel.index, w);
  };

  const myRes = res.firms[me];
  const warnings = myUnits.flatMap((u) => adviseWindows(UNITS[u.kind], u.windows, sc.hydroMWhFactor)).slice(0, 8);
  const pendKey = pending && pending.window ? { unit: pending.unit, index: idxIn(pending.unit, pending.index, pending.window) } : null;

  const hourInfo = hour !== null ? res.hours[hour] : null;
  const prices = res.hours.map((h) => h.price);
  const pMax = Math.max(RULES.priceCap, ...prices);

  return (
    <div className={s.layout}>
      <div className={s.mainCol}>
        <div className={`${s.card} ${s.chartCard}`}>
          <div className={s.chartScroll}>
            <Board data={data} nFirms={st.settings.nFirms} selected={hour} onSelect={setHour} title="Sutkalik yuklama grafigi: talab prognozi va hozirgi reja bo'yicha ishlab chiqarish" />
            <Gantt
              units={myUnits.map((u) => ({ id: u.id, kind: u.kind, owner: u.owner, windows: u.windows }))}
              others={otherUnits.map((u) => ({ id: u.id, kind: u.kind, owner: u.owner, windows: u.windows }))}
              disabled={!active}
              locked={locked}
              pendingKey={pendKey}
              selected={sel}
              onSelect={setSel}
              onEdit={onEdit}
              shortHours={shortHours}
            />
          </div>
          <Legend />
          {closed && <p className={s.muted} style={{ padding: "4px 6px", font: "600 0.8rem var(--font)" }}>Yopiq rejim: raqiblar rejasi hamma topshirgach ochiladi. Taxtada faqat sizning qurilmalaringiz ko&apos;rinadi.</p>}
        </div>

        {hourInfo && hour !== null && (
          <div className={s.card}>
            <h3>{hh(hour)} — prognoz</h3>
            <div className={s.hourTip}>
              <span>Talab (prognoz)</span><b>{hourInfo.demandF.toFixed(1)} MVt</b>
              <span>Ishlab chiqarish</span><b>{hourInfo.gen.toFixed(1)} MVt</b>
              <span>Yetishmovchilik</span><b className={hourInfo.ens > 0.5 ? s.bad : undefined}>{hourInfo.ens.toFixed(1)} MVt</b>
              <span>Narx</span><b>{hourInfo.price} PB</b>
            </div>
          </div>
        )}

        {active && (
          <div className={s.card}>
            <h3>Tanlangan oyna</h3>
            {selUnit && selWin ? (
              <div className={`${s.winItem} ${s.winItemSel}`}>
                <span className={s.unitName}><UnitIcon kind={selUnit.kind} color={FIRM_COLORS[me]} /> {UNITS[selUnit.kind].short}</span>
                <span className={s.stepper}><small className={s.muted}>boshi</small>
                  <Stepper value={selWin.start} min={0} max={23} onChange={(v) => nudge({ start: v })} label="Boshlanish soati" /></span>
                <span className={s.stepper}><small className={s.muted}>davomi</small>
                  <Stepper value={selWin.dur} min={1} max={24} onChange={(v) => nudge({ dur: v })} label="Davomiyligi (soat)" /></span>
                <button type="button" className={`${s.tb} ${s.tbSm} ${s.tbDanger}`} onClick={() => onEdit(selUnit.id, sel!.index, null)}>O&apos;chirish</button>
              </div>
            ) : (
              <p className={s.muted} style={{ font: "600 0.85rem var(--font)" }}>Yo&apos;lakda sichqoncha/barmoq bilan soatlarni chizing (yoki bir marta bosing). Oynani surish — o&apos;rtasidan, cho&apos;zish — chetidan.</p>
            )}
          </div>
        )}
        {err && <div className={s.hint} role="alert" style={{ borderColor: "var(--bad)", background: "rgba(255,90,106,.1)" }}>{err}</div>}
      </div>

      <div className={s.sideCol}>
        <div className={`${s.card} ${active ? s.cardGlow : ""}`}>
          <h2>{names[me]}</h2>
          <div className={s.stat}><span>Kapital</span><b>{money(st.firms[me].capital)}</b></div>
          {closed ? (
            <p className={s.muted} style={{ font: "600 0.8rem/1.4 var(--font)", margin: "6px 0" }}>Raqiblar rejasi yopiq, shuning uchun foyda va narx taxmini hozir ko&apos;rsatilmaydi. Talabni o&apos;zingiz baholang: oq chiziq — prognoz.</p>
          ) : (
            <div className={s.stat}><span>Taxminiy foyda (prognoz)</span><b className={myRes.profit >= 0 ? s.good : s.bad}>{money(myRes.profit)}</b></div>
          )}
          {risk && (
            <div className={s.stat}>
              <span>Yetishmovchilik xavfi</span>
              <b className={risk.p > 0.5 ? s.bad : risk.p > 0.15 ? s.warnC : s.good}>{Math.round(risk.p * 100)}%</b>
            </div>
          )}
          {risk && <div className={s.stat}><span>Kutilgan yetishmagan energiya</span><b>{risk.ens.toFixed(0)} MVt·s</b></div>}
          {!closed && <div className={s.sparkWrap}>
            <small className={s.muted}>Prognoz narx egri chizig&apos;i (PB/MVt·s)</small>
            <svg className={s.spark} viewBox="0 0 240 54" preserveAspectRatio="none" role="img" aria-label="Soatlik narx">
              <polyline fill="none" stroke="#ffd23f" strokeWidth="2" points={prices.map((p, h) => `${(h / 23) * 236 + 2},${50 - (p / pMax) * 46}`).join(" ")} />
              <line x1="0" x2="240" y1={50 - (RULES.priceCap / pMax) * 46} y2={50 - (RULES.priceCap / pMax) * 46} stroke="#ff5a6a" strokeDasharray="3 3" strokeWidth="1" />
            </svg>
          </div>}
          {onToggleBand && (
            <label className={s.muted} style={{ display: "flex", gap: 8, alignItems: "center", font: "600 0.8rem var(--font)", marginTop: 6 }}>
              <input type="checkbox" checked={showBand} onChange={onToggleBand} /> Prognoz noaniqligini (±) ko&apos;rsatish
            </label>
          )}
        </div>

        <div className={s.card}>
          <h2>Qurilmalarim</h2>
          <table className={s.unitTable}>
            <thead><tr><th>Birlik</th><th className={s.num}>MVt</th><th>Oynalar</th><th className={s.num}>Foyda</th></tr></thead>
            <tbody>
              {myUnits.map((u) => {
                const ur = res.units[u.id];
                return (
                  <tr key={u.id}>
                    <td><span className={s.unitName}><UnitIcon kind={u.kind} color={FIRM_COLORS[me]} /> {UNITS[u.kind].short}</span></td>
                    <td className={s.num}>{UNITS[u.kind].cap}</td>
                    <td>{u.windows.length ? u.windows.map((w) => `${w.start}–${w.start + w.dur}`).join(", ") : <span className={s.muted}>—</span>}</td>
                    <td className={`${s.num} ${ur && ur.net < 0 ? s.bad : ""}`}>{ur ? Math.round(ur.net) : 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {warnings.length > 0 && <ul className={s.warns}>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </div>

        <div className={s.card}>
          <h2>Navbat</h2>
          {!closed && <p className={s.muted} style={{ font: "600 0.82rem var(--font)", marginBottom: 6 }}>Navbat bo&apos;yicha: har navbatda bitta oyna qo&apos;yasiz, o&apos;zgartirasiz yoki o&apos;chirasiz. Boy kompaniya oxirida yuradi.</p>}
          {waitingText && !active && <p className={s.hint}>{waitingText}</p>}
          {active && (
            <div className={s.choices}>
              {!closed && (
                <button type="button" className={`${s.tb} ${s.tbGo}`} disabled={!pending} onClick={confirm}>
                  Tasdiqlash{pending ? " va navbatni berish" : ""}
                </button>
              )}
              <button type="button" className={`${s.tb} ${s.tbPrimary}`} onClick={finish} disabled={!canSubmit} title={canSubmit ? undefined : "Rejani faqat dispetcher topshiradi"}>
                {closed ? "Rejani topshirish" : "Tayyorman (o'tkazish)"}{canSubmit ? "" : " — dispetcher"}
              </button>
              {pending && <button type="button" className={s.tb} onClick={() => { setPending(null); setErr(null); }}>Bekor qilish</button>}
              <button type="button" className={s.tb} onClick={() => setHint(hintShortHours(viewState, closed ? me : undefined).text)}>Maslahat</button>
            </div>
          )}
          {submitted && <p className={s.hint}>Rejangiz topshirildi. Boshqalar kutilmoqda…</p>}
          {hint && <p className={s.hint} style={{ marginTop: 8 }}>{hint}</p>}
        </div>

        {extraSide}
        <div className={s.card}>
          <h2>Kunlik sharoit</h2>
          <p style={{ font: "600 0.85rem/1.45 var(--font)" }}><b>{sc.name}.</b> {sc.info.note}</p>
          <p className={s.muted} style={{ font: "600 0.78rem var(--font)", marginTop: 6 }}>
            Prognoz haqiqiy talabdan va quyosh/shamoldan farq qiladi. Narx = oxirgi ishga tushgan birlikning chegaraviy xarajati; yetishmovchilikda narx {RULES.priceCap} PB gacha chiqadi.
          </p>
        </div>
      </div>
    </div>
  );
}
