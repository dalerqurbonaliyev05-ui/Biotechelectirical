"use client";
// HISOB-KITOB / TAHLIL: soatlik izohlar, birliklar jadvali, N-1 natijasi, keyingi safar uchun maslahat.
import { useMemo, useState } from "react";
import { UNITS } from "../engine/config";
import { analyzeRound, money } from "../engine/explain";
import type { GameState } from "../engine/types";
import Board from "./Board";
import { fromResult } from "./data";
import { Legend } from "./Legend";
import { FIRM_COLORS, UnitIcon } from "./theme";
import s from "./yuklama.module.css";

const cost = (x: number) => (Math.round(x) === 0 ? "0" : `−${Math.round(x)}`);

export default function AnalysisView({
  st, me, names, onNext, nextLabel,
}: {
  st: GameState;
  me: number;
  names: string[];
  onNext?: () => void;
  nextLabel?: string;
}) {
  const res = st.result!;
  const [firm, setFirm] = useState(me);
  const [hour, setHour] = useState<number | null>(null);
  const a = useMemo(() => analyzeRound(st, firm), [st, firm]);
  const data = useMemo(() => fromResult(st, res), [st, res]);
  const fr = res.firms[firm];
  const lvl: Record<string, string> = { bad: s.nBad, warn: s.nWarn, good: s.nGood, info: s.nInfo };
  const notes = hour === null ? a.notes : a.notes.filter((n) => n.hour === hour);

  return (
    <div className={s.layout}>
      <div className={s.mainCol}>
        <div className={`${s.card} ${s.chartCard}`}>
          <div className={s.chartScroll}>
            <Board data={data} nFirms={st.settings.nFirms} selected={hour} onSelect={setHour} focusFirm={firm} title="Kun natijasi: haqiqiy talab va ishlab chiqarish" />
          </div>
          <Legend real />
        </div>

        <div className={s.card}>
          <h2>Soatlik izohlar {hour !== null && `— ${String(hour).padStart(2, "0")}:00`}</h2>
          {notes.length === 0 ? (
            <p className={s.muted}>{hour === null ? "Bu kunda e'tiborga loyiq hodisa bo'lmadi — tizim barqaror ishladi." : "Bu soatda alohida hodisa yo'q. Taxtada boshqa ustunni tanlang."}</p>
          ) : (
            <ul className={s.notes}>{notes.map((n, i) => <li key={i} className={lvl[n.level]}>{n.text}</li>)}</ul>
          )}
          {hour !== null && <button type="button" className={`${s.tb} ${s.tbSm}`} style={{ marginTop: 8 }} onClick={() => setHour(null)}>Hamma soatlarni ko&apos;rsatish</button>}
        </div>

        {a.n1 && <div className={`${s.card} ${s.cardGlow}`}><h2>N-1 sinovi</h2><p style={{ font: "600 0.9rem/1.5 var(--font)" }}>{a.n1}</p></div>}

        <div className={s.card}>
          <h2>Keyingi safar nimani o&apos;zgartirsangiz bo&apos;ladi</h2>
          <ul className={`${s.notes} ${s.advice}`}>{a.advice.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>

        <div className={s.card}>
          <h2>Birliklar bo&apos;yicha natija</h2>
          <div style={{ overflowX: "auto" }}>
            <table className={s.unitTable}>
              <thead><tr><th>Birlik</th><th className={s.num}>Yuklanish</th><th className={s.num}>Daromad</th><th className={s.num}>Xarajat</th><th className={s.num}>Sof</th></tr></thead>
              <tbody>
                {a.unitTable.map((u) => {
                  const ur = res.units[u.id];
                  return (
                    <tr key={u.id} style={{ opacity: u.owner === firm ? 1 : 0.55 }}>
                      <td><span className={s.unitName}><UnitIcon kind={ur.kind} color={FIRM_COLORS[u.owner]} /> {names[u.owner]} · {UNITS[ur.kind].short}</span></td>
                      <td className={s.num}>{(u.loadFactor * 100).toFixed(0)}%</td>
                      <td className={s.num}>{Math.round(u.revenue)}</td>
                      <td className={s.num}>{Math.round(u.cost)}</td>
                      <td className={`${s.num} ${u.net < 0 ? s.bad : s.good}`}>{Math.round(u.net)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className={s.sideCol}>
        <div className={s.card}>
          <h2>Raund {st.round}: {res.collapse ? "TIZIM QULADI" : "natija"}</h2>
          <div className={s.choices} style={{ marginBottom: 8 }}>
            {st.firms.map((f, i) => (
              <button key={i} type="button" className={s.choice} aria-pressed={firm === i} onClick={() => setFirm(i)} style={{ borderColor: firm === i ? FIRM_COLORS[i] : undefined }}>
                {names[i]}
              </button>
            ))}
          </div>
          <div className={s.stat}><span>Daromad</span><b>{money(fr.revenue)}</b></div>
          <div className={s.stat}><span>Yoqilg&apos;i (o&apos;zgaruvchan)</span><b>{cost(fr.varCost)}</b></div>
          <div className={s.stat}><span>Ishga tushirish</span><b>{cost(fr.startCost)}</b></div>
          <div className={s.stat}><span>Doimiy xarajat</span><b>{cost(fr.fixed)}</b></div>
          {fr.chargeCost > 0 && <div className={s.stat}><span>Zaryad xarajati</span><b>{cost(fr.chargeCost)}</b></div>}
          {fr.surplusPenalty > 0 && <div className={s.stat}><span>Ortiqcha-energiya jarimasi</span><b className={s.bad}>{cost(fr.surplusPenalty)}</b></div>}
          {fr.ensShare > 0 && <div className={s.stat}><span>Yetishmovchilik jarimasi (ulush)</span><b className={s.bad}>{cost(fr.ensShare)}</b></div>}
          {res.collapse && <div className={s.stat}><span>Qulash (foyda ×0.5)</span><b className={s.bad}>{money(fr.profit - fr.profitRaw)}</b></div>}
          <div className={s.stat}><span><b>Sof foyda</b></span><b className={fr.profit >= 0 ? s.good : s.bad}>{money(fr.profit)}</b></div>
          <div className={s.stat}><span>Kapital</span><b>{money(st.firms[firm].capital)}</b></div>
        </div>
        <div className={s.card}>
          <h2>Tizim</h2>
          <div className={s.stat}><span>Ishonchlilik</span><b className={res.reliability < 90 ? s.bad : s.good}>{res.reliability.toFixed(1)}%</b></div>
          <div className={s.stat}><span>Yetishmagan energiya</span><b>{res.ensTotal.toFixed(0)} MVt·s</b></div>
          <div className={s.stat}><span>O&apos;rtacha narx</span><b>{res.avgPrice.toFixed(1)} PB</b></div>
          <div className={s.stat}><span>Kunlik energiya</span><b>{res.demandEnergy.toFixed(0)} MVt·s</b></div>
        </div>
        {onNext && (
          <button type="button" className={`${s.tb} ${s.tbGo}`} style={{ justifyContent: "center", minHeight: 48 }} onClick={onNext}>
            {nextLabel ?? "Keyingi raund"}
          </button>
        )}
      </div>
    </div>
  );
}
