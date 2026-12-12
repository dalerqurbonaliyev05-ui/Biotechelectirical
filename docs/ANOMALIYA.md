# Hisoblagich anomaliyalari

Uy hisoblagichi o‘qishlaridan qurilmalarning odatdagi ishini o‘rganib, undan og‘ishni erta ko‘rsatadigan tizim.

> Bu tashxis emas, ehtiyot choralari uchun signal. Qurilmani malakali usta ko‘rishi kerak.

Tizim “aniq buziladi” demaydi: faqat xavf darajasi (past / o‘rtacha / yuqori) va sababini ko‘rsatadi.

## Arxitektura

```
Manba adapteri → POST /api/ingest → D1 (SQLite) → Dvigatel → Alert menejeri → Notifier (Telegram)
 simulyator                          o‘qishlar    sof JS      takror/cooldown
 CSV fayl                            sikllar
 HTTP orqali yuborish                signallar
```

| Qism | Joyi | Izoh |
|---|---|---|
| Dvigatel | `hisoblagich/engine/` | Sof funksiyalar: bazaga, tarmoqqa, brauzerga bog‘liq emas. Vaqt tashqaridan beriladi |
| Sozlamalar | `hisoblagich/engine/config.js` | Barcha chegara va og‘irliklar, `[standart]` / `[heuristic]` belgisi bilan |
| Katalog | `hisoblagich/engine/catalog.js` | Qurilmalar, faktlar, ishonchlilik va manbalar |
| Simulyator | `hisoblagich/sim/` | Takrorlanadigan (`seed`) sun’iy uy va nosozlik inyektori |
| Adapterlar | `hisoblagich/adapters/` | `csv-replay.js`, `http-push.js`, ro‘yxat va interfeys `index.js` |
| Alert menejeri | `hisoblagich/alerts/` | Qaysi signal yuborilishini hal qiladi; `Notifier` namunasi |
| Server | `hisoblagich-worker/` | Cloudflare Worker: qabul, kabinet, Telegram webhook, cron |
| Baza | `hisoblagich-worker/migrations/` | D1 (SQLite), `hm_` jadvallari |
| Rust yadro | `hisoblagich-rust/` → `hisoblagich/engine/dvigatel.wasm` | Sakrashlar, robust statistika, xavf bali; JS bilan natija bir xil |
| Qurilma | `hisoblagich-esp32/` | ESP32 + PZEM-004T (C++): o'lchash, bufer, HTTPS yuborish |
| Sahifalar | `/hisoblagich/`, `/hisoblagich/kabinet/` | Demo va real ulanish; shaxsiy kabinet |

Brauzer demosi, CSV sinovi, server va testlar **bitta dvigatelni** ishlatadi.

Serverda o‘rnatish: [hisoblagich-worker/README.md](../hisoblagich-worker/README.md). Saytdagi server manzili: `hisoblagich/sozlama.js`.

## Dvigatel qanday ishlaydi

1. **Tozalash:** takror, tartibsiz va yaroqsiz o‘qishlar; uzun uzilish ustidan taxmin qilinmaydi.
2. **Hodisalar:** quvvatdagi sakrashlar va ishga tushish cho‘qqisi.
3. **Qurilmani taxmin qilish:** yoqilish–o‘chish juftlari egasi kiritgan ro‘yxat yoki katalog bilan solishtiriladi. Aqlli rozetka (`deviceId`) bo‘lsa, bu bosqich kerak emas.
4. **O‘z me’yori:** har bir qurilma uchun median va MAD. Kamida 3 kun va 8 sikl to‘planmaguncha faqat xavfsizlik va tarmoq qoidalari ishlaydi.
5. **Anomaliya:** qoidalar (uzoq ishlash, qisqa sikl, quruq ishlash, kuchlanish) va me’yordan barqaror og‘ish.
6. **Xavf bali:** 0–39 yashil, 40–69 sariq, 70–100 qizil.
7. **Tushuntirish:** har bir signalda qaysi ko‘rsatkich, baza va hozirgi qiymat, qachondan.

## Ma’lumot formati

```json
{"ts":"2026-12-09T09:00:00Z","p_w":350,"v_v":221,"i_a":1.7,"f_hz":50.0,"deviceId":"fridge"}
```

| Maydon | Majburiy | Birlik |
|---|---|---|
| `ts` | ha | ISO 8601, vaqt zonasi bilan |
| `p_w` | ha | Vt (aktiv quvvat) |
| `v_v`, `i_a`, `f_hz` | yo‘q | V, A, Hz |
| `pf` | yo‘q | quvvat koeffitsienti 0…1 (PZEM beradi) |
| `deviceId` | yo‘q | aqlli rozetka rejimi; `L1`/`L2`/`L3` — uch fazali kirish |
| `meterId` | yo‘q | serverda API kalitdan aniqlanadi |

**CSV:** birinchi qatorda ustun nomlari (`ts` va `p_w` majburiy). Ajratuvchi vergul, nuqtali vergul yoki tab. Vaqt zonasi yozilmagan bo‘lsa, Toshkent vaqti deb olinadi (`2026-12-09 10:00:00` yoki `09.12.2026 10:00:00`).

**`POST /api/ingest`:** JSON massiv, 500 tagacha, `Authorization: Bearer <kalit>`. `(hisoblagich, vaqt, qurilma)` bo‘yicha takror qo‘shilmaydi. Javob: `{accepted, inserted, duplicates, rejected:[{index, reason}]}`.

**Uch fazali kirish.** Faqat `L1`, `L2`, `L3` (kamida ikkitasi) kelsa, rejim `three_phase`: fazalar bitta umumiy
qatorga yig‘iladi (P yig‘indi, V o‘rtacha, PF = ΣP/ΣS) va NILM shu qatorda ishlaydi. Uchala fazada bir vaqtda (±3 s),
har birida umumiyning 15–60 % i bo‘lgan sakrash — uch fazali yuk (`motor3` faqat shunday sakrashdan taniladi).
Qo‘shimcha signallar: `phase_loss` (faza javob bermaydi yoki < 100 V, qolganlari ishlayapti — doim qizil) va
`phase_imbalance` (fazalar kuchlanishi o‘rtachadan > 2 %, > 4 % — qizil). Bir fazali kuchlanish signalida faza nomi bor.

**PF.** Sakrashning o‘z PF i oldingi va keyingi barqaror holat farqidan hisoblanadi (ΔP, ΔQ; Q = P·tan(arccos PF)),
umumiy PF emas. Klassifikatsiyada: qizdirgich ≈ 1, motor ≈ 0,8, elektronika keng — bir xil quvvatdagi qizdirgich va
motorni (masalan, fen va karcher) ajratishga yordam beradi. Bir xil turdagi qizdirgichlarni PF ajratmaydi —
buning uchun qurilmani o‘rgatish (Telegram) kerak.

## Ma’lumot sifati

| O‘qish oralig‘i | Imkoniyat |
|---|---|
| ≤ 2 s | qurilmalar, sikllar, ishga tushish cho‘qqisi |
| ≤ 10 s | qurilmalar va sikllar (tavsiya etiladi) |
| ≤ 60 s | qisman: uzoq ishlash va tarmoq qoidalari |
| sekinroq | faqat sutkalik sarf profili |

## Yangi manba qo‘shish

Adapter `batches()` usulida `Reading` massivlarini beradi, `pushReadings()` ularni serverga yuboradi. Dvigatelga tegilmaydi. Namuna: `adapters/csv-replay.js`.

## Boshqa xabar kanali (SMS)

`Notifier`: `channel` nomi va `send(recipient, message)` → `{status: 'sent' | 'failed', error?}`; xato tashlamaydi. Namunalar: `hisoblagich-worker/src/hm/telegram.mjs`, `hisoblagich/alerts/mock-notifier.js`.

## Do‘kon

`/hisoblagich/dokon/` — mahsulotlar va buyurtma formasi; `/hisoblagich/dokon/admin/` — mahsulot tahriri (xususiyatlar, rasm)
va buyurtmalar. Server: `hisoblagich-worker/src/dokon.js` (`/api/dokon`), jadvallar `migrations/0002_dokon.sql`.
Buyurtma Google Sheets’ga Apps Script orqali (`hisoblagich-worker/tools/google-sheets.gs`); sozlash — Worker README.
Saytda hech qanday kalit yo‘q: Sheets manzili va siri faqat Worker’da (`wrangler secret`).

## Cheklovlar

- Natijalar faqat o‘z simulyatorimizda sinalgan, **real uyda kalibrlanmagan**.
- Umumiy hisoblagichdan qurilmani ajratish taxminiy: bir vaqtda ishlagan yuklar adashishi mumkin.
- Asta rivojlanadigan o‘zgarish (nakip, yeyilish) 1–3 kunda ko‘rinadi.
- **Bo‘sh kontakt** signali gipoteza: yuk ortganda kuchlanish pasayishidan hisoblangan qarshilikni tarmoq impedansidan to‘liq ajratib bo‘lmaydi.
- Kuchlanish me’yori GOST 32144-2013 (220 V ±10 %, 50 ± 0,5 Hz) bo‘yicha olingan; O‘zbekistonda amaldagi O‘z DSt tahriri tekshirilmagan.
- Katalogdagi manba havolalarining mazmuni birma-bir tekshirilmagan; blog va forum darajasidagilari `heuristic` deb belgilangan.
- Server tahlili jonli oqim uchun: o‘qish kelganda ishlaydi. Qurilma 13 soatdan uzoq oflayn bo‘lsa yoki eski tarix bir yo‘la yuklansa, eski qismi qurilma darajasida tahlil qilinmaydi. Ma’lumot to‘xtasa, bu haqda alohida xabar yuborilmaydi.
- Haqiqiy Cloudflare, Telegram va hisoblagich bilan hali sinalmagan.

## Keyingi qadamlar

1. **Real sinov:** bitta aqlli rozetka bilan 1–2 hafta o‘qish yig‘ib, chegaralarni kalibrlash.
2. **MQTT:** broker’ga obuna bo‘lib `pushReadings` ga uzatadigan doimiy ishlaydigan shlyuz (Vercel funksiyasi doimiy ulanishni ushlab turmaydi).
3. **DLMS/COSEM:** aqlli hisoblagichdan o‘qish; ta’minotchining ruxsati va kirish kalitlari kerak.
4. **Modbus RTU/TCP:** shchitga o‘rnatiladigan o‘lchagich va shlyuz; registrlar xaritasi modelga qarab.
5. **Bo‘sh kontaktni haqiqiy diagnostika qilish:** kuchlanish va tokni yuqori chastotada (garmonikalar, qisqa uzilishlar) o‘lchaydigan qurilma kerak; past chastotali o‘qish yetarli emas.
6. **SMS:** O‘zbekiston provayderi (Eskiz, PlayMobile va boshqalar) uchun yangi `Notifier`; shartnoma va yuboruvchi nomi kerak bo‘lishi mumkin.
7. **Ma’lumot to‘xtaganini bildirish,** kunlik xulosa xabari, parolni tiklash.

Shchit va simlar bilan bog‘liq har qanday ishni malakali elektrik bajarishi kerak.
