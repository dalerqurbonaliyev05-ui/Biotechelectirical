import { RULES, UNITS, UNIT_ORDER } from "../engine/config";
import s from "./yuklama.module.css";

export function RulesBody() {
  return (
    <div className={s.prose}>
      <p>
        <b>Yuklama Jangi</b> — 2–4 kompaniya bitta umumiy elektr bozorida raqobatlashadi. O&apos;yin {6} raunddan iborat, har raund — bitta sutka
        (24 soat): bahor, yoz, kuz, qish… Maqsad — o&apos;yin oxirida eng ko&apos;p kapital to&apos;plash, lekin tizimni qulatmasdan.
      </p>
      <h3>Raund fazalari</h3>
      <ul>
        <li><b>Bozor.</b> {RULES.offerCount(2)} ta yangi qurilma taklif qilinadi. Kapitali kam kompaniya birinchi tanlaydi: sotib oling yoki o&apos;tkazing.</li>
        <li><b>Rejalashtirish.</b> Har bir qurilma uchun «ish oynalari»ni (qaysi soatlarda ishlashi) belgilaysiz. Navbatma-navbat rejimda har navbatda bitta oyna; boy kompaniya oxirida yuradi. Yopiq rejimda hamma bir vaqtda yashirin reja tuzadi.</li>
        <li><b>Ish.</b> 0–23 soat animatsiyasi. Haqiqiy talab va quyosh/shamol prognozdan farq qiladi; issiqlik stansiyalarida tasodifiy avariya bo&apos;lishi mumkin.</li>
        <li><b>Hisob-kitob.</b> Daromad, xarajat, jarimalar, tizim ishonchliligi va tahlil: nima xato bo&apos;ldi va keyingi safar nimani o&apos;zgartirish kerak.</li>
      </ul>
      <h3>Narx qanday aniqlanadi</h3>
      <p>
        Har soatda arzon qurilmalar birinchi ishga tushadi (merit order). Narx — talabni qoplagan <b>oxirgi (eng qimmat) qurilmaning chegaraviy xarajati</b>.
        Hamma ishlab chiqaruvchilar shu narxda to&apos;lov oladi. Talab qoplanmasa narx {RULES.priceCap} PB gacha ko&apos;tariladi, yetishmagan energiya uchun
        har MVt·soatga {RULES.voll} PB jarima barcha kompaniyalar o&apos;rtasida teng bo&apos;linadi.
      </p>
      <h3>Muhim qoidalar</h3>
      <ul>
        <li>Issiqlik stansiyalari ishlaganda <b>minimal chiqish</b> beradi, <b>rampa</b> (soatiga o&apos;zgarish tezligi) cheklangan, har yoqilishda <b>ishga tushirish xarajati</b> bor.</li>
        <li>Talab minimumlardan past bo&apos;lsa — ortiqcha energiya, narx 0 va jarima ({RULES.surplusPenalty} PB/MVt·s).</li>
        <li>GES: kunlik suv zahirasi cheklangan. Akkumulyator: avval zaryad, so&apos;ng razryad, aylanma samaradorlik {Math.round(RULES.roundEff * 100)}%.</li>
        <li>Yetishmagan energiya kunlik energiyaning {Math.round(RULES.collapseShare * 100)}% idan oshsa — <b>tizim qulaydi</b>: barcha foyda yarmiga kamayadi.</li>
        <li>Oxirgi raundda <b>N-1 sinovi</b>: soat {RULES.n1Hour}:00 da eng katta ishlayotgan qurilma {RULES.n1Dur} soatga uziladi. Zaxira qoldiring!</li>
        <li>G&apos;olib — eng ko&apos;p kapital. Teng bo&apos;lsa — tizimga kamroq zarar yetkazgan (ENS aybi kam) kompaniya.</li>
      </ul>
      <h3>Qurilmalar</h3>
      <dl>
        {UNIT_ORDER.filter((k) => k !== "aes").map((k) => (
          <div key={k}>
            <dt>{UNITS[k].label} — {UNITS[k].cap} MVt</dt>
            <dd>{UNITS[k].blurb}</dd>
          </div>
        ))}
        <div>
          <dt>{UNITS.aes.label} — {UNITS.aes.cap} MVt (3-raunddan)</dt>
          <dd>{UNITS.aes.blurb}</dd>
        </div>
      </dl>
    </div>
  );
}

const TERMS: [string, string][] = [
  ["Yuklama / talab", "Iste'molchilarga bir vaqtning o'zida kerak bo'ladigan quvvat (MVt). Sutka davomida o'zgaradi: kechki «pik», tungi «vodiy»."],
  ["Yuklama grafigi", "Soatlar bo'yicha talab egri chizig'i. Bu o'yindagi asosiy taxta."],
  ["MVt va MVt·soat", "MVt — quvvat (lahzadagi), MVt·soat — energiya (quvvat × vaqt)."],
  ["Merit order", "Elektr bozorida arzon manbalar birinchi ishga tushadi, qimmatlari keyin. Narxni oxirgi kerak bo'lgan manba belgilaydi."],
  ["Chegaraviy xarajat (MC)", "Qo'shimcha 1 MVt·soat ishlab chiqarish uchun xarajat. Yoqilg'isiz stansiyalar uchun ≈ 0."],
  ["Baza, yarim-pik, pik", "Baza — sutka bo'yi ishlaydigan arzon, sekin stansiyalar; pik — faqat eng yuqori talabda ishlaydigan tez, qimmat stansiyalar."],
  ["Minimal chiqish (min. yuklama)", "Issiqlik stansiyasi yoqilgach, texnik jihatdan bundan past ishlay olmaydi."],
  ["Rampa", "Quvvatni oshirish/kamaytirish tezligi (MVt/soat). Sekin stansiya talab tez o'sganda yetib borolmaydi."],
  ["Minimal ishlash vaqti", "Yoqilgan stansiya kamida shuncha soat ishlashi kerak."],
  ["Ishga tushirish xarajati", "Har safar stansiyani yoqish uchun qo'shimcha to'lov. Ko'p qisqa oyna — qimmat."],
  ["Zaxira (rezerv)", "Ishlayotgan, lekin to'liq yuklanmagan quvvat. Avariya yoki talab oshganda yetishmovchilikni oldini oladi."],
  ["ENS (yetkazilmagan energiya)", "Talabning qoplanmagan qismi (MVt·soat). O'yinda uchun jarima bor."],
  ["VoLL", "Yetkazilmagan energiyaning iqtisodiy «narxi». O'yinda — har MVt·soat uchun jarima."],
  ["Narx chegarasi (price cap)", "Bozor narxining yuqori chegarasi; yetishmovchilik paytida narx shu qiymatga chiqadi."],
  ["Qirqish (curtailment)", "Quyosh/shamol stansiyasini ataylab o'chirish — ortiqcha energiya narxni 0 ga tushirganda foydali."],
  ["Akkumulyator (BESS)", "Arzon paytda zaryadlanib, qimmat paytda beradi. Pikni «siljitadi». Samaradorlik < 100%."],
  ["N-1", "Eng katta qurilma uzilganda ham tizim ishlashda qolishi shartini tekshirish."],
  ["Blackout / qulash", "Yetishmovchilik haddan oshganda tizim qulaydi. O'yinda — foyda yarmiga kamayadi."],
  ["Dispetcher", "Tizim rejimini boshqaradigan mutaxassis: talab va ishlab chiqarish balansini ushlab turadi."],
];

export function GlossaryBody() {
  return (
    <div className={s.prose}>
      <dl>{TERMS.map(([t, d]) => (<div key={t}><dt>{t}</dt><dd>{d}</dd></div>))}</dl>
    </div>
  );
}
