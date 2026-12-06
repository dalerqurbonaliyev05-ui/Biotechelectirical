"use client";
// 24 ustunli SVG taxta: talab siluyeti, merit-order qatlamlari, yetishmovchilik (qizil), ortiqcha (kulrang).
import { useMemo } from "react";
import { PatternDefs, patId } from "./theme";
import { maxY, type BoardData } from "./data";
import s from "./yuklama.module.css";

export const BW = 960;
export const BH = 340;
export const ML = 108;
export const MR = 12;
export const MT = 14;
export const MB = 26;
export const COLW = (BW - ML - MR) / 24;
export const colX = (h: number) => ML + h * COLW;

export interface BoardProps {
  data: BoardData;
  nFirms: number;
  /** operatsiya animatsiyasi: shu soatgacha (kiritilmagan) ko'rsatiladi; undefined — hammasi */
  upto?: number;
  selected?: number | null;
  onSelect?: (h: number | null) => void;
  flash?: boolean;
  /** faqat shu firma qatlamlari to'liq rangda, qolganlari xiralashadi */
  focusFirm?: number | null;
  /** N-1 / avariya belgilari: [soat boshi, davomiyligi, matn] */
  marks?: { start: number; dur: number; text: string; kind: "outage" | "n1" }[];
  title: string;
}

export default function Board({ data, nFirms, upto, selected, onSelect, flash, focusFirm, marks, title }: BoardProps) {
  const top = useMemo(() => maxY(data), [data]);
  const y = (v: number) => MT + (BH - MT - MB) * (1 - v / top);
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const visible = (h: number) => upto === undefined || h <= upto;

  const stacks = hours.map((h) => {
    let acc = 0;
    const rects: { id: string; kind: BoardData["units"][number]["kind"]; owner: number; y0: number; y1: number }[] = [];
    for (const u of data.units) {
      const v = u.out[h];
      if (v > 0.05) {
        rects.push({ id: u.id, kind: u.kind, owner: u.owner, y0: acc, y1: acc + v });
        acc += v;
      }
    }
    return { rects, gen: acc };
  });

  const demandLine = (arr: number[], to: number) => {
    const pts: string[] = [];
    for (let h = 0; h <= to; h++) {
      const x0 = colX(h);
      pts.push(`${x0},${y(arr[h])}`, `${x0 + COLW},${y(arr[h])}`);
    }
    return pts.join(" ");
  };
  const lastH = upto === undefined ? 23 : Math.min(23, upto);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round((top * f) / 10) * 10);

  return (
    <svg className={`${s.board} ${flash ? s.flash : ""}`} viewBox={`0 0 ${BW} ${BH}`} role="img" aria-label={title} preserveAspectRatio="xMidYMid meet">
      <PatternDefs nFirms={nFirms} />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={ML} x2={BW - MR} y1={y(t)} y2={y(t)} className={s.grid} />
          <text x={ML - 6} y={y(t) + 4} textAnchor="end" className={s.axis}>{t}</text>
        </g>
      ))}
      <text x={10} y={MT + 4} className={s.axisCap}>MVt</text>

      {hours.map((h) => {
        const x = colX(h);
        const st = stacks[h];
        const show = visible(h);
        const demand = data.demandR && show && upto !== undefined ? data.demandR[h] : data.demandF[h];
        const shortMax = st.gen + data.ens[h];
        return (
          <g key={h}>
            <rect
              x={x} y={MT} width={COLW} height={BH - MT - MB} fill="transparent"
              className={onSelect ? s.hit : undefined}
              onClick={onSelect ? () => onSelect(selected === h ? null : h) : undefined}
            />
            {selected === h && <rect x={x} y={MT} width={COLW} height={BH - MT - MB} className={s.selCol} pointerEvents="none" />}
            {show && st.rects.map((r) => (
              <rect
                key={r.id} x={x + 1} width={COLW - 2} y={y(r.y1)} height={Math.max(0, y(r.y0) - y(r.y1))}
                fill={`url(#${patId(r.owner, r.kind)})`}
                opacity={focusFirm == null || focusFirm === r.owner ? 1 : 0.35}
                stroke="rgba(8,13,31,.6)" strokeWidth={0.6} pointerEvents="none"
              />
            ))}
            {show && data.surplus[h] > 0.05 && (
              <rect x={x + 1} width={COLW - 2} y={y(st.gen)} height={Math.max(0, y(demand) - y(st.gen))} fill="url(#yj-surplus)" pointerEvents="none" />
            )}
            {show && data.ens[h] > 0.05 && (
              <rect x={x + 1} width={COLW - 2} y={y(Math.max(shortMax, demand))} height={Math.max(0, y(st.gen) - y(Math.max(shortMax, demand)))} fill="url(#yj-short)" stroke="#ff4d5e" strokeWidth={1} pointerEvents="none" />
            )}
            {show && st.rects.length === 0 && data.ens[h] > 0.05 && (
              <rect x={x + 1} width={COLW - 2} y={y(demand)} height={Math.max(0, y(0) - y(demand))} fill="url(#yj-short)" pointerEvents="none" />
            )}
            {show && (() => {
              const chg = data.units.reduce((a, u) => a + u.charge[h], 0);
              return chg > 0.05 ? (
                <rect x={x + 1} width={COLW - 2} y={y(demand + chg)} height={Math.max(0, y(demand) - y(demand + chg))} fill="url(#yj-charge)" stroke="#5ac8ff" strokeWidth={0.8} pointerEvents="none" />
              ) : null;
            })()}
            <text x={x + COLW / 2} y={BH - 9} textAnchor="middle" className={`${s.axis} ${h % 3 === 0 ? "" : s.axisMinor}`}>{h}</text>
          </g>
        );
      })}

      {data.band && (
        <g pointerEvents="none">
          {hours.map((h) => (
            <rect key={h} x={colX(h) + 2} width={COLW - 4} y={y(data.demandF[h] + data.band![h])} height={Math.max(2, y(data.demandF[h] - data.band![h]) - y(data.demandF[h] + data.band![h]))} className={s.band} />
          ))}
        </g>
      )}

      <polyline points={demandLine(data.demandF, 23)} className={data.demandR && upto !== undefined ? s.demandFcst : s.demand} fill="none" />
      {data.demandR && upto !== undefined && <polyline points={demandLine(data.demandR, lastH)} className={s.demandReal} fill="none" />}

      {marks?.map((m, i) => (
        <g key={i} pointerEvents="none">
          <rect x={colX(m.start)} y={MT} width={COLW * m.dur} height={BH - MT - MB} className={m.kind === "n1" ? s.markN1 : s.markOut} />
          <text x={colX(m.start) + 4} y={MT + 12} className={s.markTxt}>{m.text}</text>
        </g>
      ))}

      {upto !== undefined && upto < 24 && (
        <line x1={colX(upto + 1)} x2={colX(upto + 1)} y1={MT} y2={BH - MB} className={s.cursor} pointerEvents="none" />
      )}
      <text x={BW - MR} y={BH - 2} textAnchor="end" className={s.axisCap}>soat</text>
    </svg>
  );
}
