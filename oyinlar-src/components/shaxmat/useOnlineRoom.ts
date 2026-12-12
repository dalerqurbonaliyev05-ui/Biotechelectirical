"use client";
// Onlayn xonaga ulanish: Telegram tekshiruvi, xonaga qo'shilish, davriy yangilanish (polling),
// yurish/taslim API chaqiruvlari. Holat serverda; mijoz faqat ko'rsatadi va yurishni optimistik qo'yadi.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_URL, BOT_USERNAME, POLL_MS } from "@/lib/shaxmat/online/config";
import { createApi, errorText, type ApiError, type ChessApi, type PlayerStats, type RoomReply } from "@/lib/shaxmat/online/api";
import { timeLeft, type Room } from "@/lib/shaxmat/online/room";
import { loadTelegram, roomFromLaunch, type TgWebApp } from "@/lib/shaxmat/online/tg";
import type { Color } from "@/lib/shaxmat/types";

export type TgState = "checking" | "inside" | "outside";
export interface PendingMove {
  from: number;
  to: number;
  promo?: number;
}

export interface OnlineApi {
  tg: TgState;
  /** Bot ulanganmi (BOT_USERNAME berilgan) */
  botConfigured: boolean;
  room: Room | null;
  me: Color | null;
  /** Bu qurilma serverga ulana oladimi (oxirgi so'rov muvaffaqiyatli bo'ldimi) */
  connected: boolean;
  busy: boolean;
  error: string | null;
  pending: PendingMove | null;
  /** Server vaqti − mahalliy vaqt (ms): soatni to'g'ri ko'rsatish uchun */
  offset: number;
  /** Raqib so'nggi marta qancha vaqt oldin ilovada ko'ringan (ms) */
  oppSeenAgo: number | null;
  /** Mening reytingim (Telegram ichida) */
  profile: { player: PlayerStats; rank: number | null } | null;
  create(options: { powerRules: boolean; extended: boolean }, color?: Color, time?: number): Promise<string | null>;
  join(code: string): Promise<boolean>;
  move(mv: PendingMove): Promise<void>;
  resign(): Promise<void>;
  offerDraw(): Promise<void>;
  answerDraw(accept: boolean): Promise<void>;
  leaderboard(): ReturnType<ChessApi["leaderboard"]>;
  dismissError(): void;
}

interface Snapshot {
  code: string;
  room: Room;
  me: Color | null;
  seenAgo?: { w: number | null; b: number | null };
}

export function useOnlineRoom(code: string | null, onLaunchCode: (code: string) => void): OnlineApi {
  const [tg, setTg] = useState<TgState>("checking");
  const [app, setApp] = useState<TgWebApp | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [offset, setOffset] = useState(0);
  const [profile, setProfile] = useState<OnlineApi["profile"]>(null);

  const launchCb = useRef(onLaunchCode);
  useEffect(() => {
    launchCb.current = onLaunchCode;
  });

  useEffect(() => {
    let alive = true;
    void loadTelegram().then((a) => {
      if (!alive) return;
      setApp(a);
      setTg(a ? "inside" : "outside");
      const launch = roomFromLaunch(a);
      if (a && launch) launchCb.current(launch.toUpperCase());
    });
    return () => {
      alive = false;
    };
  }, []);

  const api: ChessApi | null = useMemo(
    () => (app ? createApi({ url: API_URL, initData: () => app.initData }) : null),
    [app],
  );

  const accept = useCallback((c: string, r: RoomReply): boolean => {
    if (!r.ok) return false;
    if (typeof r.now === "number") setOffset(r.now - Date.now());
    setSnap((cur) => {
      if (cur && cur.code === c && cur.room.version > r.room.version) return cur;
      // reyting bazada keyinroq yozilishi mumkin — bir xil versiyada ham yangi ma'lumotni olamiz
      return { code: c, room: r.room, me: r.me, seenAgo: r.seenAgo ?? (cur?.code === c ? cur.seenAgo : undefined) };
    });
    return true;
  }, []);



  const fail = useCallback((e: ApiError): void => {
    setConnected(e !== "network");
    setError(errorText(e));
  }, []);

  // Xonaga qo'shilish (yaratuvchi uchun bu shunchaki holatni oladi)
  const joinedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!api || !code || joinedFor.current === code) return;
    joinedFor.current = code;
    let alive = true;
    void api.join(code).then((r) => {
      if (!alive) return;
      if (accept(code, r)) {
        setConnected(true);
        setError(null);
      } else if (!r.ok) {
        joinedFor.current = null;
        fail(r.error);
      }
    });
    return () => {
      alive = false;
      joinedFor.current = null;
    };
  }, [api, code, accept, fail]);

  const room = snap && snap.code === code ? snap.room : null;
  const me = snap && snap.code === code ? snap.me : null;
  const oppSeenAgo = snap && snap.code === code && me && snap.seenAgo ? snap.seenAgo[me === "w" ? "b" : "w"] : null;

  const ratingKey = room?.status === "finished" ? `${room.code}:${room.ratingChange ? 1 : 0}` : "";
  // Reytingim: Telegram ichida ochilganda va har o'yin tugagach (reyting yozilgach)
  useEffect(() => {
    if (!api) return;
    let alive = true;
    void api.profile().then((r) => {
      if (alive && r.ok) setProfile({ player: r.player, rank: r.rank });
    });
    return () => {
      alive = false;
    };
  }, [api, ratingKey]);
  const roomRef = useRef<{ room: Room | null; me: Color | null }>({ room: null, me: null });
  useEffect(() => {
    roomRef.current = { room, me };
  });

  // Davriy yangilanish: o'yin tugamaguncha (tugagach — reyting yozilguncha qisqa muddat)
  const finished = room?.status === "finished" && (room.ratingChange !== null || !room.rated);
  const have = room !== null;
  const offsetRef = useRef(0);
  useEffect(() => {
    offsetRef.current = offset;
  });
  useEffect(() => {
    if (!api || !code || !have || finished) return;
    let extra = 0;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const delay = (): number => {
      if (typeof document !== "undefined" && document.hidden) return POLL_MS.hidden;
      const { room: r, me: m } = roomRef.current;
      if (!r || r.status === "waiting") return POLL_MS.waiting;
      if (r.status === "finished") return 1500 * ++extra; // reyting natijasini kutamiz
      const turn: Color = r.moves.length % 2 === 0 ? "w" : "b";
      const base = turn === m ? POLL_MS.myTurn : POLL_MS.theirTurn;
      // vaqt tugaydigan paytda darhol so'raymiz — server o'yinni yakunlaydi
      const left = timeLeft(r, turn, Date.now() + offsetRef.current);
      return left === null ? base : Math.min(base, left + 400);
    };
    const tick = async (): Promise<void> => {
      if (stop) return;
      const r = await api.get(code, typeof document === "undefined" || !document.hidden);
      if (stop) return;
      if (r.ok) {
        setConnected(true);
        accept(code, r);
      } else if (r.error === "network") {
        setConnected(false);
      }
      if (extra > 4) return; // reyting yozilmadi — keyingi profil so'rovida yoziladi
      timer = setTimeout(() => void tick(), delay());
    };
    timer = setTimeout(() => void tick(), delay());
    const onVis = (): void => {
      if (!document.hidden) {
        clearTimeout(timer);
        timer = setTimeout(() => void tick(), 0);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [api, code, have, finished, accept]);

  const create: OnlineApi["create"] = useCallback(
    async (options, color, time) => {
      if (!api) return null;
      setBusy(true);
      setError(null);
      const r = await api.create(options, color, time);
      setBusy(false);
      if (!r.ok) {
        fail(r.error);
        return null;
      }
      setConnected(true);
      if (typeof r.now === "number") setOffset(r.now - Date.now());
      setSnap({ code: r.room.code, room: r.room, me: r.me });
      joinedFor.current = r.room.code;
      return r.room.code;
    },
    [api, fail],
  );

  const join: OnlineApi["join"] = useCallback(
    async (c) => {
      if (!api) return false;
      setBusy(true);
      setError(null);
      const r = await api.join(c);
      setBusy(false);
      if (!r.ok) {
        fail(r.error);
        return false;
      }
      setConnected(true);
      if (typeof r.now === "number") setOffset(r.now - Date.now());
      setSnap({ code: r.room.code, room: r.room, me: r.me });
      joinedFor.current = r.room.code;
      return true;
    },
    [api, fail],
  );

  const move: OnlineApi["move"] = useCallback(
    async (mv) => {
      if (!api || !code) return;
      setPending(mv);
      setError(null);
      const r = await api.move(code, mv);
      setPending(null);
      if (r.ok) {
        setConnected(true);
        accept(code, r);
      } else {
        fail(r.error);
        // server holatini qayta olamiz (masalan, yurish allaqachon qo'yilgan bo'lishi mumkin)
        const g = await api.get(code);
        accept(code, g);
      }
    },
    [api, code, accept, fail],
  );

  const simple = useCallback(
    async (run: (a: ChessApi, c: string) => Promise<RoomReply>): Promise<void> => {
      if (!api || !code) return;
      setBusy(true);
      setError(null);
      const r = await run(api, code);
      setBusy(false);
      if (r.ok) accept(code, r);
      else {
        fail(r.error);
        accept(code, await api.get(code));
      }
    },
    [api, code, accept, fail],
  );

  const resign: OnlineApi["resign"] = useCallback(() => simple((a, c) => a.resign(c)), [simple]);
  const offerDraw: OnlineApi["offerDraw"] = useCallback(() => simple((a, c) => a.offerDraw(c)), [simple]);
  const answerDraw: OnlineApi["answerDraw"] = useCallback(
    (yes) => simple((a, c) => (yes ? a.acceptDraw(c) : a.declineDraw(c))),
    [simple],
  );
  const leaderboard: OnlineApi["leaderboard"] = useCallback(
    async () => (api ? api.leaderboard() : { ok: false, error: "unauthorized" }),
    [api],
  );

  return {
    tg,
    botConfigured: BOT_USERNAME !== "",
    room,
    me,
    connected,
    busy,
    error,
    pending,
    offset,
    oppSeenAgo,
    profile,
    create,
    join,
    move,
    resign,
    offerDraw,
    answerDraw,
    leaderboard,
    dismissError: () => setError(null),
  };
}
