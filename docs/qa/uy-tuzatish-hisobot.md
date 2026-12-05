# VR UY — QA tuzatish hisoboti

Branch: `claude/epic-planck-uhyy79` (merge QILINMAGAN). `lab-v1` (`laboratoriya/`) — o‘zgarmagan: `node scripts/check-lab-frozen.mjs` har batch oldin
va keyin «OK — 18 yo‘l 1133134 bilan bir xil». Hamma «tuzatildi» degan da’vo — sinov ishga tushirilib ko‘rilgani asosida
(Playwright Chromium + SwiftShader, Node `--test`). **Qurilmada (iPhone/Android/VR ko‘zoynak) tekshirilmagan narsalar oxirida alohida ro‘yxatda.**

## 1. Natija qisqacha

| | Oldin | Keyin |
|---|---|---|
| `tests/qa` (Node, 81 ta) | 65 o‘tadi / 16 yiqiladi | **79 o‘tadi / 2 yiqiladi** (faqat §6 ga o‘tkazilgan QA-020, QA-021) |
| `tests/qa/e2e/qa-brauzer` (28 tekshiruv) | BUG 7 | **BUG 2, OK 21, INFO 4, PAST 1 (QA-030)**; BUG: (QA-050, QA-051 — §6, VR yadro) |
| `cd uy/tools && npm test` | 292 o‘tdi (boshlang‘ich) | **299 o‘tdi / 0 yiqildi** |
| Yangi sinovlar | — | **51 ta Node testi** (6 fayl) + **7 ta brauzer e2e** (pastda) |

21 topilmadan: **16 tuzatildi**, **1 «keyinga»** (QA-030), **4 tasi VR YADRO** (QA-020, 021, 050, 051 — kod o‘zgartirilmadi,
`docs/qa/uy-tuzatish-yadro-uchun.md` ga ro‘yxatlandi). Qo‘shimcha — §1.5 `unlockAll` (test rejimi).

## 2. Tuzatilgan topilmalar

Har bir tuzatish — alohida commit (o‘xshash kichiklari bitta commitda). «Oldin/keyin» — shu sinov ishga tushirilganda ko‘rilgan natija.

| ID | Nima tuzatildi | Commit | Sinov nomi | Oldin → keyin |
|---|---|---|---|---|
| QA-003 | `localStorage` murojaati o‘ralgan (`XavfsizXotira`): taqiqlangan/yopiq xotirada ham sahifa ochiladi, xotirada saqlanadi, birinchi ekranda «Diqqat: brauzer xotirasi yopiq…» ogohlantirishi | `6364b9e` | `tests/qa/02-progress`, e2e `QA-003 brauzer`, yangi `tests/uy/xotira.test.mjs` (8) | yiqilgan → o‘tdi |
| QA-001 | Ikki tab: yozishda **birlashtirish** (tugadi = YOKI, ball = max, vaqt = min, urinish = max …), `storage` hodisasi bilan yangilash, «Qaytadan boshlash» uchun reset belgisi (boshqa tab eski nusxa bilan qayta yozmaydi) | `3ea3b6b` | `tests/qa/02-progress` «QA-001/001b», e2e «QA-001 brauzer» (ikki tab), yangi `progress-tab.test.mjs` (10), `progress-tab.e2e.cjs` | BUG (lab-1 yo‘qolardi) → OK |
| QA-004 | Eski/buzuq (`v:2`, JSON xato) yozuv bo‘sh holat bilan ustiga yozilishidan **oldin** zaxira (`uy:progress:v1:bak:<vaqt>`, 3 ta) | `935b722` | `tests/qa/02-progress` «QA-004/004b», yangi `progress-zaxira.test.mjs` (9) | yiqilgan → o‘tdi |
| QA-002 | Saqlash muvaffaqiyatsiz bo‘lsa — bir martalik xabar («progress hozircha saqlanmayapti») + avtomatik qayta urinish, tiklanganda «yana saqlanmoqda» | `21f1241` | yangi `progress-saqlash.test.mjs` (5), `saqlash.e2e.cjs` | xabarsiz → xabar + qayta urinish |
| QA-053 | Imtihon taymeri `performance.now()` dan yig‘iladigan **faol vaqt** bo‘yicha: tab yashirilsa / sessiya pauzada to‘xtaydi, «Davom etish» bosilgunicha ketmaydi, tizim soati o‘zgarsa ta’sirsiz | `ce0539b` | e2e `E13 QA-053`, yangi `taymer.test.mjs` (7), `imtihon-taymer.e2e.cjs` | BUG (3 s pauzada 478.5→475.5) → OK (478.9→478.9) |
| QA-031 | `webglcontextrestored`: xabar olib tashlanadi, chizish davom etadi, statik soya qayta chiziladi; ~5 s tiklanmasa — uz/ru/en xabar + «Qayta yuklash» tugmasi. **`view3d.js` ga tegilmadi** (`main.js` da tinglovchi) | `0cd485f` | e2e `E5 QA-031`, yangi `kontekst.e2e.cjs` (lose/restore, qaytmaslik, kech qaytish) | BUG (xabar=true, chizish=false) → OK |
| QA-062 | `ruxsatlarSora()`: ikkala `requestPermission` bir vaqtda boshlanadi (bosish ichida), keyin kutiladi | `960ca4d` | `tests/qa/04-sessiya` «QA-062» | yiqilgan → o‘tdi (**iOS qurilmasida tekshirilmagan**, §5) |
| QA-010 | `layout: "__proto__"` (Object.prototype nomlari) preset emas — `Object.hasOwn` | `7c8c574` | `tests/qa/01-house` «QA-010» | yiqilgan → o‘tdi |
| QA-011 | `doors` / `unlock` massiv bo‘lmasa validator istisno tashlamaydi, xato ro‘yxatda | `7c8c574` | «QA-011», «QA-011/012 fuzz» (1500 buzish) + qo‘shimcha skaner (barcha yo‘l × 9 qiymat: istisno 0) | yiqilgan → o‘tdi |
| QA-012 | `layout.stansiyalar` / `qoshni` noto‘g‘ri tur — xato ro‘yxatga | `7c8c574` | «QA-012» | yiqilgan → o‘tdi |
| QA-005 | `idKochir` `sessiya.xona` ni ham ko‘chiradi | `3d77729` | `tests/qa/02-progress` «QA-005» | yiqilgan → o‘tdi |
| QA-013 | Takroriy tugatish `faoliyat.n` ni oshirmaydi | `3d77729` | «QA-013» | yiqilgan → o‘tdi |
| QA-014 | ball/xato aniqlanmagan (NaN/undefined) → 0 (xona tugadi, ammo natijada `null` yo‘q); yaroqsiz vaqt eng yaxshi vaqtni buzmaydi | `3d77729` | «QA-014» | yiqilgan → o‘tdi |
| QA-061 | `davomMumkin()` `house.json` da yo‘q xonani taklif qilmaydi (`main.js` `xonaBor` beradi) | `3d77729` | `tests/qa/04-sessiya` «QA-061» | yiqilgan → o‘tdi |
| QA-040 | Zalda (markaz) `vr.nomlar` ga «eshik:lab-N» yozilmaydi → konsolda 21 ta «noma’lum stansiya» ogohlantirishi yo‘q | `cffdfa7` | yangi `tests/uy/konsol-ogoh.e2e.cjs` | XATO (ogohlantirish bor) → OK (0) |
| QA-063 | `boshla()` va «Qaytadan boshlash»dagi `loader.yukla()` `.catch` bilan: ushlanmagan promise o‘rniga «Uy yuklanmadi. Sahifani yangilang.» | `cffdfa7` | yangi `tests/uy/boshla-xato.e2e.cjs` | XATO (pageerror, xabar bo‘sh) → OK |

### Sinovlarda o‘zgartirishlar (kutilgan natija o‘zgartirilmagan)

- `tests/qa/04-sessiya-ochilish.test.mjs` «QA-061»: sinov `SessionManager` ga `xonaBor` ni **inject** qiladi (`main.js` ham shuni beradi). Sabab: `SessionManager`
  `house.json` ni o‘zi bilmaydi; kutilgan natija (o‘chirilgan xonaga taklif yo‘q) o‘sha-o‘sha.
- `tests/qa/e2e/qa-brauzer.e2e.cjs` E6 (QA-003): ogohlantirish **banneri** talab qilinadi (ilgari faqat «sahifa ochildi»).
- `unlockAll` tufayli moslangan: `tests/uy/markaz.test.mjs`, `uy-reja.test.mjs`, `tests/qa/04-sessiya-ochilish.test.mjs` (kerakli joylarda), `tests/uy/uy-oqim.e2e.cjs` va
  `uy-sayqal.e2e.cjs` URL ga `&ochiq=0` qo‘shildi (ular ketma-ket qulfni tekshiradi; sabab sharhda).
- Hech bir sinov `skip`/`test.fail` ga aylantirilmagan.

## 3. §1.5 — `unlockAll` (test rejimi)

`uy/house.json` ning yuqori darajasida `"unlockAll": true` — barcha mavjud sxema xonalari ochiq (zal eshiklari, xarita, «Keyingi xona», to‘g‘ridan-to‘g‘ri URL,
kartalar; qulf belgisi yo‘q); `soon` xona hech qachon ochilmaydi; progress hisobi o‘zgarmagan; `unlock` maydonlari va sikl tekshiruvi saqlangan.
`?ochiq=0|1` vaqtinchalik qayta belgilash. 2D va VR da «Test rejimi: hamma xona ochiq» belgisi.

- O‘zgargan fayllar: `uy/house.json`, `uy/house.schema.json`, `uy/src/uy-reja.js`, `uy/src/main.js`, `uy/src/matnlar.js`, `uy/src/markaz/Markaz.js`, `uy/src/markaz/spec.js`,
  `uy/index.html`, `uy/uy.css`, `uy/build/*`. Commit `f88dd2d`.
- Sinovlar: `tests/uy/unlockall.test.mjs` (12; (a)–(e) holatlar, 21 xona parametrli), `tests/uy/unlockall.e2e.cjs`.
- **Ketma-ket rejimga qaytish**: `uy/house.json` da `"unlockAll": false` (yoki qatorni o‘chirish) → `unlockall.test.mjs` dagi «hozircha true» tekshiruvini
  (`HOUSE.unlockAll === true`) mos ravishda yangilang → `node scripts/validate-house.mjs`. Qayta yig‘ish shart emas (`house.json` ish vaqtida o‘qiladi);
  tekshirish uchun `?ochiq=0` — vaqtinchalik, URL bo‘yicha.

## 4. Tuzatilmaganlar va sabablari

| ID | Sabab |
|---|---|
| QA-030 | **Keyinga** (M, xavfli): xona yuklanmasa eski xona oldin yo‘qotiladi — `RoomLoader` tartibini o‘zgartirish kerak (yuklash → almashtirish). Hozir «Zal» tugmasi ishlaydi (o‘lik holat EMAS), toast chiqadi. Alohida, ehtiyotkor ish sifatida. |
| QA-020 | **VR YADRO** (`vr-geometriya.js` `sAuto` / `vr.js`) — §6, qurilmada o‘lchash kerak. |
| QA-021 | **VR YADRO** (diagonal jadvali) — §6, Android qurilmada o‘lchash kerak. |
| QA-050 | **VR YADRO** (`vr.js` `tugma`) — §6. |
| QA-051 | **VR YADRO** (`vr.js` `tugma`) — §6. |
| QA-052, QA-064 | Xato emas / ma’lumot (INFO): Esc — ataylab tasdiqsiz chiqish; `window.__uy…` debug handle'lari — xavf past. O‘zgartirilmadi. |

VR YADRO ro‘yxati: `docs/qa/uy-tuzatish-yadro-uchun.md` (ID, nima, qaysi funksiya, taklif etilgan yo‘l, hajm).

## 5. Hozir yiqiladigan sinovlar (faqat §6 ga o‘tkazilganlar)

- `tests/qa/03-nazar-geometriya` «QA-020», «QA-021» — Node.
- `qa-brauzer` e2e: BUG «QA-050», «QA-051».

Boshqa yiqiladigan sinov yo‘q.

## 6. Tekshirilmadi (qurilma/brauzer kerak)

| # | Nima | Qanday tekshiriladi (1–2 qadam) |
|---|---|---|
| 1 | **WebKit/Safari** (iOS 15 Safari/Chrome) — barcha tuzatishlar faqat Chromium + SwiftShader da sinalgan | iPhone da `/uy/` ni oching; zalga kiring, xona tugating, sahifani yangilang — progress saqlanishi kerak |
| 2 | **iOS gyro ruxsati (QA-062)** | iPhone da «VR uyga kirish» → ikkala ruxsatni ham «Ruxsat»; boshni burganda ko‘rinish o‘zgarishi kerak |
| 3 | **Haqiqiy kontekst yo‘qolishi (QA-031)**: sinov `WEBGL_lose_context` bilan simulyatsiya | VR sessiyada boshqa ilovaga o‘ting, 30 s dan keyin qayting: sahna qaytishi, «Qayta tiklanmadi» xabari qolmasligi kerak |
| 4 | **Haqiqiy FPS / VR ko‘zoynak (Shinecon SC-G12)** — VR yadro (QA-020/021/050/051) | iPhone 7 + ko‘zoynakda xonada eng yaqin simga 25–30 cm gacha boring (IPD 70.5): ikkilanish bo‘lmasligi kerak |
| 5 | **Ikki haqiqiy tab / PWA + brauzer (QA-001)**: sinov Playwright ikki sahifa bilan | Ikki tabda `/uy/` oching; A da xona tugating, B da 10 s kuting, B ni yangilang — xona tugagan bo‘lib qolishi kerak |
| 6 | **Haqiqiy Safari shaxsiy rejimi (QA-003)** | Safari «Private» da `/uy/` ni oching: birinchi ekranda «brauzer xotirasi yopiq» ogohlantirishi chiqishi kerak |
| 7 | **Imtihon taymeri fon rejimida (QA-053)** — haqiqiy telefon qulfi/ilova almashtirish | Imtihon rejimida xonani boshlang, telefonni 20 s qulflang, oching: «Davom etish» → vaqt 20 s kamaymagan bo‘lishi kerak |
| 8 | **Android standart diagonali (QA-021)** | 6–7″ Android da diagonalni **tegmasdan** VR ga kiring: panel/linza o‘qi mos tushishi kerak |

## 7. Yakuniy tekshiruv (oxirgi commitdan keyin)

- `cd tests/qa && npm run qa` → 81 ta: 79 o‘tdi, 2 yiqildi (QA-020, QA-021 — §6).
- `cd uy/tools && npm test` → 299 o‘tdi, 0 yiqildi (lab-frozen + house + sxemalar + house-ui + Node testlar).
- Brauzer e2e (hammasi «HAMMASI O‘TDI»): `markaz-v3`, `uy-oqim`, `uy-xonalar`, `uy-sayqal`, `uy-ikki-koz`, `unlockall`, `progress-tab`, `saqlash`,
  `imtihon-taymer`, `kontekst`, `konsol-ogoh`, `boshla-xato`. `qa-brauzer`: BUG 2 (QA-050, QA-051 — §6), OK 21, INFO 4 (QA-052 va h.k.), PAST 1 (QA-030).
- `node scripts/check-lab-frozen.mjs` → OK (18 yo‘l `1133134` bilan bir xil). e2e `docs/screens` ni qayta yozgani uchun har yurgizishdan keyin `git checkout -- docs/screens` qilindi.
- Yangi sinovlar: Node — `unlockall` 12, `xotira` 8, `progress-tab` 10, `progress-zaxira` 9, `progress-saqlash` 5, `taymer` 7 (jami 51); brauzer — `unlockall`, `progress-tab`,
  `saqlash`, `imtihon-taymer`, `kontekst`, `konsol-ogoh`, `boshla-xato` (7).
- Natija fayllari: `tests/qa/e2e/natija/brauzer.json` (oxirgi to‘liq yurgizish).
