"use client";
import { useState } from "react";
import { RULES } from "@/lib/shaxmat/rules.config";
import { RATING, TIME_CONTROLS } from "@/lib/shaxmat/online/rating";
import { totalConsumerMw } from "@/lib/shaxmat/scoring";
import { PIECE_NAME } from "@/lib/shaxmat/explain";
import Modal from "./Modal";
import PieceIcon from "./PieceIcon";
import s from "./EnergyChess.module.css";

type Tab = "intro" | "pieces" | "energy" | "glossary";

const TABS: { id: Tab; label: string }[] = [
  { id: "intro", label: "Qisqacha" },
  { id: "pieces", label: "Figuralar" },
  { id: "energy", label: "Energiya qoidalari" },
  { id: "glossary", label: "Energetika lug'ati" },
];

const PIECES: { kind: number; chess: string; move: string; power: string }[] = [
  { kind: 6, chess: "Shoh", move: "Bir katak istalgan tomonga. Himoya qilinishi shart, rokirovka qila oladi.", power: `iste'mol ${RULES.consumption.K} MVt` },
  { kind: 5, chess: "Farzin", move: "Istalgan masofaga to'g'ri va diagonal.", power: `GENERATOR +${RULES.production.Q} MVt` },
  { kind: 4, chess: "Rux", move: "To'g'ri chiziq bo'ylab. Bo'sh chiziqda uzoq ulanish hosil qiladi.", power: `iste'mol ${RULES.consumption.R} MVt` },
  { kind: 3, chess: "Fil", move: "Diagonal bo'ylab.", power: `GENERATOR +${RULES.production.B} MVt` },
  { kind: 2, chess: "Ot", move: "\"G\" harfi shaklida sakraydi. Ulanishni 3 katakkacha uzaytiradi.", power: `iste'mol ${RULES.consumption.N} MVt` },
  { kind: 1, chess: "Piyoda", move: "Oldinga bir katak (boshida ikki), diagonal bo'yicha oladi. Oxirgi qatorga yetsa Muhandisga ko'tariladi.", power: `iste'mol ${RULES.consumption.P} MVt` },
  { kind: 7, chess: "Rele (kengaytirilgan)", move: "Bir katak istalgan tomonga. Yonidagi do'st figurani tutib olishdan himoya qiladi.", power: `iste'mol ${RULES.consumption.L} MVt` },
  { kind: 8, chess: "Akkumulyator (kengaytirilgan)", move: `Bir katak istalgan tomonga. Generatordan uzilsa ham ${RULES.bessBuffer} yurish davomida komponentni quvvatli ushlaydi.`, power: `iste'mol ${RULES.consumption.A} MVt` },
];

const GLOSSARY: [string, string][] = [
  ["Generator", "Elektr energiyasini ishlab chiqaradigan qurilma. O'yinda IES/AES (Farzin) va Quyosh/Shamol stansiyasi (Fil)."],
  ["IES / AES", "Issiqlik yoki atom elektr stansiyasi — eng quvvatli generator."],
  ["LEP", "Elektr uzatish liniyasi. Magistral LEP (Rux) uzoq masofaga energiya uzatadi."],
  ["Transformator", "Kuchlanishni oshiradi yoki pasaytiradi (masalan, 110 kV dan 10 kV ga)."],
  ["Podstansiya / Dispetcher markazi", "Tarmoqni boshqaradi. U o'chib qolsa — butun tarmoq boshqaruvsiz qoladi (Blackout)."],
  ["Blackout", "Tarmoqning keng ko'lamli to'liq o'chishi. O'yinda — yutqazish sharti."],
  ["MVt (megavatt)", "Quvvat o'lchovi: 1 MVt = 1 000 000 Vt."],
  ["Ishlab chiqarish va iste'mol", "Bir vaqtda generatorlar bergan va iste'molchilar olayotgan quvvat. Iste'mol oshib ketsa — tarmoq ortiqcha yuklanadi."],
  ["Ortiqcha yuklanish", "Iste'mol ishlab chiqarishdan ko'p. Real tarmoqda chastota tushadi va avtomatik himoya ishlaydi; o'yinda figuralar sekinlashadi."],
  ["Rele himoyasi", "Avariyada shikastlangan qismni tarmoqdan ajratadigan avtomatik qurilma."],
  ["Akkumulyator (BESS)", "Energiyani saqlaydigan qurilma: generator uzilganda qisqa vaqt tarmoqni ushlab turadi."],
  ["Quyosh / shamol stansiyasi", "Qayta tiklanadigan energiya manbai: quyosh nuri yoki shamoldan elektr oladi."],
  ["Orol rejimi", "Tarmoqning bir qismi umumiy tizimdan uzilib, alohida ishlashi yoki umuman quvvatsiz qolishi."],
  ["N-1 zaxirasi", "Bitta element (liniya, transformator) uzilsa ham tarmoq ishlashda qolishi uchun zaxira."],
];

export default function RulesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("intro");
  return (
    <Modal open={open} onClose={onClose} title="Qoidalar va lug'at" wide>
      <div className={s.tabs} role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={s.tb}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "intro" && (
        <div className={s.prose}>
          <p>
            Bu <b>klassik shaxmat</b>, lekin figuralar energetika tarmog&apos;idagi rollarni bajaradi. Ikki tomon: <b>Janub tarmog&apos;i</b>{" "}
            (to&apos;q sariq, pastda, birinchi yuradi) va <b>Shimol tarmog&apos;i</b> (ko&apos;k). Shaxmatning barcha qoidalari amalda:
            rokirovka, en passant, piyodaning ko&apos;tarilishi, takrorlanish va pat.
          </p>
          <h3>Asosiy g&apos;oya — ulanish zanjiri</h3>
          <p>
            Figura <b>faqat generatorga ulangan bo&apos;lsagina</b> yuradi va hujum qiladi. Ulanishi uzilgan figura kulrang bo&apos;lib,{" "}
            «yo&apos;q» belgisi chiqadi — u yura olmaydi va hujum qila olmaydi. Ulanishlarni <b>⚡ Tarmoq ko&apos;rinishi</b> tugmasi bilan ko&apos;ring.
          </p>
          <h3>Qanday yutiladi?</h3>
          <ul>
            <li>
              <b>Blackout:</b> raqib Dispetcherini mat qiling yoki uni generatordan uzing — raqib {RULES.blackoutMoves} yurish ichida
              qayta ulay olmasa, yutqazadi.
            </li>
            <li>
              <b>{RULES.moveLimit} yurishdan keyin:</b> kim ko&apos;proq iste&apos;molchini ta&apos;minlagan bo&apos;lsa (Shahar va Zavod kataklari) — shu yutadi.
            </li>
          </ul>
          <h3>Yurish usuli</h3>
          <p>Figurani bosing — yurishlar yoritiladi, so&apos;ng manzil katakni bosing. Yoki figurani sudrab olib boring. Har yurishdan keyin «Nima bo&apos;ldi?» oynasida energetik izoh chiqadi.</p>
        </div>
      )}

      {tab === "pieces" && (
        <table className={s.table}>
          <thead>
            <tr>
              <th />
              <th>Figura</th>
              <th>Qanday yuradi</th>
              <th>Quvvat</th>
            </tr>
          </thead>
          <tbody>
            {PIECES.map((p) => (
              <tr key={p.kind}>
                <td>
                  <PieceIcon kind={p.kind} color="w" className={s.tIcon} />
                </td>
                <td>
                  <b>{PIECE_NAME[p.kind]}</b>
                  <br />
                  <small style={{ color: "var(--muted)" }}>{p.chess}</small>
                </td>
                <td>{p.move}</td>
                <td>{p.power}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === "energy" && (
        <div className={s.prose}>
          <h3>1. Ulanish zanjiri</h3>
          <p>Ikki do&apos;st figura ulangan, agar:</p>
          <ul>
            <li>ular orasidagi masofa {RULES.connection.maxDistance} katakdan oshmasa; yoki</li>
            <li>ulardan biri LEP (Rux) bo&apos;lib, ular orasida to&apos;siqsiz bitta chiziqda tursa; yoki</li>
            <li>ulardan biri Transformator (Ot) bo&apos;lib, masofa {RULES.connection.knightDistance} katakkacha bo&apos;lsa.</li>
          </ul>
          <p>
            IES/AES va Quyosh/Shamol stansiyasi o&apos;zi quvvatli. Boshqa figura — faqat shunday stansiyaga zanjir orqali ulangan bo&apos;lsa.
            Zanjirni uzish uchun raqibning LEP chizig&apos;ini to&apos;sing yoki bog&apos;lovchi figurani oling.
          </p>
          <h3>2. Blackout</h3>
          <p>
            Dispetcher quvvatsiz qolsa, egasining {RULES.blackoutMoves} ta yurishi bor: shu vaqtda uni qayta ulasa — taymer to&apos;xtaydi,
            bo&apos;lmasa u yutqazadi. Tomonda generator butunlay qolmasa — darhol Blackout.
          </p>
          <h3>3. Quvvat balansi</h3>
          <p>
            Ishlab chiqarish: IES/AES +{RULES.production.Q} MVt, Quyosh/Shamol +{RULES.production.B} MVt. Iste&apos;mol: LEP {RULES.consumption.R}, Transformator{" "}
            {RULES.consumption.N}, Montyor {RULES.consumption.P}, Dispetcher {RULES.consumption.K} MVt. Iste&apos;mol ishlab chiqarishdan oshsa tomon{" "}
            <b>ortiqcha yuklanadi</b>: Farzin, Rux va Fil ko&apos;pi bilan {RULES.overload.maxSteps} katak yuradi, montyor ikki katak sakramaydi.
          </p>
          <h3>4. Iste&apos;molchi kataklar</h3>
          <p>
            d4, e4, d5, e5 — <b>Shahar</b> ({RULES.consumers.city.mw} MVt); c4, f4, c5, f5 — <b>Zavod</b> ({RULES.consumers.factory.mw} MVt). Jami{" "}
            {totalConsumerMw()} MVt. Katakni siz ta&apos;minlaysiz, agar uni quvvatli figurangiz egallagan bo&apos;lsa, yoki u bo&apos;sh bo&apos;lib faqat sizning
            quvvatli figuralaringiz unga hujum qilsa.
          </p>
          <h3>5. {RULES.moveLimit} yurish</h3>
          <p>Ko&apos;proq ta&apos;minlangan MVt yutadi; teng bo&apos;lsa — ko&apos;proq ishlab chiqarish; yana teng bo&apos;lsa — durang.</p>
          <h3>6. Kengaytirilgan rejim</h3>
          <p>
            <b>Rele himoyasi</b> o&apos;zi quvvatli bo&apos;lsa, yonidagi figurani (Dispetcherdan boshqa) tutib olib bo&apos;lmaydi.{" "}
            <b>Akkumulyator</b> generator uzilgandan keyin ham {RULES.bessBuffer} yurish davomida o&apos;z komponentini quvvatli saqlaydi.
          </p>
          <h3>7. Onlayn: soat va reyting</h3>
          <p>
            Soat — {TIME_CONTROLS.join(", ")} daqiqa (har o&apos;yinchiga); vaqti tugagan yutqazadi. Reyting {RATING.start} dan boshlanadi
            ({RATING.min}–{RATING.max}): g&apos;alaba +{RATING.win.low}, mag&apos;lubiyat −{RATING.loss.low}; {RATING.highFrom} va undan yuqori
            — +{RATING.win.high} / −{RATING.loss.high}. Durang taklif qilgan (taklifi qabul qilingan) −{RATING.drawOfferPenalty}. O&apos;yindan
            chiqib ketib vaqti tugagan — mag&apos;lubiyat va yana −{RATING.leftPenalty}. {RATING.minPlies} yurishdan oldin tugagan o&apos;yin va
            bir juftlikning 24 soatdagi {RATING.pairDailyLimit} tadan ortiq o&apos;yini reytingga ta&apos;sir qilmaydi.
          </p>
        </div>
      )}

      {tab === "glossary" && (
        <dl className={s.gloss}>
          {GLOSSARY.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      )}
    </Modal>
  );
}
