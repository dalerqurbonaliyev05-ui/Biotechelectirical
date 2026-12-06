"use client";
// Sinf rejimi uchun React ilgaklari: Firebase'ga ulanish, xona mijozi, qaytish hisoblagichi, hash-marshrut.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { doc, getDoc } from "firebase/firestore";
import { ensureUser, envFirebase, openFirebase, type FbHandle } from "../firebase";
import { RoomClient, type ClientMode, type RoomView } from "../client";
import { HostDriver } from "../driver";
import type { RoomDoc } from "../types";

export type Conn =
  | { status: "init" }
  | { status: "nofirebase" }
  | { status: "error"; error: string }
  | { status: "ready"; h: FbHandle; uid: string };

/** Firebase'ga anonim ulanish (kalitlar .env.local dan). */
export function useFirebase(): Conn {
  const [conn, setConn] = useState<Conn>({ status: "init" });
  useEffect(() => {
    let dead = false;
    const env = envFirebase();
    const run = async () => {
      if (!env) { setConn({ status: "nofirebase" }); return; }
      try {
        const h = openFirebase(env.config, env.emulator);
        const u = await ensureUser(h);
        if (!dead) setConn({ status: "ready", h, uid: u.uid });
      } catch (e) {
        if (!dead) setConn({ status: "error", error: (e as Error).message || "Ulanib bo'lmadi" });
      }
    };
    void run();
    return () => { dead = true; };
  }, []);
  return conn;
}

const EMPTY: RoomView = { version: 0, error: null, loaded: false, room: null, members: [], me: null, log: [], plans: [], chat: [], st: null };
const noopSub = () => () => undefined;

/** Xona mijozi: o'qituvchi (xona egasi), o'quvchi yoki ekran (kuzatuvchi) rejimida. */
export function useRoom(conn: Extract<Conn, { status: "ready" }> | null, code: string | null, screen: boolean) {
  const [client, setClient] = useState<RoomClient | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  useEffect(() => {
    if (!conn || !code) return;
    let dead = false;
    let made: RoomClient | null = null;
    const run = async () => {
      try {
        const snap = await getDoc(doc(conn.h.db, "yjRooms", code));
        if (dead) return;
        if (!snap.exists()) { setFail("Bunday xona topilmadi. Kodni tekshiring."); return; }
        const room = snap.data() as RoomDoc;
        const mode: ClientMode = screen ? "spectator" : room.hostUid === conn.uid ? "host" : "player";
        made = new RoomClient(conn.h, code, conn.uid, mode);
        made.start();
        setFail(null);
        setClient(made);
      } catch (e) {
        if (!dead) setFail((e as Error).message || "Xonani ochib bo'lmadi");
      }
    };
    void run();
    return () => { dead = true; made?.stop(); setClient(null); };
  }, [conn, code, screen]);
  const view = useSyncExternalStore(client ? client.subscribe : noopSub, client ? client.getView : () => EMPTY, () => EMPTY);
  return { client, view, fail };
}

/** O'quvchi yurak urishi (onlayn belgisi + soat farqi). */
export function usePing(client: RoomClient | null, active: boolean) {
  useEffect(() => {
    if (!client || !active || client.mode !== "player") return;
    client.startPing();
  }, [client, active]);
}

/** O'qituvchi mijozida avtomatika sikli. */
export function useHostDriver(client: RoomClient | null) {
  const ref = useRef<HostDriver | null>(null);
  useEffect(() => {
    if (!client || client.mode !== "host") return;
    const d = new HostDriver(client);
    ref.current = d;
    d.start();
    return () => { d.stop(); ref.current = null; };
  }, [client]);
}

/** Muddatgacha qolgan soniyalar (server soatiga tuzatilgan). */
export function useCountdown(client: RoomClient | null, deadline: number | null, paused: boolean, pausedLeft: number | null): number | null {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 500);
    return () => clearInterval(t);
  }, []);
  if (paused) return pausedLeft === null ? null : Math.max(0, Math.ceil(pausedLeft / 1000));
  if (deadline === null || !client) return null;
  return Math.max(0, Math.ceil((deadline - client.now()) / 1000));
}

export { goClass, leaveClass, useRoute } from "../route";
export type { Route } from "../route";
