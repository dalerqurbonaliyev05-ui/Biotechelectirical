"use client";
// Sinf rejimi bosh sahifasi: o'qituvchi xona yaratadi, o'quvchi kod bilan qo'shiladi.
import { useState } from "react";
import { newSeed } from "../../ui/session";
import { readJSON, writeJSON } from "@/lib/games/storage";
import { FIRM_COLORS } from "../../ui/theme";
import { createRoom } from "../client";
import type { Conn } from "./hooks";
import { goClass } from "./hooks";
import { DEFAULT_CLASS, type ClassSettings } from "../types";
import s from "../../ui/yuklama.module.css";

export const NICK_KEY = "yj:nick";
export const LAST_ROOM_KEY = "yj:lastRoom";
const TEAM_DEFAULTS = ["Qizil Quyosh", "Ko'k Shamol", "Yashil Daryo", "Binafsha Chaqmoq"];

export default function ClassHome({ conn }: { conn: Conn }) {
  const [code, setCode] = useState("");
  const last = readJSON<string>(LAST_ROOM_KEY, "");
  const ready = conn.status === "ready";

  return (
    <div>
      <div className={s.hero}>
        <h2 className={s.heroTitle}>Sinf xonasi</h2>
        <p className={s.heroLead}>
          O&apos;qituvchi xona ochadi, o&apos;quvchilar telefondan kod yoki QR orqali qo&apos;shiladi. Har bir jamoa — bitta energetika kompaniyasi:
          Dispetcher, Stansiya muhandisi, Prognoz muhandisi va Iqtisodchi birga qaror qiladi.
        </p>
      </div>
      {conn.status === "init" && <p className={s.hint}>Ulanmoqda…</p>}
      {conn.status === "nofirebase" && (
        <div className={`${s.card} ${s.cardGlow}`}>
          <h2>Sinf xonasi sozlanmagan</h2>
          <p className={s.muted} style={{ font: "600 0.9rem/1.5 var(--font)" }}>
            Sinf rejimi uchun Firebase loyihasi kerak. <code>oyinlar-src/.env.local</code> fayliga loyiha ma&apos;lumotlarini yozing
            (<code>NEXT_PUBLIC_FIREBASE_API_KEY</code>, <code>NEXT_PUBLIC_FIREBASE_PROJECT_ID</code>, <code>NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</code>, <code>NEXT_PUBLIC_FIREBASE_APP_ID</code>),
            <code> firestore.rules</code> ni joylang va Anonymous kirishni yoqing. Batafsil: <code>docs/YUKLAMA_JANGI_RULES.md</code>.
          </p>
        </div>
      )}
      {conn.status === "error" && <div className={s.hint} role="alert" style={{ borderColor: "var(--bad)" }}>Ulanib bo&apos;lmadi: {conn.error}</div>}

      <div className={s.menuGrid} style={{ alignItems: "start" }}>
        <JoinCard disabled={!ready} code={code} setCode={setCode} last={last} />
        <CreateCard conn={conn} />
      </div>
    </div>
  );
}

function JoinCard({ disabled, code, setCode, last }: { disabled: boolean; code: string; setCode: (c: string) => void; last: string }) {
  const [err, setErr] = useState<string | null>(null);
  const go = () => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(c)) { setErr("Xona kodi 5 ta harf/raqamdan iborat"); return; }
    goClass(c);
  };
  return (
    <div className={s.card}>
      <span className={s.menuTag}>o&apos;quvchi</span>
      <h2>Xonaga qo&apos;shilish</h2>
      <div className={s.field}>
        <label htmlFor="yj-code">Xona kodi</label>
        <input id="yj-code" className={s.input} value={code} maxLength={8} autoCapitalize="characters" autoComplete="off" placeholder="masalan, K7M2Q"
          onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(null); }} onKeyDown={(e) => e.key === "Enter" && go()} style={{ letterSpacing: "0.2em", fontWeight: 800, textTransform: "uppercase" }} />
      </div>
      {err && <p className={s.bad} role="alert">{err}</p>}
      <div className={s.choices}>
        <button type="button" className={`${s.tb} ${s.tbGo}`} disabled={disabled} onClick={go}>Qo&apos;shilish</button>
        {last && <button type="button" className={s.tb} disabled={disabled} onClick={() => goClass(last)}>Oxirgi xonaga qaytish ({last})</button>}
      </div>
    </div>
  );
}

function CreateCard({ conn }: { conn: Conn }) {
  const [cfg, setCfg] = useState<ClassSettings>({ ...DEFAULT_CLASS });
  const [names, setNames] = useState<string[]>(TEAM_DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof ClassSettings>(k: K, v: ClassSettings[K]) => setCfg((c) => ({ ...c, [k]: v }));
  const num = (k: "draftSec" | "planSec" | "operateSec" | "settleSec" | "turnSec", label: string, hint?: string) => (
    <div className={s.field} key={k}>
      <label htmlFor={`yj-${k}`}>{label}</label>
      <input id={`yj-${k}`} className={s.input} type="number" min={0} max={1800} step={5} value={cfg[k]} onChange={(e) => set(k, Math.max(0, Math.min(1800, Number(e.target.value) || 0)))} />
      {hint && <small className={s.muted}>{hint}</small>}
    </div>
  );
  const create = async () => {
    if (conn.status !== "ready") return;
    setBusy(true); setErr(null);
    const r = await createRoom(conn.h, conn.uid, cfg, names.map((n, i) => n.trim() || TEAM_DEFAULTS[i]).slice(0, cfg.nTeams), newSeed());
    setBusy(false);
    if ("error" in r) { setErr(r.error); return; }
    writeJSON(LAST_ROOM_KEY, r.code);
    goClass(r.code);
  };
  return (
    <div className={s.card}>
      <span className={s.menuTag}>o&apos;qituvchi</span>
      <h2>Xona ochish</h2>
      <div className={s.field}>
        <label>Jamoalar soni</label>
        <div className={s.choices}>
          {[2, 3, 4].map((x) => <button key={x} type="button" className={s.choice} aria-pressed={cfg.nTeams === x} onClick={() => set("nTeams", x)}>{x}</button>)}
        </div>
      </div>
      <div className={s.field}>
        <label>Jamoa nomlari</label>
        {Array.from({ length: cfg.nTeams }, (_, i) => (
          <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
            <span className={s.dot} style={{ background: FIRM_COLORS[i] }} />
            <input className={s.input} aria-label={`${i + 1}-jamoa nomi`} value={names[i]} maxLength={24} onChange={(e) => setNames((n) => n.map((x, j) => (j === i ? e.target.value : x)))} />
          </div>
        ))}
      </div>
      <div className={s.field}>
        <label>Raundlar</label>
        <div className={s.choices}>
          {[3, 4, 5, 6].map((x) => <button key={x} type="button" className={s.choice} aria-pressed={cfg.rounds === x} onClick={() => set("rounds", x)}>{x}</button>)}
        </div>
      </div>
      <div className={s.field}>
        <label>Rejalashtirish tartibi</label>
        <div className={s.choices}>
          <button type="button" className={s.choice} aria-pressed={cfg.planMode === "closed"} onClick={() => set("planMode", "closed")}>Yopiq (bir vaqtda)</button>
          <button type="button" className={s.choice} aria-pressed={cfg.planMode === "sequential"} onClick={() => set("planMode", "sequential")}>Ketma-ket (navbat bilan)</button>
        </div>
      </div>
      <div className={s.field}>
        <label>Jamoalarga bo&apos;lish</label>
        <div className={s.choices}>
          <button type="button" className={s.choice} aria-pressed={cfg.assign === "auto"} onClick={() => set("assign", "auto")}>Avtomatik</button>
          <button type="button" className={s.choice} aria-pressed={cfg.assign === "manual"} onClick={() => set("assign", "manual")}>O&apos;quvchi o&apos;zi tanlaydi</button>
        </div>
      </div>
      <details style={{ marginBottom: 10 }}>
        <summary className={s.muted} style={{ cursor: "pointer", font: "700 0.85rem var(--font)" }}>Faza vaqtlari (soniya, 0 — cheksiz)</summary>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8, marginTop: 8 }}>
          {num("draftSec", "Bozor")}
          {num("planSec", "Rejalashtirish")}
          {num("operateSec", "Ish (animatsiya)")}
          {num("settleSec", "Hisob-kitob")}
          {num("turnSec", "Bitta navbat", "Ketma-ket rejimda")}
        </div>
      </details>
      {err && <p className={s.bad} role="alert">{err}</p>}
      <button type="button" className={`${s.tb} ${s.tbGo}`} disabled={conn.status !== "ready" || busy} onClick={create}>{busy ? "Yaratilmoqda…" : "Xona yaratish"}</button>
    </div>
  );
}
