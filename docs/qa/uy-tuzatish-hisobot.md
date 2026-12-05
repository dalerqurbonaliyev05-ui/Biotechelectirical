# VR UY — QA tuzatish hisoboti

Branch: `claude/epic-planck-uhyy79` (merge QILINMAGAN). `lab-v1` (`laboratoriya/`) — o‘zgarmagan: `node scripts/check-lab-frozen.mjs` har batch oldin
va keyin «OK — 18 yo‘l 1133134 bilan bir xil». Hamma «tuzatildi» degan da’vo — sinov ishga tushirilib ko‘rilgani asosida
(Playwright Chromium + SwiftShader, Node `--test`). **Qurilmada (iPhone/Android/VR ko‘zoynak) tekshirilmagan narsalar oxirida alohida ro‘yxatda.**

## 1. Natija qisqacha

| | Oldin | Keyin |
|---|---|---|
| `tests/qa` (Node, 81 ta) | 65 o‘tadi / 16 yiqiladi | **81 o‘tadi / 0 yiqiladi** |
| `tests/qa/e2e/qa-brauzer` (28 tekshiruv) | BUG 7, PAST 1 | **BUG 0, OK 24, INFO 4** |
| `cd uy/tools && npm test` | 292 o‘tdi (boshlang‘ich) | **307 o‘tdi / 0 yiqildi** |
| Yangi sinovlar | — | **59 ta Node testi** (8 fayl) + **7 ta brauzer e2e** (pastda) |

21 topilmadan: **21 tasi ham tuzatildi.** Birinchi bosqichda 16 tasi tuzatilgan edi; egasining «barcha xatoliklarni tuzat» buyrug‘idan
keyin qolgan 5 tasi — QA-030 (avval «keyinga») va VR YADRO dagi QA-020, 021, 050, 051 — ham tuzatildi (VR yadro: `uy/vendor/lab-v1/`
nusxasida `UY-PATCH` bilan, `nusxa.json` ga yozilgan; `laboratoriya/` ga TEGILMADI). Qo‘shimcha — §1.5 `unlockAll` (test rejimi).
VR yadro tuzatishlari (QA-020, QA-021) **qurilmada tasdiqlanmagan** — §6 ga qarang.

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
| QA-030 | Xona yuklanmasa foydalanuvchi bo‘sh ekranda qolmaydi: sxema JSON eski xona yo‘qotilishidan **oldin** yuklanadi (`RoomLoader` `tayyorla`); qurish baribir xato bersa oldingi xona qayta quriladi, xato toast bilan ko‘rsatiladi. Bir vaqtda bitta xona qoidasi saqlangan | `8918e2b` | e2e `E4 QA-030`, yangi `tests/uy/xona-yuklash-qa030.test.mjs` (4) | PAST (joriy=null) → OK (joriy=lab-1) |
| QA-050 | VR klaviatura pultida Ctrl/Cmd/Alt + tugma — brauzer yorlig‘i, `preventDefault` qilinmaydi (`vr.js` `tugma`, UY-PATCH) | `e5c9dc5` | e2e `E12 QA-050` | BUG → OK |
| QA-051 | Oyna fokusni yo‘qotsa (`blur`/`visibilitychange`) bosilgan tugmalar tozalanadi — yurish «tiqilib» qolmaydi (`vr.js`, UY-PATCH) | `e5c9dc5` | e2e `E12 QA-051` | BUG → OK |
| QA-020 | `LINZA.sMin` 0.1 → 0.04: `vr.js` dagi `Zmin ≥ 0.2 m` polida ham 4.0–7″ telefon, IPD ≤ 70.5 da disparitet ≤ 1.5% (`vr-geometriya.js`, UY-PATCH). Uzoq obyektlarda stereo kuchi o‘zgarmagan (0.5) | `e5c9dc5` | `tests/qa/03` «QA-020», yangi `tests/uy/vr-geometriya-qa.test.mjs` (z = 0.2…2 m) | yiqilgan → o‘tdi (**qurilmada tasdiqlanmagan**) |
| QA-021 | Jadvalda yo‘q telefon (Android) diagonali endi 4.7″ emas — CSS o‘lchamidan taxmin (`diagonalOl`, ≈155 px/dyuym); 6.4″ (915×412) → 6.5″ | `e5c9dc5` | `tests/qa/03` «QA-021», `vr-geometriya-qa.test.mjs` (9 telefon, ≤ 7%) | yiqilgan → o‘tdi (**qurilmada tasdiqlanmagan**) |

### Sinovlarda o‘zgartirishlar (kutilgan natija o‘zgartirilmagan)

- `tests/qa/04-sessiya-ochilish.test.mjs` «QA-061»: sinov `SessionManager` ga `xonaBor` ni **inject** qiladi (`main.js` ham shuni beradi). Sabab: `SessionManager`
  `house.json` ni o‘zi bilmaydi; kutilgan natija (o‘chirilgan xonaga taklif yo‘q) o‘sha-o‘sha.
- `tests/qa/e2e/qa-brauzer.e2e.cjs` E6 (QA-003): ogohlantirish **banneri** talab qilinadi (ilgari faqat «sahifa ochildi»).
- `unlockAll` tufayli moslangan: `tests/uy/markaz.test.mjs`, `uy-reja.test.mjs`, `tests/qa/04-sessiya-ochilish.test.mjs` (kerakli joylarda), `tests/uy/uy-oqim.e2e.cjs` va
  `uy-sayqal.e2e.cjs` URL ga `&ochiq=0` qo‘shildi (ular ketma-ket qulfni tekshiradi; sabab sharhda).
- `tests/qa/03-nazar-geometriya.test.mjs` «QA-021»: standart diagonal endi `G.diagonalOl()` dan olinadi (ilgari `G.DIAG_STANDART` doimiysi edi —
  ilova shuni ishlatardi). Sinov ilova haqiqatda ishlatadigan qiymatni tekshiradi; chegara (5%) va kutilgan natija o‘zgarmagan.
- `tests/uy/xona-yuklash.test.mjs`: soxta quruvchi takroriy qurilishga darhol javob beradi (QA-030 dan keyin xato bo‘lsa oldingi xona qayta
  quriladi; eski soxta quruvchi ikkinchi qurilishni hech qachon tugatmasdi). Mavjud tekshiruvlar o‘zgarmagan, bittasi qo‘shildi (oldingi xona tiklandi).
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

## 4. Tuzatilmaganlar

21 topilmaning hammasi tuzatildi. Faqat ikkita INFO yozuvi (topilmalar soniga kirmaydi) o‘zgartirilmadi — **xato emas**:

| ID | Sabab |
|---|---|
| QA-052 | Esc VR dan tasdiqsiz chiqaradi — kompyuterda ataylab tez chiqish; seans to‘g‘ri tugaydi (e2e QA-054 OK). |
| QA-064 | `window.__uy`, `__v3d`, `__vr`, `__lab` — sinov/debug handle'lari, ma’lumot sizmaydi; xavf past. |

`docs/qa/uy-tuzatish-yadro-uchun.md` — VR yadro topilmalarining tavsifi va endi qanday tuzatilgani.

## 5. Hozir yiqiladigan sinovlar

Yo‘q: `tests/qa` 81/81, `uy/tools npm test` hammasi o‘tadi, `qa-brauzer` da BUG yo‘q (§7).

## 6. Tekshirilmadi (qurilma/brauzer kerak)

| # | Nima | Qanday tekshiriladi (1–2 qadam) |
|---|---|---|
| 1 | **WebKit/Safari** (iOS 15 Safari/Chrome) — barcha tuzatishlar faqat Chromium + SwiftShader da sinalgan | iPhone da `/uy/` ni oching; zalga kiring, xona tugating, sahifani yangilang — progress saqlanishi kerak |
| 2 | **iOS gyro ruxsati (QA-062)** | iPhone da «VR uyga kirish» → ikkala ruxsatni ham «Ruxsat»; boshni burganda ko‘rinish o‘zgarishi kerak |
| 3 | **Haqiqiy kontekst yo‘qolishi (QA-031)**: sinov `WEBGL_lose_context` bilan simulyatsiya | VR sessiyada boshqa ilovaga o‘ting, 30 s dan keyin qayting: sahna qaytishi, «Qayta tiklanmadi» xabari qolmasligi kerak |
| 4 | **Haqiqiy FPS / VR ko‘zoynak (Shinecon SC-G12)** — VR yadro (QA-020/021/050/051) | iPhone 7 + ko‘zoynakda xonada eng yaqin simga 20–30 cm gacha boring (IPD 70.5): ikkilanish bo‘lmasligi kerak. QA-020 dan keyin juda yaqinda chuqurlik sezgisi biroz kamayadi (sMin 0.04) — bu kutilgan; yassi ko‘rinsa xabar bering |
| 5 | **Ikki haqiqiy tab / PWA + brauzer (QA-001)**: sinov Playwright ikki sahifa bilan | Ikki tabda `/uy/` oching; A da xona tugating, B da 10 s kuting, B ni yangilang — xona tugagan bo‘lib qolishi kerak |
| 6 | **Haqiqiy Safari shaxsiy rejimi (QA-003)** | Safari «Private» da `/uy/` ni oching: birinchi ekranda «brauzer xotirasi yopiq» ogohlantirishi chiqishi kerak |
| 7 | **Imtihon taymeri fon rejimida (QA-053)** — haqiqiy telefon qulfi/ilova almashtirish | Imtihon rejimida xonani boshlang, telefonni 20 s qulflang, oching: «Davom etish» → vaqt 20 s kamaymagan bo‘lishi kerak |
| 8 | **Android standart diagonali (QA-021)** | 6–7″ Android da diagonalni **tegmasdan** VR ga kiring: panel/linza o‘qi mos tushishi kerak |

## 7. Yakuniy tekshiruv (oxirgi commitdan keyin)

- `cd tests/qa && npm run qa` → **81/81 o‘tdi**.
- `cd uy/tools && npm test` → **307 o‘tdi, 0 yiqildi** (lab-frozen + house + sxemalar + house-ui + Node testlar).
- Brauzer e2e (hammasi «HAMMASI O‘TDI»): `markaz-v3`, `uy-oqim`, `uy-xonalar`, `uy-sayqal`, `uy-ikki-koz`, `unlockall`, `progress-tab`, `saqlash`,
  `imtihon-taymer`, `kontekst`, `konsol-ogoh`, `boshla-xato`. `qa-brauzer`: **28 tekshiruv — BUG 0, OK 24, INFO 4** (QA-052, E3c, E9, E12 — ma’lumot).
- e2e yakuniy `uy/build` bilan yurgizildi (commitdagi build bilan bir xil: `chunk-NBFCAMXI.js`).
- `node scripts/check-lab-frozen.mjs` → OK (18 yo‘l `1133134` bilan bir xil). e2e `docs/screens` ni qayta yozgani uchun har yurgizishdan keyin `git checkout -- docs/screens`.
- Yangi sinovlar: Node — `unlockall` 12, `xotira` 8, `progress-tab` 10, `progress-zaxira` 9, `progress-saqlash` 5, `taymer` 7, `xona-yuklash-qa030` 4,
  `vr-geometriya-qa` 4 (jami 59); brauzer — `unlockall`, `progress-tab`, `saqlash`, `imtihon-taymer`, `kontekst`, `konsol-ogoh`, `boshla-xato` (7).
- Natija fayllari: `tests/qa/e2e/natija/brauzer.json` (oxirgi to‘liq yurgizish).
