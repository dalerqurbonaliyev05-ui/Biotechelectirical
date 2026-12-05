"use client";
// Onlayn xonaga ulanish: Telegram tekshiruvi, xonaga qo'shilish, davriy yangilanish (polling),
// yurish/taslim API chaqiruvlari. Holat serverda; mijoz faqat ko'rsatadi va yurishni optimistik qo'yadi.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_URL, BOT_USERNAME, POLL_MS } from "@/lib/shaxmat/online/config";
import { createApi, errorText, type ApiError, type ChessApi, type RoomReply } from "@/lib/shaxmat/online/api";
import type { Room } from "@/lib/shaxmat/online/room";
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
  create(options: { powerRules: boolean; extended: boolean }, color?: Color): Promise<string | null>;
  join(code: string): Promise<boolean>;
  move(mv: PendingMove): Promise<void>;
  resign(): Promise<void>;
  dismissError(): void;
}

interface Snapshot {
  code: string;
  room: Room;
  me: Color | null;
}

export function useOnlineRoom(code: string | null, onLaunchCode: (code: string) => void): OnlineApi {
  const [tg, setTg] = useState<TgState>("checking");
  const [app, setApp] = useState<TgWebApp | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);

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
    setSnap((cur) => (cur && cur.code === c && cur.room.version > r.room.version ? cur : { code: c, room: r.room, me: r.me }));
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
  const roomRef = useRef<{ room: Room | null; me: Color | null }>({ room: null, me: null });
  useEffect(() => {
    roomRef.current = { room, me };
  });

  // Davriy yangilanish: o'yin tugamaguncha
  const finished = room?.status === "finished";
  const have = room !== null;
  useEffect(() => {
    if (!api || !code || !have || finished) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const delay = (): number => {
      if (typeof document !== "undefined" && document.hidden) return POLL_MS.hidden;
      const { room: r, me: m } = roomRef.current;
      if (!r || r.status === "waiting") return POLL_MS.waiting;
      const turn: Color = r.moves.length % 2 === 0 ? "w" : "b";
      return turn === m ? POLL_MS.myTurn : POLL_MS.theirTurn;
    };
    const tick = async (): Promise<void> => {
      if (stop) return;
      const r = await api.get(code);
      if (stop) return;
      if (r.ok) {
        setConnected(true);
        accept(code, r);
      } else if (r.error === "network") {
        setConnected(false);
      }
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
    async (options, color) => {
      if (!api) return null;
      setBusy(true);
      setError(null);
      const r = await api.create(options, color);
      setBusy(false);
      if (!r.ok) {
        fail(r.error);
        return null;
      }
      setConnected(true);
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

  const resign: OnlineApi["resign"] = useCallback(async () => {
    if (!api || !code) return;
    setBusy(true);
    const r = await api.resign(code);
    setBusy(false);
    if (r.ok) accept(code, r);
    else fail(r.error);
  }, [api, code, accept, fail]);

  return {
    tg,
    botConfigured: BOT_USERNAME !== "",
    room,
    me,
    connected,
    busy,
    error,
    pending,
    create,
    join,
    move,
    resign,
    dismissError: () => setError(null),
  };
}
