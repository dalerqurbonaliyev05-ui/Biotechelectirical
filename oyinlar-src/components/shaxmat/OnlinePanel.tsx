"use client";
import { useState } from "react";
import { BOT_USERNAME } from "@/lib/shaxmat/online/config";
import type { OnlineApi } from "./useOnlineRoom";
import { SIDE_NAME } from "@/lib/shaxmat/types";
import s from "./EnergyChess.module.css";

function inviteUrl(code: string): string {
  return `https://t.me/${BOT_USERNAME}?start=${code}`;
}
function shareUrl(code: string): string {
  const text = "Energetika shaxmatida o'ynaymizmi? ⚡";
  return `https://t.me/share/url?url=${encodeURIComponent(inviteUrl(code))}&text=${encodeURIComponent(text)}`;
}

/** Onlayn rejim holati: ulanish, raqib kutilmoqda (kod + havola), raqib ismi, xatolar. */
export default function OnlinePanel({ online, code, onNew }: { online: OnlineApi; code: string | null; onNew: () => void }) {
  const [copied, setCopied] = useState(false);
  const { room, me } = online;

  const copy = (): void => {
    if (!code) return;
    void navigator.clipboard
      ?.writeText(BOT_USERNAME ? inviteUrl(code) : code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => undefined);
  };

  let body: React.ReactNode;
  if (online.tg === "checking") {
    body = <p>Telegram tekshirilmoqda…</p>;
  } else if (online.tg === "outside") {
    body = (
      <p>
        Onlayn o&apos;yin faqat Telegram ichida ishlaydi.{" "}
        {BOT_USERNAME ? (
          <a href={`https://t.me/${BOT_USERNAME}`} target="_blank" rel="noreferrer">
            @{BOT_USERNAME} botini oching
          </a>
        ) : (
          "Telegram bot hali ulanmagan."
        )}
      </p>
    );
  } else if (!code) {
    body = <p>Onlayn xona tanlanmagan.</p>;
  } else if (!room) {
    body = online.error ? <p>{online.error}</p> : <p>Xonaga ulanmoqda…</p>;
  } else if (room.status === "waiting") {
    body = (
      <>
        <p className={s.onlineTitle}>Raqib kutilmoqda</p>
        <div className={s.roomCode} aria-label={`Xona kodi ${code}`}>
          {code}
        </div>
        <div className={s.onlineActions}>
          {BOT_USERNAME && (
            <a className={`${s.tb} ${s.tbPrimary}`} href={shareUrl(code ?? "")} target="_blank" rel="noreferrer">
              Do&apos;stga yuborish
            </a>
          )}
          <button type="button" className={s.tb} onClick={copy}>
            {copied ? "Nusxalandi ✓" : BOT_USERNAME ? "Havolani nusxalash" : "Kodni nusxalash"}
          </button>
        </div>
        <small>Do&apos;stingiz havolani Telegram&apos;da ochsa yoki kodni «Kod bilan qo&apos;shilish» ga kiritsa, o&apos;yin boshlanadi.</small>
      </>
    );
  } else {
    const opp = me === "w" ? room.black : room.white;
    body = (
      <p>
        <span className={online.connected ? s.dotOn : s.dotOff} aria-hidden="true" />{" "}
        {online.connected ? "Onlayn" : "Aloqa uzildi — qayta ulanmoqda…"} · Raqib: <b>{opp?.name ?? "—"}</b>
        {me && <> · Siz — {SIDE_NAME[me]}</>}
      </p>
    );
  }

  return (
    <div className={`${s.card} ${s.online}`}>
      <h2>Onlayn o&apos;yin</h2>
      {body}
      {online.error && room && (
        <p className={s.onlineErr} role="alert">
          {online.error}{" "}
          <button type="button" className={s.linkBtn} onClick={online.dismissError}>
            yopish
          </button>
        </p>
      )}
      {!room && code && online.tg === "inside" && online.error && (
        <button type="button" className={s.tb} onClick={onNew}>
          Yangi o&apos;yin
        </button>
      )}
    </div>
  );
}
