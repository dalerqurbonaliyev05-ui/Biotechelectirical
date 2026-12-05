# VR YADRO topilmalari — kalibrovka bosqichi uchun

> **Yangilanish:** sayt egasi «barcha xatoliklarni tuzat» deb buyurgandan keyin to‘rttala topilma ham **tuzatildi** — `uy/vendor/lab-v1/engine/`
> nusxasida (`vr.js`, `vr-geometriya.js`, `UY-PATCH` izohlari, `uy/vendor/lab-v1/nusxa.json` → `ozgartirilgan`). `laboratoriya/` ga tegilmadi.
> QA-020/021 — hisob va sinov darajasida; **qurilmada tasdiqlanmagan** (pastdagi eslatmalar haligacha amal qiladi).
>
> | ID | Qanday tuzatildi |
> |---|---|
> | QA-020 | `LINZA.sMin` 0.1 → 0.04: `Zmin ≥ 0.2 m` (vr.js poli) da 4.0–7″, IPD 58.5–70.5 — disparitet ≤ 1.5% |
> | QA-021 | `diagonalOl()`: jadval → CSS o‘lchamidan taxmin (≈155 px/dyuym) → 4.7″; 6.4″ Android 6.5″ deb olinadi |
> | QA-050 | `tugma()`: Ctrl/Cmd/Alt bosilgan bo‘lsa — e’tiborsiz (brauzer yorliqlari ishlaydi) |
> | QA-051 | `blur` va `visibilitychange` da `bosilgan.clear()`; `chiq()` da tinglovchilar olib tashlanadi |

Dastlab bu hujjat `docs/qa/uy-tuzatish-reja.md` §6 bo‘yicha yozilgan edi: **VR YADRO** fayllariga (`vr.js`, `view3d.js`, `vr-geometriya.js`) tegishli
QA topilmalari. Ular QA tuzatish bosqichida **tuzatilmadi** — kalibrovka (VR sifati/geometriya) promptining audit bosqichiga
tayyorlab qo‘yildi. Tegishli fayllar: `uy/vendor/lab-v1/engine/*` (lab-v1 nusxasi; o‘zgarsa `UY-PATCH` izohi va
`uy/vendor/lab-v1/nusxa.json` dagi yozuv kerak; `laboratoriya/` ga TEGILMAYDI).

Manba: `docs/qa/uy-audit-hisobot.md`, sinovlar — `tests/qa/` (endi o‘tadi) va `tests/uy/vr-geometriya-qa.test.mjs`.

| ID | Daraja | Nima | Qaysi funksiya / joy | Qaysi sinov | Taklif etilgan yo‘l | Hajm |
|---|---|---|---|---|---|---|
| **QA-020** | O‘RTA | Eng yaqin obyekt 0.25–0.3 m bo‘lganda disparitet byudjeti (1.5%) o‘rniga 2.0–2.4% (iPhone 7, IPD 70.5) → yaqinda ikkilanish xavfi | `sAuto` (`vr-geometriya.js:78`, `sMin = 0.1` poli); chaqiruvchi `vr.js:680` (`Zmin ≥ 0.2 m`) | `tests/qa/03-nazar-geometriya` «QA-020» (30 holat) | `sMin` ni kamaytirish yoki `Zmin` ga pol qo‘yish; **qurilmada baholash shart** | M |
| **QA-021** | O‘RTA | Noma’lum (Android) telefon diagonali 4.7″ deb olinadi: 6.4″ da fizik kenglik ~27% kam hisoblanadi → linza o‘qlari/paneller siljiydi (foydalanuvchi diagonalni qo‘lda kiritmaguncha) | diagonal jadvali `vr-geometriya.js:24–37` (faqat iPhone), qo‘llanishi `vr.js:97` | `tests/qa/03-nazar-geometriya` «QA-021» | Android o‘lchamlarini qo‘shish yoki birinchi kirishda diagonal so‘rash | M |
| **QA-050** | PAST | VR rejimida (kompyuter klaviaturasi) Ctrl/Cmd+S/D/L kabi brauzer yorliqlari `preventDefault` qilinadi | `tugma` (`vr.js:567–581`) | e2e `tests/qa/e2e/qa-brauzer.e2e.cjs` QA-050 | `ctrlKey/metaKey/altKey` bo‘lsa e’tiborsiz qoldirish | S |
| **QA-051** | PAST | Tugma bosilgan holda oyna fokusni yo‘qotsa (`keyup` kelmaydi) `bosilgan` da qoladi → harakat davom etadi, keyingi bosish yutiladi | `tugma` (`vr.js:575–580`) | e2e QA-051 | `blur` / `visibilitychange` da `bosilgan.clear()` | S |

## Eslatmalar kalibrovka auditi uchun

- QA-020 va QA-021 — hisob/gumon darajasida; **qurilmada o‘lchash** (iPhone 7 + Shinecon SC-G12, Android 6–7″) kerak: `docs/qa/uy-audit-hisobot.md`
  «qurilma tekshiruvi» ro‘yxati, 3 va 4-bandlar.
- QA-050/051 — kichik (S), xavfsiz tuzatish, lekin `vr.js` kalibrovka bilan parallel o‘zgargani uchun birga bajarilishi qulay
  (bir xil `nusxa.json` yozuvi, bitta qayta yig‘ish).
- Tuzatishdan keyin yiqiladigan testlar o‘zi yashil bo‘ladi (sinov kutilgan natijasi o‘zgartirilmaydi).
