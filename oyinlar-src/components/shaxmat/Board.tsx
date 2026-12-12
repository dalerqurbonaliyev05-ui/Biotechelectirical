"use client";
import { useMemo, useRef, useState } from "react";
import { FILE, RANK, colorOf, kindOf, sq, sqName } from "@/lib/shaxmat/board";
import { networkEdges } from "@/lib/shaxmat/power";
import { PIECE_CHESS, PIECE_SHORT } from "@/lib/shaxmat/explain";
import { SIDE_NAME, type Color, type GameState, type Move, type PromoKind } from "@/lib/shaxmat/types";
import type { Analysis } from "@/lib/shaxmat/game";
import PieceIcon from "./PieceIcon";
import s from "./Board.module.css";

export interface CutEdge {
  /** Uzilgan chiziq uchlaridagi joriy kataklar */
  a: number;
  b: number;
  color: Color;
}

interface Props {
  state: GameState;
  ids: Int16Array;
  analysis: Analysis;
  /** Taxta aylantirilganmi (qora pastda) */
  flipped: boolean;
  lastMove: Move | null;
  /** Hozir odam yura oladimi */
  interactive: boolean;
  /** Ko'rsatilayotgan holatning raqami (tanlov eskirganini aniqlash uchun) */
  ply: number;
  showNetwork: boolean;
  cuts: CutEdge[];
  onMove: (mv: Move) => void;
}

const PROMO_ORDER: PromoKind[] = [5, 4, 3, 2];

function pos(square: number, flipped: boolean): { col: number; row: number } {
  const f = FILE[square];
  const r = RANK[square];
  return { col: flipped ? 7 - f : f, row: flipped ? r : 7 - r };
}

const FILES = "abcdefgh";

export default function Board({
  state,
  ids,
  analysis,
  flipped,
  lastMove,
  interactive,
  ply,
  showNetwork,
  cuts,
  onMove,
}: Props) {
  const power = state.options.powerRules;
  const boardRef = useRef<HTMLDivElement>(null);
  const [selState, setSel] = useState<{ sq: number; ply: number } | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; x: number; y: number } | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number; ply: number } | null>(null);
  const down = useRef<{ sq: number; sx: number; sy: number; dragging: boolean; wasSel: boolean; handled: boolean } | null>(
    null,
  );

  const selected = selState && selState.ply === ply && interactive ? selState.sq : null;
  const promoOpen = promo && promo.ply === ply && interactive ? promo : null;

  // Tanlangan figura uchun qonuniy yurishlar: manzil → yurishlar
  const targets = new Map<number, Move[]>();
  if (selected !== null) {
    for (const m of analysis.legal) {
      if (m.from !== selected) continue;
      const arr = targets.get(m.to);
      if (arr) arr.push(m);
      else targets.set(m.to, [m]);
    }
  }
  const movable = new Set<number>();
  if (interactive) for (const m of analysis.legal) movable.add(m.from);

  const squareAt = (clientX: number, clientY: number): number => {
    const el = boardRef.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    const col = Math.floor(((clientX - r.left) / r.width) * 8);
    const row = Math.floor(((clientY - r.top) / r.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1;
    return sq(flipped ? 7 - col : col, flipped ? row : 7 - row);
  };

  const attempt = (from: number, to: number): void => {
    const list = analysis.legal.filter((m) => m.from === from && m.to === to);
    if (!list.length) return;
    setSel(null);
    if (list.some((m) => m.promo)) {
      setPromo({ from, to, ply });
      return;
    }
    onMove(list[0]);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!interactive || promoOpen) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const at = squareAt(e.clientX, e.clientY);
    if (at < 0) return;
    setCursor(at);
    if (selected !== null && targets.has(at)) {
      attempt(selected, at);
      down.current = null;
      return;
    }
    const piece = state.board[at];
    if (piece !== 0 && movable.has(at)) {
      down.current = { sq: at, sx: e.clientX, sy: e.clientY, dragging: false, wasSel: selected === at, handled: false };
      setSel({ sq: at, ply });
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ba'zi brauzerlarda kerak emas */
      }
    } else {
      setSel(null);
      down.current = null;
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = down.current;
    if (!d) return;
    if (!d.dragging && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.dragging = true;
    if (d.dragging) {
      const r = boardRef.current?.getBoundingClientRect();
      if (r) setDrag({ from: d.sq, x: e.clientX - r.left, y: e.clientY - r.top });
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean): void => {
    const d = down.current;
    down.current = null;
    setDrag(null);
    if (!d) return;
    if (d.dragging) {
      if (!cancelled) {
        const at = squareAt(e.clientX, e.clientY);
        if (at >= 0 && at !== d.sq && analysis.legal.some((m) => m.from === d.sq && m.to === at)) attempt(d.sq, at);
      }
    } else if (d.wasSel) {
      setSel(null);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const cur = cursor ?? (flipped ? 63 : 0);
    const dc = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const dr = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (dc || dr) {
      e.preventDefault();
      const sign = flipped ? -1 : 1;
      const f = Math.min(7, Math.max(0, FILE[cur] + dc * sign));
      const r = Math.min(7, Math.max(0, RANK[cur] + dr * sign));
      setCursor(sq(f, r));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!interactive || promoOpen) return;
      if (selected !== null && targets.has(cur)) attempt(selected, cur);
      else if (state.board[cur] !== 0 && movable.has(cur)) setSel({ sq: cur, ply });
      else setSel(null);
    } else if (e.key === "Escape") {
      setSel(null);
      setPromo(null);
    }
  };

  const kingSq = analysis.kingSq[state.turn];
  const lastFrom = lastMove?.from ?? -1;
  const lastTo = lastMove?.to ?? -1;

  const consBySq = new Map<number, (typeof analysis.supply.cells)[number]>();
  if (power) for (const c of analysis.supply.cells) consBySq.set(c.sq, c);

  // Figuralar (barqaror tartibda — animatsiya uchun)
  const pieces: { id: number; sq: number; code: number }[] = [];
  for (let i = 0; i < 64; i++) if (ids[i] >= 0 && state.board[i] !== 0) pieces.push({ id: ids[i], sq: i, code: state.board[i] });
  pieces.sort((a, b) => a.id - b.id);

  // Sudrash paytida (har pointermove) qayta hisoblanmasin
  const edges = useMemo(
    () =>
      power && showNetwork
        ? [
            ...networkEdges(state.board, "w").map((x) => ({ ...x, c: "w" as Color })),
            ...networkEdges(state.board, "b").map((x) => ({ ...x, c: "b" as Color })),
          ]
        : [],
    [power, showNetwork, state.board],
  );

  const squares: React.ReactNode[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const f = flipped ? 7 - col : col;
      const r = flipped ? row : 7 - row;
      const sqi = sq(f, r);
      const dark = (f + r) % 2 === 0;
      const tgt = targets.get(sqi);
      const cons = consBySq.get(sqi);
      const isKingWarn = power && state.blackout[state.turn] !== null && sqi === kingSq;
      const cls = [
        s.sq,
        dark ? s.dark : s.light,
        sqi === lastFrom || sqi === lastTo ? s.last : "",
        sqi === selected ? s.selected : "",
        analysis.check && sqi === kingSq ? s.check : "",
        isKingWarn ? s.warn : "",
        cursor === sqi ? s.cursor : "",
        cons ? s.cons : "",
        cons?.owner === "w" ? s.consW : cons?.owner === "b" ? s.consB : "",
      ]
        .filter(Boolean)
        .join(" ");
      squares.push(
        <div key={sqi} className={cls} aria-hidden="true">
          {col === 0 && <span className={s.rank}>{r + 1}</span>}
          {row === 7 && <span className={s.file}>{FILES[f]}</span>}
          {cons && (
            <span className={s.consTag}>
              {cons.kind === "city" ? "Shahar" : "Zavod"} {cons.mw}
            </span>
          )}
          {tgt && <span className={state.board[sqi] !== 0 || tgt[0].kind === "ep" ? s.ring : s.dot} />}
        </div>,
      );
    }
  }

  const dragFrom = drag?.from ?? -1;

  return (
    <div className={s.wrap}>
      <div
        ref={boardRef}
        className={`${s.board} ${showNetwork && power ? s.netOn : ""}`}
        role="application"
        aria-label="Energetika shaxmati taxtasi. Strelkalar bilan katakni tanlang, Enter bilan figurani oling yoki yuring."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={() => setCursor((c) => c ?? (flipped ? 63 : 0))}
        onBlur={() => setCursor(null)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
      >
        <div className={s.grid}>{squares}</div>

        {power && showNetwork && (
          <svg className={s.net} viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true">
            {edges.map((ed) => {
              const A = pos(ed.a, flipped);
              const B = pos(ed.b, flipped);
              return (
                <line
                  key={`h${ed.c}${ed.a}-${ed.b}`}
                  x1={A.col + 0.5}
                  y1={A.row + 0.5}
                  x2={B.col + 0.5}
                  y2={B.row + 0.5}
                  className={`${s.halo} ${ed.c === "w" ? s.edgeW : s.edgeB}`}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
            {edges.map((ed) => {
              const A = pos(ed.a, flipped);
              const B = pos(ed.b, flipped);
              return (
                <line
                  key={`${ed.c}${ed.a}-${ed.b}`}
                  x1={A.col + 0.5}
                  y1={A.row + 0.5}
                  x2={B.col + 0.5}
                  y2={B.row + 0.5}
                  className={`${s.edge} ${ed.c === "w" ? s.edgeW : s.edgeB} ${ed.lep ? s.edgeLep : ""}`}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        )}
        {power && showNetwork && cuts.length > 0 && (
          <svg key={`cuts${ply}`} className={s.cuts} viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true">
            {cuts.map((c) => {
              const A = pos(c.a, flipped);
              const B = pos(c.b, flipped);
              return (
                <line
                  key={`cut${ply}-${c.a}-${c.b}`}
                  x1={A.col + 0.5}
                  y1={A.row + 0.5}
                  x2={B.col + 0.5}
                  y2={B.row + 0.5}
                  className={s.cut}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        )}

        <div className={s.pieces}>
          {pieces.map((p) => {
            const { col, row } = pos(p.sq, flipped);
            const color = colorOf(p.code);
            const kind = kindOf(p.code);
            const off = power && !analysis.powered[p.sq];
            const dragging = dragFrom === p.sq && drag !== null;
            const style: React.CSSProperties = dragging
              ? { left: `calc(${drag.x}px - 6.25%)`, top: `calc(${drag.y}px - 6.25%)` }
              : { left: `${col * 12.5}%`, top: `${row * 12.5}%` };
            return (
              <div
                key={p.id}
                className={`${s.piece} ${off ? s.off : ""} ${dragging ? s.dragging : ""} ${movable.has(p.sq) ? s.movable : ""}`}
                style={style}
              >
                <PieceIcon kind={kind} color={color} className={s.icon} />
                {off && (
                  <span className={s.badge} title="Ulanish yo'q — figura yura olmaydi">
                    <svg viewBox="0 0 12 12" aria-hidden="true">
                      <path d="M7 0.5L2.5 7H5.5L4.5 11.5L9.5 4.8H6.5Z" fill="currentColor" />
                    </svg>
                    yo&apos;q
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {promoOpen && (
          <div className={s.promo} role="dialog" aria-label="Montyor qaysi figuraga aylansin?">
            <p>Montyor Muhandisga ko&apos;tarildi — qaysi lavozimni tanlaysiz?</p>
            <div className={s.promoRow}>
              {PROMO_ORDER.map((k) => {
                const mv = analysis.legal.find((m) => m.from === promoOpen.from && m.to === promoOpen.to && m.promo === k);
                if (!mv) return null;
                return (
                  <button
                    key={k}
                    type="button"
                    className={s.promoBtn}
                    onClick={() => {
                      setPromo(null);
                      onMove(mv);
                    }}
                  >
                    <PieceIcon kind={k} color={state.turn} className={s.promoIcon} />
                    <strong>{PIECE_SHORT[k]}</strong>
                    <span>{PIECE_CHESS[k]}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className={s.promoCancel} onClick={() => setPromo(null)}>
              Bekor qilish
            </button>
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {cursor !== null
          ? `${sqName(cursor)}: ${state.board[cursor] === 0 ? "bo'sh" : `${PIECE_SHORT[kindOf(state.board[cursor])]}, ${SIDE_NAME[colorOf(state.board[cursor])]}`}`
          : ""}
      </p>
    </div>
  );
}
