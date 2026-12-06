"use client";
// Rejalashtirish chizig'i: har bir birlik uchun yo'lak; sichqoncha/barmoq bilan oyna chizish, surish, cho'zish.
import { useRef, useState } from "react";
import { UNITS } from "../engine/config";
import { checkWindow, defaultMode, modesFor } from "../engine/validate";
import type { UnitKind, Window, WindowMode } from "../engine/types";
import { BW, COLW, ML, MR, colX } from "./Board";
import { FIRM_COLORS, UnitIcon } from "./theme";
import s from "./yuklama.module.css";

export interface GanttUnit {
  id: string;
  kind: UnitKind;
  owner: number;
  windows: Window[];
}
export interface Sel {
  unit: string;
  index: number;
}
interface Lane {
  unit: GanttUnit;
  mode: WindowMode;
  label: string;
  y: number;
}
const LH = 32;
const PAD = 4;

const MODE_LABEL: Record<WindowMode, string> = { run: "ishlash", charge: "zaryad", discharge: "razryad", curtail: "qirqish" };

interface Drag {
  type: "create" | "move" | "left" | "right";
  lane: Lane;
  index: number;
  anchor: number; // soat
  orig: Window | null;
  moved: boolean;
}

export default function Gantt({
  units, others = [], disabled, locked, pendingKey, selected, onSelect, onEdit, shortHours,
}: {
  units: GanttUnit[];
  others?: GanttUnit[];
  disabled?: boolean;
  /** Rol bo'yicha tahrirlab bo'lmaydigan birliklar (sinf rejimi) */
  locked?: (unitId: string) => boolean;
  /** hali tasdiqlanmagan o'zgarish: shu birlik+indeks punktir chiziq bilan */
  pendingKey?: Sel | null;
  selected: Sel | null;
  onSelect: (s: Sel | null) => void;
  onEdit: (unit: string, index: number, w: Window | null) => void;
  shortHours?: boolean[];
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [cand, setCand] = useState<{ lane: Lane; w: Window; err: string | null; index: number } | null>(null);

  const lanes: Lane[] = [];
  let yy = PAD;
  const addLanes = (list: GanttUnit[], mine: boolean) => {
    for (const u of list) {
      const spec = UNITS[u.kind];
      const modes = modesFor(spec);
      for (const m of modes) {
        lanes.push({ unit: u, mode: m, label: modes.length > 1 ? `${spec.short} · ${MODE_LABEL[m]}` : spec.short + (m === "curtail" ? " · qirqish" : ""), y: yy });
        yy += LH;
      }
    }
    if (mine && list.length && others.length) yy += 8;
  };
  addLanes(units, true);
  const myLaneCount = lanes.length;
  addLanes(others, false);
  const H = yy + PAD;

  const toSvg = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * BW, y: ((e.clientY - r.top) / r.height) * H };
  };
  const hourAt = (x: number) => Math.max(0, Math.min(23, Math.floor((x - ML) / COLW)));
  const laneAt = (yv: number) => lanes.find((l, i) => i < myLaneCount && yv >= l.y && yv < l.y + LH);
  const winsOf = (l: Lane) => l.unit.windows.map((w, i) => ({ w, i })).filter((x) => (UNITS[l.unit.kind].cls === "storage" ? x.w.mode === l.mode : true));

  const test = (l: Lane, w: Window, index: number): string | null => checkWindow(UNITS[l.unit.kind], l.unit.windows, w, index);

  const onDown = (e: React.PointerEvent) => {
    if (disabled) return;
    const p = toSvg(e);
    const l = laneAt(p.y);
    if (!l || p.x < ML || locked?.(l.unit.id)) return;
    const h = hourAt(p.x);
    const hit = winsOf(l).find(({ w }) => h >= w.start && h < w.start + w.dur);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (hit) {
      const { w, i } = hit;
      const edge = Math.max(6, COLW * 0.3);
      const px = p.x;
      const type: Drag["type"] = px < colX(w.start) + edge ? "left" : px > colX(w.start + w.dur) - edge ? "right" : "move";
      drag.current = { type, lane: l, index: i, anchor: h, orig: { ...w }, moved: false };
      onSelect({ unit: l.unit.id, index: i });
    } else {
      drag.current = { type: "create", lane: l, index: -1, anchor: h, orig: null, moved: false };
    }
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const h = hourAt(toSvg(e).x);
    if (h !== d.anchor) d.moved = true;
    if (!d.moved) return;
    let w: Window;
    if (d.type === "create") {
      const a = Math.min(d.anchor, h), b = Math.max(d.anchor, h);
      w = { start: a, dur: b - a + 1, mode: d.lane.mode };
    } else {
      const o = d.orig!;
      if (d.type === "move") {
        const delta = h - d.anchor;
        const start = Math.max(0, Math.min(24 - o.dur, o.start + delta));
        w = { ...o, start };
      } else if (d.type === "left") {
        const end = o.start + o.dur;
        const start = Math.max(0, Math.min(end - 1, o.start + (h - d.anchor)));
        w = { ...o, start, dur: end - start };
      } else {
        const dur = Math.max(1, Math.min(24 - o.start, o.dur + (h - d.anchor)));
        w = { ...o, dur };
      }
    }
    setCand({ lane: d.lane, w, err: test(d.lane, w, d.index), index: d.index });
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const c = cand;
    setCand(null);
    if (d.moved && c && !c.err) {
      onEdit(d.lane.unit.id, d.index, c.w);
      return;
    }
    if (!d.moved && d.type === "create") {
      // bosish — standart oyna
      const spec = UNITS[d.lane.unit.kind];
      const dur = spec.cls === "thermal" ? spec.minUp : spec.cls === "storage" ? 3 : 2;
      const start = Math.max(0, Math.min(24 - dur, d.anchor));
      const w: Window = { start, dur, mode: d.lane.mode ?? defaultMode(d.lane.unit.kind) };
      if (!test(d.lane, w, -1)) onEdit(d.lane.unit.id, -1, w);
      else onSelect(null);
    }
  };

  const renderWin = (l: Lane, w: Window, i: number, ghost = false, bad = false, ro = false) => {
    const x = colX(w.start);
    const width = COLW * w.dur;
    const isSel = selected && selected.unit === l.unit.id && selected.index === i && !ghost;
    const isPend = !!pendingKey && pendingKey.unit === l.unit.id && pendingKey.index === i;
    const c = FIRM_COLORS[l.unit.owner];
    const fill = bad ? "url(#yj-win-bad)" : w.mode === "charge" ? "url(#yj-charge)" : w.mode === "curtail" ? "rgba(255,255,255,0.12)" : `${c}`;
    return (
      <g key={`${l.unit.id}-${i}-${ghost ? "g" : "w"}`} opacity={ro ? 0.45 : 1} pointerEvents="none">
        <rect
          x={x + 1} y={l.y + 4} width={width - 2} height={LH - 8} rx={5}
          fill={fill} fillOpacity={w.mode === "run" || w.mode === "discharge" ? 0.8 : 1}
          stroke={bad ? "#ff4d5e" : isSel ? "#ffd23f" : c} strokeWidth={isSel ? 2.4 : 1.2}
          strokeDasharray={ghost || isPend ? "5 3" : w.mode === "curtail" ? "2 3" : undefined}
        />
        <text x={x + width / 2} y={l.y + LH / 2 + 4} textAnchor="middle" className={s.winTxt}>
          {w.start}–{w.start + w.dur}
        </text>
        {isSel && (
          <>
            <rect x={x + 1} y={l.y + 8} width={5} height={LH - 16} rx={2} fill="#ffd23f" />
            <rect x={x + width - 6} y={l.y + 8} width={5} height={LH - 16} rx={2} fill="#ffd23f" />
          </>
        )}
      </g>
    );
  };

  return (
    <svg
      ref={svgRef} className={s.gantt} viewBox={`0 0 ${BW} ${H}`} style={{ aspectRatio: `${BW} / ${H}` }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; setCand(null); }}
      role="group" aria-label="Rejalashtirish chizig'i: birliklar va ish oynalari"
    >
      {shortHours?.map((b, h) => b && <rect key={h} x={colX(h)} y={0} width={COLW} height={H} className={s.shortCol} pointerEvents="none" />)}
      {Array.from({ length: 25 }, (_, h) => (
        <line key={h} x1={colX(h)} x2={colX(h)} y1={0} y2={H} className={h % 6 === 0 ? s.gridStrong : s.grid} />
      ))}
      {lanes.map((l, i) => {
        const ro = i >= myLaneCount || !!locked?.(l.unit.id);
        return (
          <g key={`${l.unit.id}-${l.mode}`}>
            <rect x={ML} y={l.y + 1} width={BW - ML - MR} height={LH - 2} rx={6} className={ro ? s.laneRo : s.lane} pointerEvents="none" />
            <g transform={`translate(8 ${l.y + 7})`} color={ro ? "#7d8ab0" : FIRM_COLORS[l.unit.owner]} pointerEvents="none">
              <UnitIcon kind={l.unit.kind} size={18} color={ro ? "#7d8ab0" : FIRM_COLORS[l.unit.owner]} />
            </g>
            <text x={32} y={l.y + LH / 2 + 4} className={ro ? s.laneLblRo : s.laneLbl} pointerEvents="none">{l.label}</text>
            {winsOf(l).map(({ w, i: wi }) => renderWin(l, w, wi, false, false, ro))}
            {cand && cand.lane === l && cand.index >= 0 && null}
          </g>
        );
      })}
      {cand && renderWin(cand.lane, cand.w, cand.index, true, !!cand.err)}
      {cand?.err && (
        <text x={ML + 8} y={H - 6} className={s.errTxt} pointerEvents="none">{cand.err}</text>
      )}
      <rect x={0} y={0} width={BW} height={H} fill="transparent" style={{ cursor: disabled ? "not-allowed" : "crosshair" }} />
    </svg>
  );
}
