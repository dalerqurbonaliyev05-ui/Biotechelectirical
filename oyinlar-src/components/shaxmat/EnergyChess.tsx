"use client";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { sfx } from "@/lib/games/audio";
import { readJSON, useStored, writeJSON } from "@/lib/games/storage";
import { explainMove } from "@/lib/shaxmat/explain";
import { analyze, emptyRecord, isGameRecord } from "@/lib/shaxmat/game";
import { isLinked, networkEdges } from "@/lib/shaxmat/power";
import type { AiLevel } from "@/lib/shaxmat/rules.config";
import { SIDE_NAME, type Color, type GameRecord, type Move } from "@/lib/shaxmat/types";
import type { AiRequest } from "@/lib/shaxmat/ai.worker";
import type { SearchInfo } from "@/lib/shaxmat/ai";
import Board, { type CutEdge } from "./Board";
import Modal from "./Modal";
import NewGameDialog, { type Cfg, type OnlineIntent } from "./NewGameDialog";
import OnlinePanel from "./OnlinePanel";
import { useOnlineRoom } from "./useOnlineRoom";
import { BOT_USERNAME } from "@/lib/shaxmat/online/config";
import { setClosingConfirmation } from "@/lib/shaxmat/online/tg";
import { AWAY_MS, timeLeft } from "@/lib/shaxmat/online/room";
import { changeText, ratingEvents, SKIP_TEXT } from "@/lib/shaxmat/online/rating";
import LeaderboardDialog from "./LeaderboardDialog";
import { MAIN_SITE_HREF } from "@/lib/seo";
import RulesDialog from "./RulesDialog";
import SidePanel from "./SidePanel";
import { playRecord } from "./replayCache";
import { resultText } from "./texts";
import s from "./EnergyChess.module.css";

const GAME_KEY = "shaxmat:game:v1";
const CFG_KEY = "shaxmat:cfg:v1";
const ROOM_KEY = "shaxmat:room:v1";
const EMPTY: GameRecord = emptyRecord();
const DEFAULT_CFG: Cfg = { mode: "ai", level: "medium", human: "w" };

const LEVEL_NAME: Record<AiLevel, string> = { easy: "oson", medium: "o'rta", hard: "qiyin" };

function turnAfter(plies: number): Color {
  return plies % 2 === 0 ? "w" : "b";
}

export default function EnergyChess() {
  const stored = useStored<GameRecord>(GAME_KEY, EMPTY);
  const cfgStored = useStored<Cfg>(CFG_KEY, DEFAULT_CFG);
  const roomCode = useStored<string | null>(ROOM_KEY, null);
  const cfg: Cfg =
    cfgStored && (cfgStored.mode === "pvp" || cfgStored.mode === "ai" || cfgStored.mode === "online") ? cfgStored : DEFAULT_CFG;
  const isOnline = cfg.mode === "online";

  // ----- onlayn xona (server — haqiqat manbasi) -----
  const online = useOnlineRoom(isOnline ? roomCode : null, (code) => {
    writeJSON<string | null>(ROOM_KEY, code);
    writeJSON<Cfg>(CFG_KEY, { ...DEFAULT_CFG, mode: "online" });
  });
  const onlineRoom = isOnline ? online.room : null;
  const myColor: Color | null = isOnline ? online.me : null;

  const localRecord = isGameRecord(stored) ? stored : EMPTY;
  const record: GameRecord = useMemo(() => {
    if (!isOnline) return localRecord;
    if (!onlineRoom) return EMPTY;
    const moves = [...onlineRoom.moves] as GameRecord["moves"];
    if (online.pending) moves.push(online.pending as GameRecord["moves"][number]);
    const external = onlineRoom.result && (onlineRoom.result.reason === "timeout" || onlineRoom.result.reason === "agreement");
    return {
      v: 1,
      options: onlineRoom.options,
      moves,
      ...(onlineRoom.resigned ? { resigned: onlineRoom.resigned } : {}),
      ...(external && onlineRoom.result ? { final: onlineRoom.result } : {}),
    };
  }, [isOnline, localRecord, onlineRoom, online.pending]);

  const played = useMemo(() => playRecord(record), [record]);
  const last = played.states.length - 1;

  const [view, setView] = useState<number | null>(null);
  const [flip, setFlip] = useState(false);
  const [network, setNetwork] = useState(false);
  const [dlg, setDlg] = useState<null | "new" | "rules" | "resign" | "draw" | "top">(null);

  const idx = view !== null && view <= last ? view : last;
  const live = idx === last;
  const state = played.states[idx];
  const liveState = played.states[last];
  const analysis = useMemo(() => analyze(state), [state]);
  const lastMove = idx > 0 ? played.moves[idx - 1] : null;

  const power = state.options.powerRules;
  const over = liveState.result !== null;
  const aiTurn = cfg.mode === "ai" && !over && liveState.turn !== cfg.human;
  const onlineLive = isOnline && onlineRoom?.status === "playing" && !online.pending;
  const interactive =
    live &&
    !over &&
    (cfg.mode === "pvp" || (cfg.mode === "ai" && liveState.turn === cfg.human) || (onlineLive && liveState.turn === myColor));
  const viewer: Color = cfg.mode === "ai" ? cfg.human : isOnline ? (myColor ?? "w") : "w";
  const bottom: Color = (viewer === "b") !== flip ? "b" : "w";
  const top: Color = bottom === "w" ? "b" : "w";

  // ----- yurish qo'shish -----
  const pushMove = (mv: { from: number; to: number; promo?: number }): void => {
    if (isOnline) {
      setView(null);
      void online.move(mv);
      return;
    }
    const cur = readJSON<GameRecord>(GAME_KEY, EMPTY);
    const rec = isGameRecord(cur) ? cur : EMPTY;
    const p = playRecord(rec);
    if (p.states[p.states.length - 1].result) return;
    const entry = mv.promo ? { from: mv.from, to: mv.to, promo: mv.promo as 2 | 3 | 4 | 5 } : { from: mv.from, to: mv.to };
    writeJSON<GameRecord>(GAME_KEY, { ...rec, moves: [...rec.moves, entry] });
    setView(null);
  };

  // ----- kompyuter raqib -----
  const workerRef = useRef<Worker | null>(null);
  const reqId = useRef(0);
  const invalidate = (): void => {
    reqId.current++;
  };
  const onAiDone = useEffectEvent((id: number, info: SearchInfo) => {
    if (id !== reqId.current || !info.move) return;
    pushMove(info.move);
  });

  useEffect(() => {
    try {
      const w = new Worker(new URL("../../lib/shaxmat/ai.worker.ts", import.meta.url));
      w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; info?: SearchInfo }>) => {
        if (e.data.ok && e.data.info) onAiDone(e.data.id, e.data.info);
      };
      workerRef.current = w;
      return () => {
        w.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
    }
  }, []);

  const plies = record.moves.length;
  useEffect(() => {
    if (!aiTurn) return;
    const id = ++reqId.current;
    const t = setTimeout(() => {
      const w = workerRef.current;
      if (w) {
        const req: AiRequest = { id, state: liveState, level: cfg.level };
        w.postMessage(req);
      } else {
        // Worker ishlamasa — asosiy oqimda (sahifa qisqa muddat qotishi mumkin)
        void import("@/lib/shaxmat/ai").then(({ searchBest }) => onAiDone(id, searchBest(liveState, cfg.level)));
      }
    }, 280);
    return () => {
      clearTimeout(t);
      invalidate();
    };
    // liveState plies bilan birga o'zgaradi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiTurn, plies, cfg.level, record.options]);

  // Onlayn o'yin davomida Mini App'ni tasodifan yopishdan oldin so'raladi
  const onlineActive = isOnline && onlineRoom?.status === "playing";
  useEffect(() => {
    setClosingConfirmation(onlineActive);
    return () => setClosingConfirmation(false);
  }, [onlineActive]);

  // ----- onlayn soat -----
  const clockRunning = onlineActive && !!onlineRoom?.clock && onlineRoom.clock.since !== null;
  const [clockNow, setClockNow] = useState(0);
  useEffect(() => {
    if (!clockRunning) return;
    const id = setInterval(() => setClockNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [clockRunning]);
  const clockFor = (c: Color): { ms: number; running: boolean } | undefined => {
    if (!isOnline || !onlineRoom?.clock) return undefined;
    const running = clockRunning && liveState.turn === c;
    // soat to'xtagan bo'lsa (yoki birinchi taktgacha) — serverdagi qiymat
    const ms = clockRunning && clockNow > 0 ? (timeLeft(onlineRoom, c, clockNow + online.offset) ?? 0) : onlineRoom.clock[c];
    return { ms, running };
  };

  // ----- tovush -----
  const prevPlies = useRef(plies);
  useEffect(() => {
    if (plies > prevPlies.current) {
      const mv = played.moves[plies - 1];
      if (liveState.result) sfx.rhythm();
      else if (mv?.capture) sfx.doira(true);
      else sfx.tak();
    }
    prevPlies.current = plies;
  }, [plies, played, liveState.result]);

  // ----- tushuntirish va uzilgan chiziqlar -----
  const notes = useMemo(
    () => (idx > 0 ? explainMove(played.states[idx - 1], played.moves[idx - 1], played.states[idx]) : []),
    [played, idx],
  );

  const cuts: CutEdge[] = useMemo(() => {
    if (!network || !power || idx === 0) return [];
    const before = played.states[idx - 1].board;
    const now = played.states[idx].board;
    const idsBefore = played.ids[idx - 1];
    const idsNow = played.ids[idx];
    const where = new Map<number, number>();
    for (let q = 0; q < 64; q++) if (idsNow[q] >= 0) where.set(idsNow[q], q);
    const out: CutEdge[] = [];
    for (const c of ["w", "b"] as Color[]) {
      for (const e of networkEdges(before, c)) {
        const ia = idsBefore[e.a];
        const ib = idsBefore[e.b];
        const qa = where.get(ia) ?? e.a;
        const qb = where.get(ib) ?? e.b;
        const aAlive = where.has(ia);
        const bAlive = where.has(ib);
        if (aAlive && bAlive && isLinked(now, qa, qb)) continue;
        if (!aAlive && !bAlive) continue;
        out.push({ a: qa, b: qb, color: c });
      }
    }
    return out;
  }, [network, power, played, idx]);

  // ----- ro'yxat -----
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el && live) el.scrollTop = el.scrollHeight;
  }, [plies, live]);

  // ----- harakatlar -----
  const canUndo = !isOnline && plies > 0 && !(cfg.mode === "ai" && cfg.human === "b" && plies <= 1 && !record.resigned);
  const undo = (): void => {
    if (!canUndo) return;
    setView(null);
    if (record.resigned) {
      writeJSON<GameRecord>(GAME_KEY, { ...record, resigned: undefined });
      return;
    }
    const moves = record.moves.slice(0, -1);
    if (cfg.mode === "ai") while (moves.length > 0 && turnAfter(moves.length) !== cfg.human) moves.pop();
    writeJSON<GameRecord>(GAME_KEY, { ...record, moves });
  };
  const offerDrawNow = (): void => {
    void online.offerDraw();
    setDlg(null);
  };
  const resignNow = (): void => {
    if (isOnline) {
      void online.resign();
      setDlg(null);
      return;
    }
    const loser: Color = cfg.mode === "ai" ? cfg.human : liveState.turn;
    writeJSON<GameRecord>(GAME_KEY, { ...record, resigned: loser });
    setDlg(null);
  };
  const startNew = (next: Cfg, opts: { powerRules: boolean; extended: boolean }, intent?: OnlineIntent): void => {
    if (next.mode === "online") {
      if (!intent) return;
      const go =
        intent.kind === "create"
          ? online.create(opts, intent.color, intent.time)
          : online.join(intent.code).then((ok) => (ok ? intent.code : null));
      void go.then((code) => {
        if (!code) return;
        writeJSON<string | null>(ROOM_KEY, code);
        writeJSON<Cfg>(CFG_KEY, { ...next, mode: "online" });
        setView(null);
        setFlip(false);
        setDlg(null);
      });
      return;
    }
    writeJSON<string | null>(ROOM_KEY, null);
    writeJSON<Cfg>(CFG_KEY, next);
    writeJSON<GameRecord>(GAME_KEY, emptyRecord(opts));
    setView(null);
    setFlip(false);
    setDlg(null);
  };

  // olingan figuralar (har bir tomon bo'yicha)
  const capturedBy = useMemo(() => {
    const out: Record<Color, number[]> = { w: [], b: [] };
    for (let i = 0; i < idx; i++) {
      const cap = played.moves[i].capture;
      const ep = played.moves[i].kind === "ep";
      const mover = i % 2 === 0 ? "w" : "b";
      if (cap) out[mover].push(cap);
      else if (ep) out[mover].push(mover === "w" ? -1 : 1);
    }
    return out;
  }, [played, idx]);

  // Raqib kutilayotganda kod va havola taxta tepasida turadi (telefonda pastga aylantirmaslik uchun)
  const panelOnTop = isOnline && (!onlineRoom || onlineRoom.status === "waiting");
  const onlinePanel = isOnline ? <OnlinePanel online={online} code={roomCode} onNew={() => setDlg("new")} /> : null;

  const res = state.result;
  const rt = res ? resultText(res) : null;

  // Onlayn: reyting natijasi, durang taklifi, raqib ilovada emasmi
  let ratingLine: React.ReactNode = null;
  if (isOnline && onlineRoom?.status === "finished" && myColor && live) {
    const ch = onlineRoom.ratingChange?.[myColor];
    const ev = ratingEvents(onlineRoom);
    if (ch) {
      const d = ch.after - ch.before;
      ratingLine = (
        <div className={`${s.ratingLine} ${d > 0 ? s.up : d < 0 ? s.down : ""}`}>Reyting: {changeText(ch)}</div>
      );
    } else if (!Array.isArray(ev) && ev.skip !== "not-finished") {
      ratingLine = <div className={s.ratingLine}>{SKIP_TEXT[ev.skip]}</div>;
    } else if (Array.isArray(ev)) {
      ratingLine = <div className={s.ratingLine}>Reyting hisoblanmoqda…</div>;
    }
  }
  const oppColor: Color | null = myColor ? (myColor === "w" ? "b" : "w") : null;
  const playingOnline = isOnline && onlineRoom?.status === "playing";
  const drawFromOpp = playingOnline && oppColor !== null && onlineRoom?.draw.offer === oppColor;
  const drawFromMe = playingOnline && myColor !== null && onlineRoom?.draw.offer === myColor;
  const canOfferDraw =
    playingOnline && !!myColor && !onlineRoom?.draw.offer && (onlineRoom?.draw.lastPly[myColor] ?? -1) < (onlineRoom?.moves.length ?? 0);
  const oppAway = playingOnline && online.oppSeenAgo !== null && online.oppSeenAgo > AWAY_MS;
  const inCheck = !res && analysis.check;
  const toMove = state.turn;
  const tagFor = (c: Color): string | undefined => {
    if (cfg.mode === "ai") return c === cfg.human ? "siz" : `kompyuter · ${LEVEL_NAME[cfg.level]}`;
    if (isOnline && onlineRoom) {
      const p = c === "w" ? onlineRoom.white : onlineRoom.black;
      const rating = c === myColor && online.profile ? online.profile.player.rating : p?.rating;
      const r = rating !== undefined ? ` · ${rating}` : "";
      if (c === myColor) return `siz${r}`;
      return p ? `${p.name}${r}` : "raqib kutilmoqda";
    }
    return undefined;
  };

  const statusCls = [
    s.card,
    s.status,
    res ? s.statusEnd : inCheck ? s.statusCheck : toMove === "w" ? s.statusW : s.statusB,
  ].join(" ");

  return (
    <div className={s.root}>
      <div className={s.inner}>
        <div className={s.head}>
          <div>
            {/* basePath (/oyinlar) dan tashqariga — shuning uchun next/link emas */}
            <a className={s.back} href={`${MAIN_SITE_HREF}#apps`}>
              ← EnergyVibe · Ilovalar
            </a>
            <h1 className={s.title}>Energetika shaxmati</h1>
            <p className={s.sub}>
              Shimol va Janub tarmoqlari · {power ? "ulanish zanjiri qoidasi bilan" : "klassik shaxmat (energiya qoidalarisiz)"}
              {state.options.extended ? " · kengaytirilgan" : ""}
            </p>
          </div>
          <div className={s.toolbar} role="toolbar" aria-label="O'yin boshqaruvi">
            <button type="button" className={`${s.tb} ${s.tbPrimary}`} onClick={() => setDlg("new")}>
              Yangi o&apos;yin
            </button>
            <button type="button" className={s.tb} onClick={undo} disabled={!canUndo} aria-label="Ortga" title="Ortga">
              ↶<span className={s.tbText}> Ortga</span>
            </button>
            <button type="button" className={s.tb} onClick={() => setFlip((f) => !f)} aria-label="Aylantirish" title="Taxtani aylantirish">
              ⇅<span className={s.tbText}> Aylantirish</span>
            </button>
            <button
              type="button"
              className={s.tb}
              aria-pressed={network}
              disabled={!power}
              onClick={() => setNetwork((n) => !n)}
              title={power ? "Figuralar orasidagi ulanish chiziqlarini ko'rsatish" : "Klassik rejimda tarmoq yo'q"}
              aria-label="Tarmoq ko'rinishi"
            >
              ⚡<span className={s.tbText}> Tarmoq ko&apos;rinishi</span>
            </button>
            {isOnline && (
              <button
                type="button"
                className={s.tb}
                onClick={() => setDlg("draw")}
                disabled={!canOfferDraw || online.busy}
                title="Raqibga durang taklif qilish"
                aria-label="Durang taklif qilish"
              >
                ½<span className={s.tbText}> Durang</span>
              </button>
            )}
            <button
              type="button"
              className={`${s.tb} ${s.tbDanger}`}
              onClick={() => setDlg("resign")}
              disabled={over || (isOnline && onlineRoom?.status !== "playing")}
            >
              Taslim
            </button>
            {online.tg === "inside" && (
              <button type="button" className={s.tb} onClick={() => setDlg("top")} aria-label="Reyting jadvali" title="Reyting jadvali">
                🏆<span className={s.tbText}> Reyting{online.profile ? ` ${online.profile.player.rating}` : ""}</span>
              </button>
            )}
            <button type="button" className={s.tb} onClick={() => setDlg("rules")}>
              Qoidalar
            </button>
          </div>
        </div>

        <div className={s.layout}>
          <div className={s.boardCol}>
            {panelOnTop && onlinePanel}
            {drawFromOpp && (
              <div className={`${s.card} ${s.drawAsk}`} role="alert">
                <p>Raqib durang taklif qilmoqda. Qabul qilsangiz, sizning reytingingiz o&apos;zgarmaydi.</p>
                <div className={s.onlineActions}>
                  <button
                    type="button"
                    className={`${s.tb} ${s.tbPrimary}`}
                    disabled={online.busy}
                    onClick={() => void online.answerDraw(true)}
                  >
                    Qabul qilish
                  </button>
                  <button type="button" className={s.tb} disabled={online.busy} onClick={() => void online.answerDraw(false)}>
                    Rad etish
                  </button>
                </div>
              </div>
            )}
            <SidePanel
              color={top}
              state={state}
              analysis={analysis}
              captured={capturedBy[top]}
              tag={tagFor(top)}
              thinking={aiTurn && toMove === top}
              clock={clockFor(top)}
            />
            <Board
              state={state}
              ids={played.ids[idx]}
              analysis={analysis}
              flipped={bottom === "b"}
              lastMove={lastMove}
              interactive={interactive}
              ply={idx}
              showNetwork={network}
              cuts={cuts}
              onMove={(mv: Move) => pushMove(mv)}
            />
            <SidePanel
              color={bottom}
              state={state}
              analysis={analysis}
              captured={capturedBy[bottom]}
              tag={tagFor(bottom)}
              thinking={aiTurn && toMove === bottom}
              clock={clockFor(bottom)}
            />
          </div>

          <div className={s.sideCol}>
            {!live && (
              <div className={s.review} role="status">
                <span>
                  Ko&apos;rib chiqish: {idx}-yurishdan keyingi holat
                </span>
                <button type="button" className={s.tb} onClick={() => setView(null)}>
                  Joriy holatga qaytish
                </button>
              </div>
            )}

            {isOnline && !panelOnTop && onlinePanel}

            <div className={statusCls} role="status" aria-live="polite">
              <span className={toMove === "w" ? s.dotW : s.dotB} aria-hidden="true" />
              <div>
                {rt ? (
                  <>
                    <div className={s.endTitle}>{rt.title}</div>
                    <small>{rt.detail}</small>
                    {ratingLine}
                    <div style={{ marginTop: 10 }}>
                      <button type="button" className={`${s.tb} ${s.tbPrimary}`} onClick={() => setDlg("new")}>
                        Yangi o&apos;yin
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {inCheck ? `Dispetcherga xavf! — ${SIDE_NAME[toMove]}` : `Navbat: ${SIDE_NAME[toMove]}`}
                    <small>
                      {aiTurn && live
                        ? "Kompyuter o'ylayapti…"
                        : isOnline && !onlineRoom
                          ? "Onlayn xonaga ulanilmoqda…"
                          : isOnline && onlineRoom?.status === "waiting"
                            ? "Raqib qo'shilishini kutyapmiz."
                            : isOnline && !over && live && liveState.turn !== myColor
                              ? "Raqib yurishini kuting…"
                              : isOnline && !over && live
                                ? `Siz — ${SIDE_NAME[myColor ?? "w"]}. Sizning navbatingiz.`
                                : inCheck
                          ? "Dispetcherni himoyalang: xavfni yo'qoting yoki uni uzoqlashtiring."
                          : cfg.mode === "ai"
                            ? `Siz — ${SIDE_NAME[cfg.human]}. Figurani bosing yoki sudrab yuring.`
                            : "Ikki o'yinchi bitta qurilmada. Figurani bosing yoki sudrab yuring."}
                    </small>
                    {oppAway && live && (
                      <small className={s.down}>Raqib ilovada ko&apos;rinmayapti. Uning vaqti tugasa, siz yutasiz.</small>
                    )}
                    {drawFromMe && <small>Durang taklifingiz yuborildi — raqib javobini kutyapmiz.</small>}
                  </>
                )}
              </div>
            </div>

            <div className={`${s.card} ${s.explain}`}>
              <h2>Nima bo&apos;ldi?</h2>
              {idx > 0 && <span className={s.san}>{idx % 2 === 1 ? `${Math.ceil(idx / 2)}.` : `${idx / 2}...`} {played.sans[idx - 1]}</span>}
              {idx === 0 ? (
                <p>
                  {power
                    ? "Hamma figuralar generatorga ulangan. Har bir yurishdan keyin tarmoq qayta hisoblanadi: ulanishini yo'qotgan figura yura olmaydi. Raqib Dispetcherini o'chiring!"
                    : "Klassik shaxmat: energiya qoidalari o'chirilgan."}
                </p>
              ) : (
                notes.map((n, i) => <p key={i}>{n}</p>)
              )}
            </div>

            <div className={s.card}>
              <h2>Yurishlar</h2>
              <div ref={listRef} className={s.moves} role="list">
                {plies === 0 && <span className={s.empty}>Hali yurish yo&apos;q.</span>}
                {Array.from({ length: Math.ceil(played.sans.length / 2) }, (_, r) => (
                  <MoveRow
                    key={r}
                    n={r + 1}
                    white={played.sans[r * 2]}
                    black={played.sans[r * 2 + 1]}
                    active={idx}
                    onPick={(i) => setView(i === last ? null : i)}
                  />
                ))}
              </div>
              <div className={s.formFoot} style={{ justifyContent: "flex-start", marginTop: 8 }}>
                <button type="button" className={s.tb} onClick={() => setView(Math.max(0, idx - 1))} disabled={idx === 0}>
                  ‹
                </button>
                <button type="button" className={s.tb} onClick={() => setView(idx + 1 >= last ? null : idx + 1)} disabled={live}>
                  ›
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <NewGameDialog
        open={dlg === "new"}
        onClose={() => setDlg(null)}
        initial={{ cfg, options: record.options }}
        onStart={startNew}
        online={{
          tg: online.tg,
          botConfigured: BOT_USERNAME !== "",
          botUsername: BOT_USERNAME,
          busy: online.busy,
          error: online.error,
          rating: online.profile?.player.rating,
        }}
      />
      <LeaderboardDialog open={dlg === "top"} onClose={() => setDlg(null)} load={online.leaderboard} />
      <Modal open={dlg === "draw"} onClose={() => setDlg(null)} title="Durang taklif qilasizmi?">
        <p className={s.hint} style={{ marginBottom: 14 }}>
          Raqib qabul qilsa, o&apos;yin durang bilan tugaydi va <b>sizning reytingingizdan 1 ayriladi</b> (raqibniki o&apos;zgarmaydi). Rad
          etsa yoki javob o&apos;rniga yursa, o&apos;yin davom etadi.
        </p>
        <div className={s.formFoot}>
          <button type="button" className={s.tb} onClick={() => setDlg(null)}>
            Bekor qilish
          </button>
          <button type="button" className={`${s.tb} ${s.tbPrimary}`} onClick={offerDrawNow}>
            Taklif qilish
          </button>
        </div>
      </Modal>
      <RulesDialog open={dlg === "rules"} onClose={() => setDlg(null)} />
      <Modal open={dlg === "resign"} onClose={() => setDlg(null)} title="Taslim bo'lasizmi?">
        <p className={s.hint} style={{ marginBottom: 14 }}>
          {SIDE_NAME[cfg.mode === "ai" ? cfg.human : isOnline ? (myColor ?? liveState.turn) : liveState.turn]} taslim bo&apos;ladi, o&apos;yin tugaydi.
        </p>
        <div className={s.formFoot}>
          <button type="button" className={s.tb} onClick={() => setDlg(null)}>
            Davom etish
          </button>
          <button type="button" className={`${s.tb} ${s.tbDanger}`} onClick={resignNow}>
            Taslim bo&apos;lish
          </button>
        </div>
      </Modal>
    </div>
  );
}

function MoveRow({
  n,
  white,
  black,
  active,
  onPick,
}: {
  n: number;
  white: string;
  black?: string;
  active: number;
  onPick: (ply: number) => void;
}) {
  const wi = n * 2 - 1;
  const bi = n * 2;
  return (
    <>
      <span className={s.num} role="listitem">
        {n}.
      </span>
      <button type="button" className={`${s.mv} ${active === wi ? s.mvOn : ""}`} onClick={() => onPick(wi)}>
        {white}
      </button>
      {black ? (
        <button type="button" className={`${s.mv} ${active === bi ? s.mvOn : ""}`} onClick={() => onPick(bi)}>
          {black}
        </button>
      ) : (
        <span />
      )}
    </>
  );
}

