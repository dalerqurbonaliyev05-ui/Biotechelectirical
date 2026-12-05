# /uy QA audit — HISOBOT

**Sana:** 2026-12-05 · **Tarmoq:** `claude/epic-planck-uhyy79` (so‘ralgan `qa/uy-audit` o‘rniga; asos `main` 315e170 bilan bir xil commit) · **Merge qilinmadi.**
**Bosqich:** faqat topish. **Ishlab chiqarish kodi o‘zgartirilmadi** — faqat `tests/qa/` va `docs/qa/` qo‘shildi.
**lab-v1 muzlatish:** `node scripts/check-lab-frozen.mjs` → **OK — 18 yo‘l 1133134 bilan bir xil** (boshida, oxirida ham).

Belgilar: **TAKRORLANDI** — sinov bilan qayta hosil qilindi · **KOD** — kodni o‘qib asoslandi (ishga tushirilmadi) · **GUMON** — taxmin.
Qurilmaga bog‘liq narsalar (telefon, VR ko‘zoynak, haqiqiy gyro/FPS, iOS Safari) pastdagi «QURILMADA TEKSHIRILADI» ro‘yxatida.
Linza qiymatlari (f=45, R=20, k1=0.34) taxminiy — xato deb yozilmadi. **WebKit/Safari: mavjud emas, tekshirilmadi** (faqat Chromium + SwiftShader).

## 1. Qisqacha xulosa

- Topilgan nosozliklar: **21 ta** (BLOKER **0**, YUQORI **1**, O‘RTA **8**, PAST **12**). Yana 3 ta ma’lumot (INFO) qatori.
- **Yaxshi ishlayotgan joylar** (sinab ko‘rildi, nosozlik topilmadi): xona almashganda xotira **o‘smaydi** (12 o‘tishda geometriya 23→23, tekstura 10→10, tween 0), draw call barcha 21 xonada ≤ 107/ko‘z (chegara 300), zal 22/ko‘z, 6 ta viewportda gorizontal skroll yo‘q va chizish davom etadi, konsolda xato yo‘q, o‘tishlarda sahifa **bitta** (navigatsiya 0), GSAP faqat alohida chunkda, tashqi CDN yo‘q, SW faqat `/uy/` ni ushlaydi, `?xona=` bilan yopiq xonaga kirish kodda to‘silgan (`main.js:477–479`, KOD — brauzerda sinalmadi), `Esc` bilan chiqishda seans to‘g‘ri tugaydi.
- Mavjud sinovlar: `uy/tools npm test` **227/227 o‘tdi**; mavjud brauzer sinovlari (`markaz-v3`, `uy-oqim`, `uy-xonalar` 21/21, `uy-sayqal`, `uy-ikki-koz`) **hammasi o‘tdi**.
- Yangi QA sinovlari: `cd tests/qa && npm run qa` → **81 ta, 65 o‘tadi, 16 ta ataylab yiqiladi** (topilgan nosozliklar; CI ga ulanmagan). Brauzer: `tests/qa/e2e/qa-brauzer.e2e.cjs` → 28 tekshiruv: 7 BUG, 1 PAST (QA-030), 16 OK, 4 INFO.

### Jiddiylik bo‘yicha taqsimot

| BLOKER | YUQORI | O‘RTA | PAST |
|---|---|---|---|
| 0 | 1 | 8 | 12 |

### Top-5 (nimadan boshlash kerak)

1. **QA-001** — ikki tab progressni jim yo‘qotadi (har 5 s butun holat qayta yoziladi).
2. **QA-003** — brauzerda `localStorage` ga kirish taqiqlangan bo‘lsa /uy «Yuklanmoqda…» da qotib qoladi, xabarsiz.
3. **QA-053** — imtihon taymeri sessiya pauzasida ham ketadi (foydalanuvchi aybisiz «vaqt tugadi»).
4. **QA-031** — WebGL konteksti tiklangandan keyin ham sahifa «grafik xotira yetmadi» holatida qoladi.
5. **QA-004 + QA-002** — noma’lum versiya/buzuq progress zaxirasiz o‘chiriladi; saqlash muvaffaqiyatsiz bo‘lsa foydalanuvchiga aytilmaydi.

## 2. Nosozliklar jadvali

Hajm: **S** (≤ 1 soat) · **M** (yarim kun) · **L** (kun+). Sinov nomi — `tests/qa/<fayl>` dagi `test(...)` sarlavhasi boshi.

| ID | Jiddiylik | Holat | Joy | Foydalanuvchiga ta’siri | Qayta hosil qilish | Tuzatish ishorasi | Hajm |
|---|---|---|---|---|---|---|---|
| **QA-001** | YUQORI | TAKRORLANDI | `progress.js:70` (butun holatni yozadi), `main.js:496` (har 5 s `faoliyatQosh`) | Ikki tab (yoki PWA + brauzer) ochiq bo‘lsa, eski nusxali tab 5 s ichida ikkinchi tabda tugatilgan xonalarni **jim o‘chiradi** | `02-progress` «QA-001», «QA-001b»; e2e `QA-001 brauzer` (B tab 5 s dan keyin `lab-1` yo‘q) | Yozishdan oldin xotiradan qayta o‘qib birlashtirish (max ball, OR tugadi) yoki `storage` hodisasini tinglash | M |
| **QA-002** | O‘RTA | KOD | `progress.js:52,70` — `yoz()` `false` qaytaradi, `set()` e’tiborsiz | Xotira to‘la / yopiq bo‘lsa progress saqlanmaydi, foydalanuvchi bilmaydi, sahifa yangilansa hammasi yo‘q | `02-progress` «to‘lgan xotira» (yiqilmaydi — o‘tadi; xabar yo‘qligi kod bilan asoslangan) | `yoz()` natijasini `toast`/banner ga chiqarish | S |
| **QA-003** | O‘RTA | TAKRORLANDI (simulyatsiya) | `progress.js:50`, `sozlamalar.js:37` (`typeof localStorage` tryga o‘ralmagan) | `localStorage` nomiga murojaat `SecurityError` bersa (cookie to‘liq bloklangan Chrome, sandbox iframe) sahifa **«Yuklanmoqda…»** da qoladi, hech qanday xabar yo‘q | `02-progress` «QA-003»; e2e `QA-003 brauzer` | `try { return localStorage } catch { return null }` yordamchisi; `boshla()` ni `.catch` bilan o‘rash | S |
| **QA-004** | O‘RTA | TAKRORLANDI | `progress.js:19–21,62` | `v:2` (deploy qaytarilganda) yoki buzuq yozuv konstruktorda **darhol** bo‘sh holat bilan ustiga yoziladi; qo‘lda tiklab bo‘lmaydi | `02-progress` «QA-004», «QA-004b» | Eski matnni `uy:progress:v1:zaxira` ga ko‘chirib, keyin tiklash | S |
| **QA-005** | PAST | TAKRORLANDI (birlik); haqiqiy ehtimol past | `progress.js:119–129` `idKochir` | `sessiya.xona` eski id (`yoritish-01`) bo‘lib qolsa «Davom ettirish» mavjud bo‘lmagan xonaga olib boradi. V2 da id almashgan, `sessiya` esa V3 da kirgani uchun amalda kam uchraydi | `02-progress` «QA-005» | `idKochir` da `sessiya.xona` ni ham almashtirish | S |
| **QA-010** | PAST | TAKRORLANDI | `uy-reja.js:56` (`!LAYOUTLAR[r.layout]`) | `layout: "__proto__"` (yoki `constructor`) tekshiruvdan o‘tadi, keyin chalg‘ituvchi xato beradi (faqat house.json muallifiga) | `01-house` «QA-010» | `Object.hasOwn(LAYOUTLAR, …)` | S |
| **QA-011** | PAST | TAKRORLANDI | `uy-reja.js:103` (`for … of doors` massiv deb hisoblaydi); `main.js:505` yalang‘och `boshla()` | `doors` massiv bo‘lmasa validator **istisno** tashlaydi → sahifa «Yuklanmoqda…» da qotadi, xato matni yo‘q (house.json ni faqat muallif tahrirlaydi) | `01-house` «QA-011»; e2e `QA-011 brauzer` | `Array.isArray` tekshiruvi; `boshla().catch(...)` | S |
| **QA-012** | PAST | TAKRORLANDI | `rooms/layout.js` `layoutXatolari` (`stansiyalar` tur tekshiruvi yo‘q) | `layout.stansiyalar = 5` / `[null]` — validator istisno | `01-house` «QA-012», «QA-011/012 fuzz» | Tur tekshiruvlari | S |
| **QA-013** | PAST | TAKRORLANDI | `progress.js:81–100` (`faoliyat[kun].n++` har tugatishda) | Bitta xona 3 marta tugatilsa «bugun tugatilgan» soni 3 ko‘rinadi | `02-progress` «QA-013» | `n` ni faqat xona **birinchi** tugaganda oshirish | S |
| **QA-014** | PAST | TAKRORLANDI | `progress.js:81` (`ball` NaN → `null`, lekin `tugadi: true`) | Ball aniqlanmagan holda xona «tugadi» bo‘ladi (keyingisi ochiladi, natijada «—») | `02-progress` «QA-014» | `ball` majburiy son yoki 0 | S |
| **QA-020** | O‘RTA | TAKRORLANDI (hisob) · **QURILMADA TEKSHIRILADI** | `vr-geometriya.js:78` `sAuto` (`sMin = 0.1` polli); `vr.js:680` `Zmin ≥ 0.2 m` | Eng yaqin obyekt 0.25–0.3 m bo‘lganda disparitet byudjeti (1.5%) o‘rniga **2.0–2.4%** (iPhone 7, IPD 70.5) → ikkilanish xavfi | `03-nazar-geometriya` «QA-020» (30 holat) | `sMin` ni kamaytirish yoki `Zmin` ga pol qo‘yish; qurilmada baholash | M |
| **QA-021** | O‘RTA | GUMON · **QURILMADA TEKSHIRILADI** | `vr.js:97`, `vr-geometriya.js:24–37` (jadvalda faqat iPhone) | Noma’lum (Android) telefon uchun diagonal 4.7″ deb olinadi: 6.4″ da fizik kenglik ~27% kam hisoblanadi → linza o‘qlari/paneller siljiydi (foydalanuvchi diagonalni qo‘lda kiritmaguncha) | `03-nazar-geometriya` «QA-021» | Android o‘lchamlarini qo‘shish yoki birinchi kirishda diagonal so‘rash | M |
| **QA-030** | PAST | TAKRORLANDI | `xona-yuklash.js:28–33`, `main.js:154` | Xona yuklanmasa (sxema 404) **eski xona oldin yo‘qotiladi**, foydalanuvchi «Zal» ni bosguncha bo‘sh ekranda qoladi (toast bor; «Zal» ishlaydi — o‘lik holat emas) | e2e `QA-030` (+ `natija/qa-030-yuklash-xatosi.png`) | Yangisi tayyor bo‘lgach eskisini yoqotish yoki xatoda zalga qaytish | M |
| **QA-031** | O‘RTA | TAKRORLANDI (simulyatsiya) · **QURILMADA TEKSHIRILADI** | `view3d.js:107–118` (`webglcontextlost` bor, `webglcontextrestored` **yo‘q**) | Brauzer kontekstni qaytarsa ham «grafik xotira yetmadi» xabari qoladi, chizish to‘xtaydi; sahifani yangilash VR sessiyani yo‘qotadi (telefonda ilovalar almashganda uchraydi) | e2e `QA-031` | `webglcontextrestored` da qayta tiklash yoki faqat haqiqiy xotira yetishmovchiligida xabar | M |
| **QA-040** | PAST | TAKRORLANDI | `vr.js:110` (`console.warn`), `vr-konfig.js:92` (`vr.nomlar` tekshiruvi) — zal konfigi | Zal ochilganda konsolda ogohlantirish: «noma’lum stansiya «eshik:lab-1»…lab-21» (21 ta) | e2e `E1 /uy/` (ogohlantirish matni `brauzer.json` da) | Zal konfigidan nomlarni olib tashlash yoki stansiya ro‘yxatiga qo‘shish | S |
| **QA-050** | PAST | TAKRORLANDI | `vr.js:567–581` (`tugma`) | VR rejimida (kompyuter klaviaturasi) Ctrl/Cmd+S/D/L kabi brauzer yorliqlari `preventDefault` qilinadi | e2e `QA-050` | `ctrlKey/metaKey/altKey` bo‘lsa e’tiborsiz | S |
| **QA-051** | PAST | TAKRORLANDI | `vr.js:575–580` | Tugma bosilgan holda oyna fokusni yo‘qotsa (`keyup` kelmaydi) `bosilgan` da qoladi → harakat davom etadi, keyingi bosish yutiladi | e2e `QA-051` | `blur`/`visibilitychange` da `bosilgan.clear()` | S |
| **QA-053** | O‘RTA | TAKRORLANDI | `rooms/topshiriq.js:26,49` (`performance.now()`), `SessionManager.js` `visibility()` | Imtihon rejimida sessiya pauzada (ilova yopilgan/fon) ham taymer ketadi → «vaqt tugadi» | e2e `QA-053` (3 s pauza → 3.0 s kamaydi) | Taymerni sessiya `pauzada` bilan bog‘lash | M |
| **QA-061** | PAST | TAKRORLANDI (birlik) | `SessionManager.js` `davomMumkin()` | «Davom ettirish» house.json da yo‘q xona id sini taklif qilishi mumkin (QA-005 ning umumiy ko‘rinishi) | `04-sessiya` «QA-061» | `xonaOl(uy, s.xona)` bilan tekshirish | S |
| **QA-062** | O‘RTA | KOD · **QURILMADA TEKSHIRILADI** | `SessionManager.js:11–36` (ikkinchi `requestPermission` birinchisini kutgandan keyin) | iOS da DeviceMotion ruxsati bosish (user gesture) oynasidan tashqarida so‘ralsa rad bo‘lishi mumkin → gyro yo‘q | `04-sessiya` «QA-062» | Ikkala so‘rovni bir vaqtda (`Promise.all`) boshlash | S |
| **QA-063** | PAST | KOD | `main.js:377` (`loader.yukla(uy.start…)` `.catch`siz), `main.js:505` (`boshla();`) | Yuklash xatosida ushlanmagan promise rad etilishi (toast yo‘q, konsol xatosi) | statik (`docs/qa/uy-audit-static.md` 8–11) | `.catch` qo‘shish | S |

> `QA-0xx` raqamlari sinovlar nomlarida ishlatiladi; jadvaldagi **21** qatordan 13 tasi `npm run qa` da (16 ta yiqiluvchi sinov), 7 tasi brauzer e2e da (QA-001/003/011 ikkala joyda) ataylab yiqiladi; QA-002, QA-040, QA-063 — kod/ogohlantirish asosida (alohida yiqiluvchi sinovsiz).

### INFO (xato emas, ma’lumot)

| ID | Kuzatuv |
|---|---|
| E9 | Eshiklar tez bosilsa (`band`) 2–3-bosishlar **jim tashlanadi** (`xona-yuklash.js:23`); dizayn bo‘yicha, lekin foydalanuvchi qaysi eshikni bosganini hech narsa eslamaydi. |
| QA-052 | `Esc` VR dan tasdiqsiz chiqaradi (Android «orqaga» tasdiq so‘raydi). Seans to‘g‘ri tugaydi (e2e `QA-054` — OK). |
| QA-064 | `window.__uy`, `__v3d`, `__vr`, `__lab` global ob’yektlar production da ham ochiq (`main.js:270,462`) — debug uchun; xavf past. |

## 3. Baseline (o‘zgarishsiz kod)

| Tekshiruv | Natija |
|---|---|
| `npm ci` + `npm test` (uy/tools) | 227/227 ✔ |
| `check-lab-frozen` | OK (18 yo‘l = 1133134) |
| Mavjud e2e | `markaz-v3` ✔ (153 s), `uy-oqim` ✔ (36 s), `uy-xonalar` ✔ 21/21 (745 s), `uy-sayqal` ✔ (39 s), `uy-ikki-koz` ✔ (36 s) |
| ESLint / tsc | 1 xato + 2 ogohlantirish (zararsiz / muzlatilgan nusxada); tsc — faqat shovqin |
| Konsol (`/uy/`, `/uy/yurish-testi/`, `/uy/markaz-testi/`, `/`) | xato 0; `/uy/` da 6 ogohlantirish (21 «noma’lum stansiya» — QA-040 — va SwiftShader «GPU stall») |

### /uy chunk hajmlari

| Fayl | Xom | gzip |
|---|---|---|
| `chunk-2L5C5RQ5.js` (three + lab-v1 + uy) | 1042.5 KB | 289 KB |
| `chunk-YMMGXG22.js` (**GSAP**, alohida) | 69.5 KB | 27 KB |
| `main.js` | 68.0 KB | 25 KB |
| `yurish-testi.js` / `chunk-PDZRZTDV.js` | 2.3 KB / 0.3 KB | 1.3 KB / 0.3 KB |

### Draw call jadvali (`uy-xonalar.e2e`, SwiftShader, `past`, jami → ko‘z boshiga)

| Xona | calls/ko‘z | Xona | calls/ko‘z | Xona | calls/ko‘z |
|---|---|---|---|---|---|
| lab-1 | 41 | lab-8 | 50 | lab-15 | 69.5 |
| lab-2 | 76 | lab-9 | 50.5 | lab-16 | 52.5 |
| lab-3 | 61.5 | lab-10 | 50.5 | lab-17 | 62 |
| lab-4 | 46.5 | lab-11 | 56.5 | lab-18 | **107** (eng ko‘p) |
| lab-5 | 46.5 | lab-12 | 29 | lab-19 | 73.5 |
| lab-6 | 37 | lab-13 | 33 | lab-20 | 62 |
| lab-7 | 68.5 | lab-14 | 46.5 | lab-21 | 66 |

Hammasi ≤ 300/ko‘z. Zal (VR, `past`): 44 jami = 22/ko‘z (mavjud `uy-oqim`, chegara ≤ 150); 1-xona 82 jami. Uchburchaklar soni xonalar bo‘yicha alohida o‘lchanmadi (mavjud sinov faqat zal va 1-xonani ko‘rsatadi).

### Xotira o‘sishi (12 o‘tish: zal ↔ lab-1/2/3, `tests/qa/e2e/natija/xotira-grafik.json`)

| № | Xona | geometriya | tekstura | dastur | tween | yaratildi/tozalandi |
|---|---|---|---|---|---|---|
| 0 | zal | 23 | 10 | 7 | 0 | 1/0 |
| 1 | lab-1 | 37 | 17 | 17 | 0 | 2/1 |
| 2 | zal | **23** | **10** | 7 | 0 | 3/2 |
| 3 | lab-2 | 56 | 29 | 20 | 0 | 4/3 |
| 4 | zal | **23** | **10** | 7 | 0 | 5/4 |
| 5 | lab-3 | 46 | 34 | 17 | 0 | 6/5 |
| … | … | … | … | … | … | … |
| 12 | zal | **23** | **10** | 7 | 0 | 13/12 |

Zalga har qaytganda raqamlar **aynan** boshlang‘ich qiymatga tushadi — oqish yo‘q. O‘tish vaqti: zal ~2.0–2.1 s, xona ~3.0–3.6 s (SwiftShader, telefon emas). JS heap Chromium da yaxlitlangan (10.0 MB) — ishonchli ko‘rsatkich emas.

## 4. Qurilma o‘lchamlari (§5)

9 sintetik qurilma (4.7–7.0″, 16:9–21:9), IPD 58.5/64.5/70.5: linza o‘qlari ekran markaziga simmetrik (±IPD/2), har biri o‘z yarmi ichida, principal point `|ndcShift| < 1`, nishon o‘z o‘qida; stereo 0% da disparitet 0; avto-stereo 0.5 m dan uzoqda byudjetga (1.5%) mos; telefon nomi bo‘yicha shoxlanish yo‘q (faqat `vr-ekran.js` da iOS aniqlash). Istisnolar — QA-020, QA-021. 6 viewport (667×375, 844×390, 926×428, 915×412, 1000×412, 1334×750): zal ochiladi, gorizontal skroll yo‘q (667×375 da 22 px **vertikal** ortiqcha — 2D sahifada normal); 6 marta ketma-ket resize/orientation dan keyin canvas o‘lchami tiklanadi va chizish davom etadi. `viewport-fit=cover` + `env(safe-area-inset-*)` mavjud (`uy/index.html:5`, `lab.css:500,509`). **Lab ↔ /uy VR nusxa:** faqat `i18n.js`, `state.js`, `view3d.js`, `vr.js` farq qiladi (hammasi `UY-PATCH` izohli).

## 5. QURILMADA TEKSHIRILADI

| № | Nima | 1–2 qadam |
|---|---|---|
| 1 | iOS gyro ruxsati (QA-062) | iPhone da `/uy/` → «VR uyga kirish» → ikkala ruxsatni ham «Ruxsat»; VR da boshni burganda ko‘rinish o‘zgarishi kerak. O‘zgarmasa — QA-062 tasdiqlanadi |
| 2 | Kontekst yo‘qolishi (QA-031) | VR sessiyada boshqa ilovaga o‘ting, 30 s dan keyin qayting: sahna qaytishi kerak, «grafik xotira yetmadi» yozuvi qolmasligi kerak |
| 3 | Yaqin masofada ikkilanish (QA-020) | Xonada eng yaqin sim/klemmaga 25–30 cm gacha yaqinlashing, IPD 70.5 da: ikkita tasvir ko‘rinmasligi kerak |
| 4 | Android standart diagonali (QA-021) | 6–7″ Android da VR ga kiring, diagonalni **tegmasdan**: panel/linza o‘qi mos tushishi kerak |
| 5 | Haqiqiy FPS/draw call (iPhone 7) | `?debug=1` bilan zal va 3 ta xona: FPS ≥ 30 (SwiftShader raqamlari qurilmanikiga teng emas) |
| 6 | Ekran uyg‘oq turishi, to‘liq ekran, burilish qulfi (iOS) | VR da 2 daqiqa tegmasdan turing: ekran o‘chmasligi kerak |
| 7 | Saqlash muddati | iOS Safari da 7+ kun kirmasdan keyin progress saqlanganmi (ITP tozalashi) |
| 8 | PWA o‘rnatish va SW yangilanishi | «Bosh ekranga qo‘shish» → oflayn ochish; yangi deploy dan keyin eski kesh qolmasligi |
| 9 | Matn o‘qilishi 2 m da, kontrast | Linza orqali modal matnlari (`o‘ g‘`) o‘qiladimi; (o‘lcham qoidalari kodda tekshirilgan: matn ≥ 0.06 m, tugma ≥ 0.18 m @2 m) |
| 10 | Girodrift va «markazlash» | 5 daqiqa VR dan keyin yo‘nalish siljishi |

## 6. Tekshirilmadi / mavjud emas

- **WebKit/Safari: mavjud emas** (faqat Chromium). iOS 15 xulqi (indexedDB/ITP, audio, `requestPermission`) tekshirilmadi.
- «Kalibrovka/fokus» alohida bo‘lim sifatida **mavjud emas** (diagonal/IPD sozlamasi VR menyusida — qurilmada tekshiriladi).
- Foydalanilmagan eksportlar: vosita yo‘qligi uchun tekshirilmadi.
- Chap/o‘ng ko‘z skrinshotlarini piksel bo‘yicha solishtirish: mavjud `uy-ikki-koz` sinovi o‘tdi; yangi solishtirish qo‘shilmadi.
- 2D «sim ulash» wiring/qisqa tutashuv/«Tok berish» xavfsizligi: mavjud `uy-xonalar` (21/21: sim ulanadi, to‘g‘ri javob) bilan qoplangan; qisqa tutashuv uchun alohida QA sinovi yozilmadi.
- Dwell/qo‘shni sakrash/qayta bosish — birlik darajasida tekshirildi (hammasi o‘tdi); haqiqiy nazar+okklyuziya (devor orqasidagi nishon) — brauzerda tekshirilmadi.
- Matn kesilishi: `qatorla()` (`PanelRenderer.js:26`) uzun matnni «…» bilan kesadi (KOD); o‘zbekcha belgilar (`‘`) matnlarda izchil, sinov brauzerida shrift almashtirish tekshirilmadi.
- `prefers-reduced-motion`: `sozlamalar.js:32,64` da bor (KOD), brauzerda emulyatsiya qilinmadi.
- Yuklash paytida eshik bosish (poyga) — `band` bayrog‘i bilan tashlanadi (E9); «yuklash paytida orqaga» (back) — tekshirilmadi.

## 7. Tuzatish tartibi (tavsiya)

| Bosqich | Nima | Bog‘liqlik | lab-v1 muzlatishga ta’siri |
|---|---|---|---|
| 1 | **QA-003** + **QA-063** (`boshla` ni o‘rash, xotira yordamchisi) | — | yo‘q (`uy/src`) |
| 2 | **QA-001**, **QA-004**, **QA-002** (progress: birlashtirish, zaxira, saqlash xabari) | 1 dan keyin (bir xil fayl) | yo‘q |
| 3 | **QA-053** (imtihon taymeri pauzasi), **QA-005/061** (sessiya id) | 2 dan keyin | yo‘q (`uy/src/rooms`, `sessiya`) |
| 4 | **QA-011/012/010** (validator mustahkamligi) | mustaqil | yo‘q (`uy/src`) |
| 5 | **QA-030**, **QA-013/014**, **QA-040** | mustaqil | yo‘q |
| 6 | **QA-031**, **QA-050/051** (VR kodi) | qurilma tekshiruvi (2-band) | **ha**: `uy/vendor/lab-v1/engine/view3d.js`, `vr.js` — `UY-PATCH` va `nusxa.json`; `laboratoriya/` ga TEGILMAYDI |
| 7 | **QA-062** | qurilma tekshiruvi (1-band) | yo‘q (`uy/src/sessiya`) |
| 8 | **QA-020/021** (geometriya) | qurilmada o‘lchash kerak | `vr-geometriya.js` lab-v1 bilan bayt-bayt bir xil — o‘zgartirilsa `nusxa.json` ga yozish yoki chaqiruvchi (`vr.js`) tomonda hal qilish |

Har bir tuzatish alohida tarmoqda, mos qizil sinov (yuqoridagi nomlar) yashilga o‘tishi bilan regressiya sinovi sifatida qoladi.

## 8. Qanday yurgiziladi

```bash
cd tests/qa && npm run qa            # birlik sinovlari (16 tasi ataylab yiqiladi)
NODE_PATH=$(npm root -g) node tests/qa/e2e/qa-brauzer.e2e.cjs      # barcha brauzer sinovlari
NODE_PATH=$(npm root -g) node tests/qa/e2e/qa-brauzer.e2e.cjs E7   # bittasi (E1…E14)
```

> Eslatma: mavjud `tests/uy/*.e2e.cjs` sinovlari `docs/screens/**` dagi kuzatiladigan PNG larni qayta yozadi — audit paytida har yurgizishdan keyin `git checkout -- docs/screens` bajarildi (commitga tushmadi).
