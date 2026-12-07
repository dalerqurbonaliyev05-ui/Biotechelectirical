import { kindOf } from "@/lib/shaxmat/board";
import type { Analysis } from "@/lib/shaxmat/game";
import { RULES } from "@/lib/shaxmat/rules.config";
import { totalConsumerMw } from "@/lib/shaxmat/scoring";
import { SIDE_NAME, type Color, type GameState } from "@/lib/shaxmat/types";
import PieceIcon from "./PieceIcon";
import s from "./EnergyChess.module.css";

interface Props {
  color: Color;
  state: GameState;
  analysis: Analysis;
  /** Shu tomon qo'li bilan olgan raqib figuralari (taxta kodlari) */
  captured: number[];
  /** "Siz", "Kompyuter" kabi belgi */
  tag?: string;
  thinking?: boolean;
  /** Onlayn soat: qolgan vaqt (ms) va hozir yuryaptimi */
  clock?: { ms: number; running: boolean };
}

/** 4:59, 0:07.3 (10 soniyadan kam qolganda o'ndan bir soniya bilan) */
export function formatClock(ms: number): string {
  const t = Math.max(0, ms);
  if (t < 10_000) return `0:0${Math.floor(t / 1000)}.${Math.floor((t % 1000) / 100)}`;
  const sec = Math.ceil(t / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

const ORDER = [5, 4, 3, 2, 1, 7, 8];

export default function SidePanel({ color, state, analysis, captured, tag, thinking, clock }: Props) {
  const power = state.options.powerRules;
  const turn = state.turn === color && !state.result;
  const eco = analysis.economy;
  const prod = eco.production[color];
  const cons = eco.consumption[color];
  const max = Math.max(prod, cons, 1);
  const over = eco.overloaded[color];
  const timer = state.blackout[color];
  const total = totalConsumerMw();
  const supplied = analysis.supply[color];
  const movesLeft = Math.max(0, RULES.moveLimit - state.moves[color]);
  const sorted = captured.slice().sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)));

  return (
    <section className={`${s.side} ${color === "w" ? s.sideW : s.sideB} ${turn ? s.sideTurn : ""}`} aria-label={SIDE_NAME[color]}>
      <header className={s.sideHead}>
        <span className={s.sideDot} aria-hidden="true" />
        <strong>{SIDE_NAME[color]}</strong>
        {tag && <span className={s.sideTag}>{tag}</span>}
        {turn && <span className={s.turnPill}>{thinking ? "o'ylayapti…" : "navbat"}</span>}
        {clock && (
          <span
            className={`${s.clock} ${clock.running ? s.clockOn : ""} ${clock.ms < 20_000 ? s.clockLow : ""}`}
            role="timer"
            aria-label={`${SIDE_NAME[color]} soati: ${formatClock(clock.ms)}`}
          >
            {formatClock(clock.ms)}
          </span>
        )}
        <span className={s.captured} aria-label="Olingan figuralar">
          {sorted.map((p, i) => (
            <PieceIcon key={i} kind={kindOf(p)} color={p > 0 ? "w" : "b"} className={s.capIcon} />
          ))}
        </span>
      </header>

      {power && (
        <div className={s.stats}>
          <div className={s.stat}>
            <div className={s.statTop}>
              <span>Quvvat balansi</span>
              <b className={over ? s.bad : ""}>
                {prod} / {cons} MVt
              </b>
            </div>
            <div className={s.bar} role="img" aria-label={`Ishlab chiqarish ${prod} MVt, iste'mol ${cons} MVt`}>
              <span className={`${s.barProd} ${over ? s.barOver : ""}`} style={{ width: `${(prod / max) * 100}%` }} />
              <span className={s.barCons} style={{ left: `${(cons / max) * 100}%` }} />
            </div>
            <small>ishlab chiqarish / iste&apos;mol</small>
          </div>

          <div className={s.stat}>
            <div className={s.statTop}>
              <span>Ta&apos;minot</span>
              <b>
                {supplied} / {total} MVt
              </b>
            </div>
            <div className={s.bar} role="img" aria-label={`Ta'minlangan ${supplied} MVt`}>
              <span className={s.barSupply} style={{ width: `${(supplied / total) * 100}%` }} />
            </div>
            <small>Shahar 2 MVt · Zavod 1 MVt</small>
          </div>

          <div className={s.statRow}>
            <span className={`${s.chip} ${timer !== null ? s.chipBad : s.chipOk}`}>
              {timer !== null ? `Blackout: ${timer} yurish qoldi!` : "Dispetcher ulangan"}
            </span>
            {over && <span className={`${s.chip} ${s.chipWarn}`}>Ortiqcha yuklanish</span>}
            {state.bess[color] > 0 && state.options.extended && (
              <span className={`${s.chip} ${s.chipInfo}`}>Akkumulyator: {state.bess[color]}</span>
            )}
            <span className={s.chip}>
              Yurish: {state.moves[color]}/{RULES.moveLimit} <i>({movesLeft} qoldi)</i>
            </span>
          </div>
          {over && (
            <p className={s.overNote}>
              Iste&apos;mol ishlab chiqarishdan oshdi: Farzin, Rux va Fil ko&apos;pi bilan {RULES.overload.maxSteps} katak yuradi,
              montyor ikki katak sakramaydi.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
