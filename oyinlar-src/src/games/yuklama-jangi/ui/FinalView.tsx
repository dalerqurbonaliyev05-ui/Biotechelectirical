"use client";
import { money } from "../engine/explain";
import { standings } from "../engine/game";
import type { GameState } from "../engine/types";
import { badgesOf } from "./badges";
import { FIRM_COLORS } from "./theme";
import s from "./yuklama.module.css";

export default function FinalView({ st, names, onMenu, onAgain }: { st: GameState; names: string[]; onMenu: () => void; onAgain?: () => void }) {
  const stand = standings(st);
  const badges = badgesOf(st);
  const totalEns = st.history.reduce((a, h) => a + h.ens, 0);
  const rel = st.history.length ? st.history.reduce((a, h) => a + h.reliability, 0) / st.history.length : 100;
  return (
    <div className={s.mainCol} style={{ maxWidth: 820, marginInline: "auto" }}>
      <div className={s.card}>
        <h2>O&apos;yin tugadi</h2>
        <p className={s.big}>{names[stand[0].firm]} g&apos;olib!</p>
        <p className={s.muted} style={{ font: "600 0.9rem var(--font)", marginTop: 4 }}>
          G&apos;olib — eng ko&apos;p kapital to&apos;plagan kompaniya. Teng bo&apos;lsa — tizimga kamroq zarar yetkazgan.
        </p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {stand.map((x, i) => (
          <div key={x.firm} className={`${s.rankRow} ${i === 0 ? s.rankFirst : ""}`}>
            <span className={s.rankNo}>{i + 1}</span>
            <span className={s.dot} style={{ background: FIRM_COLORS[x.firm] }} />
            <div style={{ flex: 1 }}>
              <div className={s.firmName}>{names[x.firm]}</div>
              <div className={s.badges}>{badges[x.firm].map((b) => <span key={b} className={s.badge}>{b}</span>)}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className={s.firmCap}>{money(st.firms[x.firm].capital)}</div>
              <small className={s.muted}>foyda {money(st.firms[x.firm].profitTotal)}</small>
            </div>
          </div>
        ))}
      </div>
      <div className={s.card}>
        <h2>Tizim ishonchliligi: {rel.toFixed(1)}%</h2>
        <p className={s.muted} style={{ font: "600 0.88rem var(--font)" }}>Jami yetishmagan energiya: {totalEns.toFixed(0)} MVt·soat. Tizim qulashi: {st.history.filter((h) => h.collapse).length} raundda.</p>
        <table className={s.unitTable} style={{ marginTop: 8 }}>
          <thead><tr><th>Raund</th>{st.firms.map((_, i) => <th key={i} className={s.num}>{names[i]}</th>)}<th className={s.num}>Ishonchlilik</th></tr></thead>
          <tbody>
            {st.history.map((h) => (
              <tr key={h.round}>
                <td>{h.round}</td>
                {h.profits.map((p, i) => <td key={i} className={`${s.num} ${p < 0 ? s.bad : ""}`}>{Math.round(p)}</td>)}
                <td className={s.num}>{h.reliability.toFixed(0)}%{h.collapse ? " ⚠" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.choices}>
        {onAgain && <button type="button" className={`${s.tb} ${s.tbGo}`} onClick={onAgain}>Yana o&apos;ynash</button>}
        <button type="button" className={s.tb} onClick={onMenu}>Bosh menyu</button>
      </div>
    </div>
  );
}
