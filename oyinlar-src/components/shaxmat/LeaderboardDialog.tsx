"use client";
import { useEffect, useState } from "react";
import type { LeaderboardReply } from "@/lib/shaxmat/online/api";
import { errorText } from "@/lib/shaxmat/online/api";
import { RATING } from "@/lib/shaxmat/online/rating";
import Modal from "./Modal";
import s from "./EnergyChess.module.css";

type Data = Extract<LeaderboardReply, { ok: true }>;

function Table({ load }: { load: () => Promise<LeaderboardReply> }) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void load().then((r) => {
      if (!alive) return;
      if (r.ok) setData(r);
      else setErr(errorText(r.error));
    });
    return () => {
      alive = false;
    };
  }, [load]);

  if (err) return <p className={s.hint}>{err}</p>;
  if (!data) return <p className={s.hint}>Yuklanmoqda…</p>;
  const meId = data.me?.id;
  return (
    <>
      <p className={s.hint} style={{ marginBottom: 10 }}>
        {data.me && data.me.games > 0 ? (
          <>
            Sizning reytingingiz: <b>{data.me.rating}</b>
            {data.rank ? <> · {data.rank}-o&apos;rin</> : null} · {data.me.wins} g&apos;alaba, {data.me.losses} mag&apos;lubiyat,{" "}
            {data.me.draws} durang
          </>
        ) : (
          <>Sizning reytingingiz: {RATING.start}. Birinchi onlayn o&apos;yindan keyin jadvalga chiqasiz.</>
        )}
      </p>
      {data.top.length === 0 ? (
        <p className={s.hint}>Hali reytingli o&apos;yinlar yo&apos;q.</p>
      ) : (
        <div className={s.boardScroll}>
          <table className={s.board50}>
            <thead>
              <tr>
                <th>#</th>
                <th>O&apos;yinchi</th>
                <th>O&apos;yin</th>
                <th>Reyting</th>
              </tr>
            </thead>
            <tbody>
              {data.top.map((p, i) => (
                <tr key={p.id} className={p.id === meId ? s.meRow : undefined}>
                  <td>{i + 1}</td>
                  <td>{p.name}</td>
                  <td>{p.games}</td>
                  <td>{p.rating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={s.hint} style={{ marginTop: 10 }}>
        G&apos;alaba +{RATING.win.low}, mag&apos;lubiyat −{RATING.loss.low}; {RATING.highFrom} va undan yuqori: +{RATING.win.high} / −
        {RATING.loss.high}. Durang taklif qilgan −{RATING.drawOfferPenalty}. O&apos;yindan chiqib ketib vaqti tugagan — mag&apos;lubiyat va
        yana −{RATING.leftPenalty}. {RATING.minPlies} yurishdan oldin tugagan va bir juftlikning 24 soatdagi {RATING.pairDailyLimit} tadan
        ortiq o&apos;yinlari reytingga ta&apos;sir qilmaydi.
      </p>
    </>
  );
}

export default function LeaderboardDialog({
  open,
  onClose,
  load,
}: {
  open: boolean;
  onClose: () => void;
  load: () => Promise<LeaderboardReply>;
}) {
  return (
    <Modal open={open} onClose={onClose} title="🏆 Reyting jadvali">
      {open && <Table load={load} />}
    </Modal>
  );
}
