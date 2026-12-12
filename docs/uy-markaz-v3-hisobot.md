# Hisobot: «Uy» V2 (xonalar) + V3 (VR markaz, bitta uzluksiz sessiya)

Shox `uy/rooms-v2`, PR [#68](https://github.com/dalerqurbonaliyev05-ui/Biotechelectirical/pull/68) — **MERGE QILINMAGAN** (egasi preview'da tekshiradi).
Vercel preview (shox): https://biotechelectirical-git-uy-rooms-v2-dalerqurbonaliyev05-uis-projects.vercel.app/uy/ · oxirgi commit (READY): https://biotechelectirical-ivnz004r7-dalerqurbonaliyev05-uis-projects.vercel.app/uy/ (himoyalangan bo‘lsa — Vercel hisobi bilan ochiladi). Lab (`laboratoriya/`, lab-v1) o‘zgarmagan (`check-lab-frozen` OK); faqat `uy/vendor/lab-v1` nusxasida
`UY-PATCH` lar. Progress — faqat localStorage; iyuu.uz/SmartEdu yo‘q; tashqi 3D model/CDN yo‘q.

## Nima qilindi
- **V2 xonalar:** RoomBuilder (protsedura geometriya, bitta atlas, 1 hemi + 1 directional, soya faqat «yuqori»); 3 layout;
  shit sxema JSON dan (×1.6); S1–S5 grafi, halqaga qarash → GSAP glide (0.8 s, 1.60 m, burilishsiz, vinyetka);
  21 xona `lab-1…lab-21` qiyinlik tartibida (lab-1 = eng oddiy); sozlamalar; `/uy/yurish-testi`.
- **V3 markaz:**
  - VR ichida DOM yo‘q — PanelRenderer: JSON → Canvas → egri panel, UV → vidjet, o‘sha Dwell, kontur, dirty flag, ≤ 2048 px.
  - Markaz: old egri ekran (6 bo‘lim), chap menyu, o‘ng «Mening natijalarim», orqada Markazlash/Chiqish, gologramma (4 guruh).
  - Bitta sessiya: bitta bosish (ruxsatlar) → yuklash → 8 s sanoq → VR → markazlash → usta → markaz ↔ xonalar
    (bitta renderer, fade 0.4 s) → «Chiqish» (2 s tasdiq) → seans natijasi → 2D natijalar.
  - Chidamlilik: pauza/«Davom etish», Android «orqaga», 5 s autosave + «Davom ettirish», tanaffus (15 daq).
  - Xonada «Vazifa» paneli (checklist 0/3, Holat, Tekshirish); Mashq/Imtihon (taymer, maslahatsiz).
  - Ovozlar (WebAudio); kartalar `house.json` `ui` dan (`scripts/house-ui.mjs`); PWA faqat `/uy/`; `/uy/markaz-testi`.

## Nima tekshirildi (kompyuterda, Chromium + SwiftShader)
- Birlik: 227 ta (`cd uy/tools && npm test`: lab-frozen, house, sxemalar, house-ui, `node --test` lab va uy) — o‘tdi.
  Yangi sinovlar: vidjetlar/UV→vidjet/dirty/dispose, modallar, sessiya, markaz (kartalar, natijalar, o‘lcham qoidalari),
  layout/graf/shit, sozlamalar, progress.
- Playwright: `markaz-v3` (iPhone 7 emulyatsiyasi, ruxsatlar mock) — butun oqim BITTA sahifa yuklanishida (load = 1):
  - markaz 21.5 draw call/ko‘z (≤ 150), lab-1 41/ko‘z (≤ 300); glide S1→S2→S3/S4/S5 Δ 0.0 mm (≤ 10 mm);
  - xato → qizil, to‘g‘ri → tugadi; «Ha, chiqish» dwell 2.2 s; PWA doirasi `/uy/`; konsolda xato yo‘q.
- Mavjud: uy-oqim, uy-sayqal, uy-ikki-koz (markaz panellari va modal ham ikki ko‘zda bir xil), xona-xotira (bitta renderer,
  20 o‘tishda geometriya/tekstura o‘zgarmaydi — topilgan 2 ta sizish tuzatildi), uy-xonalar: 21 xonaning hammasi VR da o‘tdi (stansiyalar, nazar bilan sim, tugatish; eng ko‘pi lab-18 — 107 draw call/ko‘z ≤ 300).
- Skrinshotlar: `docs/screens/markaz/` (har panel/bo‘lim, chap va o‘ng ko‘z alohida), `docs/screens/xona-lab-1/S1–S5.png`.

## TEKSHIRILMADI — qurilmada sinash kerak
Haqiqiy telefon FPS; ko‘ngil aynish hissi (glide, vinyetka); SC-G12 da qulaylik va panel matnining o‘qilishi; iOS/Android
fullscreen va yo‘nalish qulfi; iOS ruxsat oqimi (DeviceOrientation/DeviceMotion); Wake Lock; «Joyida yurish» va «bosh egish»;
PWA (o‘rnatish, oflayn ishlash, iOS «Bosh ekranga qo‘shish»da panel yashirinishi); ovoz balandligi. Taxmin qilinmadi.

## Bundle (`/uy`)
Birinchi yuklash: `build/main.js` 68 KB + umumiy chunk 1042.5 KB (gzip ≈ 25 + 296 KB). GSAP — alohida chunk 69.5 KB
(gzip ≈ 28 KB), parallel yuklanadi. `yurish-testi.js` 2.3 KB.

## Xonalar, layoutlar, sxemalar
| Xona | Sxema | Nom (sxema JSON) | Daraja | Simlar | Layout | Guruh |
|---|---|---|---|---|---|---|
| lab-1 | yoritish-02 | Yoritish 2: kuch avtomati (MCCB) va kalit orqali lampa | 1 | 5 | lab-standard | montaj |
| lab-2 | yoritish-01 | Yoritish 1: bir klavishali kalit orqali lampani boshqarish | 1 | 5 | lab-standard | montaj |
| lab-3 | yoritish-03 | Yoritish 3: o‘tish kalitlari bilan navbatli yoritish | 2 | 11 | lab-standard | montaj |
| lab-4 | motor-01 | Motor 1: to‘g‘ridan-to‘g‘ri ishga tushirish (DOL) | 2 | 13 | lab-sharq | motor |
| lab-5 | motor-12 | Motor 12: darvoza motori — bir fazali reversiv | 3 | 11 | lab-sharq | motor |
| lab-6 | uy-shiti-02 | Uy shiti 2: mehmonxona xonasi — karta kaliti | 3 | 12 | lab-standard | montaj |
| lab-7 | uy-shiti-01 | Uy shiti 1: hisoblagich, difavtomat, rozetka, yoritish va ventilyator | 3 | 12 | lab-standard | montaj |
| lab-8 | olchash-01 | O‘lchash 1: motor zanjirida voltmetr va ampermetr | 3 | 14 | lab-ixcham | motor |
| lab-9 | motor-03 | Motor 3: ikki joydan boshqarish | 3 | 14 | lab-sharq | motor |
| lab-10 | motor-05 | Motor 5: nasos — suzgichli datchik, qo‘lda/avto rejim | 3 | 15 | lab-sharq | motor |
| lab-11 | motor-02 | Motor 2: DOL — issiqlik relesi va signal lampalari | 3 | 21 | lab-sharq | motor |
| lab-12 | avtomatika-01 | Avtomatika 1: solenoid klapan — taymer va qo‘lda boshqarish | 4 | 10 | lab-ixcham | rele |
| lab-13 | yoritish-04 | Yoritish 4: lyuminessent lampani ikki joydan boshqarish | 4 | 13 | lab-standard | montaj |
| lab-14 | motor-13 | Motor 13: chastota o‘zgartirgich va radio pult | 4 | 16 | lab-sharq | motor |
| lab-15 | motor-06 | Motor 6: ikki motorni vaqt relesi bilan ketma-ket ishga tushirish | 4 | 17 | lab-sharq | motor |
| lab-16 | motor-04 | Motor 4: reversiv boshqaruv (konveyer) blokirovka bilan | 4 | 20 | lab-sharq | motor |
| lab-17 | motor-10 | Motor 10: yulduz–uchburchak (qo‘lda o‘tkazish) | 4 | 25 | lab-sharq | motor |
| lab-18 | motor-08 | Motor 8: uchta motorni mustaqil boshqarish | 4 | 41 | lab-sharq | motor |
| lab-19 | motor-07 | Motor 7: navbatma-navbat ishlash — rele va ikki vaqt relesi | 5 | 20 | lab-sharq | motor |
| lab-20 | motor-09 | Motor 9: yulduz–uchburchak (avtomatik, vaqt relesi bilan) | 5 | 25 | lab-sharq | motor |
| lab-21 | motor-11 | Motor 11: reversiv yulduz–uchburchak | 5 | 29 | lab-sharq | motor |
| soon-potensiometr | — | Matorni potensiometr orqali ulash («Tez orada») | — | — | — | motor |
| soon-transformator | — | Transformator ulanishi («Tez orada») | — | — | — | energiya |
| soon-quyosh | — | Quyosh elektr stansiyasi («Tez orada») | — | — | — | energiya |

## Eskiz nomlari ↔ haqiqiy sxemalar
| Eskiz | Holat | Sxema | Izoh |
|---|---|---|---|
| Shit yig‘ish | open | uy-shiti-01 | nom qisman mos (uy shiti) |
| Matorni potensiometr orqali ulash | soon | — | potensiometrli sxema yo‘q |
| Matorni avtomatik uzgich orqali ulash | open | motor-01 (DOL) | qisman mos |
| Elektr taqsimlash qutisi | open | yoritish-01 | qisman mos |
| Transformator ulanishi | soon | — | sxema yo‘q |
| Oddiy zanjirlar | open | yoritish-02 | eng oddiy zanjir |
| Quyosh elektr stansiyasi | soon | — | sxema yo‘q |

Gologramma: Montaj (yoritish, uy shiti), Motor (motorlar, o‘lchash), Rele himoyasi (avtomatika — to‘liq «rele himoyasi» sxemasi yo‘q),
Energiya manbalari — sxema yo‘q, faqat «Tez orada».

## Ko‘rsatilmagan (backend kerak)
Online talabalar, reyting o‘rni, platforma statistikasi (12.5K…), yangiliklar, eskizdagi namuna raqamlar (78%, 12, 8.5 soat),
o‘qituvchi paneli/sinf rejimi (SmartEdu ulanmagan). Nazariya — faqat skelet va NAMUNA modul (kontent to‘qilmagan).

## Ochiq masalalar
- Chap/o‘ng panellar ±66°/−69° da (eskizda ≈ ±55°): old ekran ~103° bo‘lgani uchun ustma-ust tushmasligi uchun.
- Xonalar orasidagi qorayish pardasi — DOM (butun ekran qora, ikki ko‘zda yozuv), interaktiv emas.
- `lab-v1` VR «MENYU»/chiplari markazda ham bor (pastga qarash); markaz o‘z panellari bilan ishlaydi.
- «Keyin»: nazariya kontenti, sinf rejimi (QR), qayta ko‘rish (replay) — kiritilmagan.
