"use client";
// Sinf rejimi ildizi: hash-marshrut (#sinf, #sinf/KOD, #sinf/KOD/ekran) va rol bo'yicha ko'rinish.
import { useEffect } from "react";
import { writeJSON } from "@/lib/games/storage";
import ClassHome, { LAST_ROOM_KEY } from "./ClassHome";
import PlayerRoom from "./PlayerRoom";
import ProjectorScreen from "./ProjectorScreen";
import TeacherRoom from "./TeacherRoom";
import { goClass, useFirebase, useRoom, useRoute } from "./hooks";
import s from "../../ui/yuklama.module.css";

export default function ClassroomApp() {
  const route = useRoute();
  const conn = useFirebase();
  const ready = conn.status === "ready" ? conn : null;
  const { client, view, fail } = useRoom(ready, route.code, route.screen);

  useEffect(() => { if (route.code && view.room) writeJSON(LAST_ROOM_KEY, route.code); }, [route.code, view.room]);

  if (!route.code) return <ClassHome conn={conn} />;
  if (conn.status !== "ready") return <ClassHome conn={conn} />;
  if (fail) return <div><div className={s.hint} role="alert" style={{ borderColor: "var(--bad)" }}>{fail}</div><button type="button" className={s.tb} onClick={() => goClass(null)}>Orqaga</button></div>;
  if (!client) return <p className={s.hint}>Xonaga ulanmoqda…</p>;
  if (client.mode === "spectator") return <ProjectorScreen client={client} view={view} />;
  if (client.mode === "host") return <TeacherRoom client={client} view={view} />;
  return <PlayerRoom client={client} view={view} />;
}
