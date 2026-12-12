"use client";
// BOZOR: 5 ta taklif, kambag'al kompaniya birinchi tanlaydi (sotib ol / o'tkaz).
import { RULES, UNITS } from "../engine/config";
import { money } from "../engine/explain";
import type { Action, GameState } from "../engine/types";
import { FIRM_COLORS, UnitIcon } from "./theme";
import s from "./yuklama.module.css";

export default function DraftView({
  st, me, act, names, canAct, thinking, onError,
}: {
  st: GameState;
  me: number;
  act: (a: Action) => string | null;
  names: string[];
  canAct: boolean;
  thinking: number | null;
  onError: (e: string) => void;
}) {
  const turn = st.turn;
  const myTurn = canAct && turn === me;
  const f = st.firms[me];
  const mine = st.units.filter((u) => u.owner === me);
  const step = (a: Action) => { const e = act(a); if (e) onError(e); };

  return (
    <div className={s.layout}>
      <div className={s.mainCol}>
        <div className={s.card}>
          <h2>Bozor — bugungi takliflar</h2>
          <p className={s.muted} style={{ font: "600 0.85rem var(--font)", marginBottom: 10 }}>
            Har bir birlik faqat bitta kompaniyaga sotiladi. Kapitali kam kompaniya birinchi tanlaydi. Sotib olmasangiz — «O&apos;tkazish».
          </p>
          <div className={s.offers}>
            {st.offers.map((o) => {
              const sp = UNITS[o.kind];
              const afford = f.capital >= o.price;
              return (
                <div key={o.id} className={`${s.offer} ${o.taken ? s.offerTaken : ""}`}>
                  <div className={s.offerHead}>
                    <UnitIcon kind={o.kind} size={24} color={o.taken ? FIRM_COLORS[o.takenBy ?? 0] : "#ffd23f"} />
                    <span>{sp.label}</span>
                  </div>
                  <div className={s.offerSpecs}>
                    <span>Quvvat</span><b>{sp.cap} MVt</b>
                    {sp.cls === "thermal" && <><span>Minimum</span><b>{Math.round(sp.cap * sp.minFrac)} MVt</b></>}
                    <span>Yoqilg&apos;i (MC)</span><b>{sp.mc} PB/MVt·s</b>
                    {sp.startCost > 0 && <><span>Ishga tushirish</span><b>{sp.startCost} PB</b></>}
                    {sp.cls === "thermal" && <><span>Min. ish</span><b>{sp.minUp} s</b></>}
                    <span>Rampa</span><b>{sp.ramp} MVt/s</b>
                    <span>Doimiy xarajat</span><b>{sp.fixed} PB</b>
                  </div>
                  <div className={s.offerBlurb}>{sp.blurb}</div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: "auto" }}>
                    <span className={s.price}>{o.price} PB</span>
                    {o.taken ? (
                      <span className={`${s.pill} ${s.pillGrey}`}>{names[o.takenBy ?? 0]} sotib oldi</span>
                    ) : (
                      <button type="button" className={`${s.tb} ${s.tbGo} ${s.tbSm}`} disabled={!myTurn || !afford} onClick={() => step({ t: "buy", firm: me, offer: o.id })}>
                        {afford ? "Sotib olish" : "Pul yetmaydi"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className={s.sideCol}>
        <div className={s.card}>
          <h2>Navbat</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {st.draftOrder.map((i) => (
              <div key={i} className={`${s.firmRow} ${turn === i ? s.firmRowTurn : ""}`}>
                <span className={s.dot} style={{ background: FIRM_COLORS[i] }} />
                <span className={s.firmName}>{names[i]}</span>
                {turn === i && <span className={s.pill}>{thinking === i ? "o'ylayapti…" : "navbat"}</span>}
                {st.firms[i].draftPassed && <span className={`${s.pill} ${s.pillGrey}`}>o&apos;tkazdi</span>}
                <span className={s.firmCap}>{money(st.firms[i].capital)}</span>
              </div>
            ))}
          </div>
          {myTurn && (
            <div className={s.choices} style={{ marginTop: 12 }}>
              <button type="button" className={`${s.tb} ${s.tbPrimary}`} onClick={() => step({ t: "pass", firm: me })}>O&apos;tkazish (sotib olmayman)</button>
            </div>
          )}
          {!myTurn && turn !== null && <p className={s.hint} style={{ marginTop: 10 }}>Navbat: <b>{names[turn]}</b></p>}
        </div>
        <div className={s.card}>
          <h2>Mening parkim — {names[me]}</h2>
          <table className={s.unitTable}>
            <tbody>
              {mine.map((u) => (
                <tr key={u.id}>
                  <td><span className={s.unitName}><UnitIcon kind={u.kind} color={FIRM_COLORS[me]} /> {UNITS[u.kind].short}</span></td>
                  <td className={s.num}>{UNITS[u.kind].cap} MVt</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={s.muted} style={{ font: "600 0.78rem var(--font)", marginTop: 8 }}>
            Jami: {mine.reduce((a, u) => a + UNITS[u.kind].cap, 0)} MVt. Narx tebranishi ±{Math.round(RULES.priceJitter * 100)}%.
          </p>
        </div>
      </div>
    </div>
  );
}
