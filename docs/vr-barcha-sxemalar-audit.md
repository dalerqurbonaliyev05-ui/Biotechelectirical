# VR — barcha katalog sxemalari: 0-bosqich, audit

Maqsad: katalogdagi har bir mavjud sxemani VR rejimida (telefon + Shinecon SC-G12, split-screen stereo, giroskop, nazar bilan
tanlash, pult/klaviatura) to‘liq bajariladigan qilish. Yangi sxema qo‘shilmaydi, eski trenajorlarga tegilmaydi.
Tekshirilgan holat: `main` @ `6c61d76` (Merge #65), `node --test tests/laboratoriya/*.test.mjs` — 164 sinov, hammasi o‘tadi
(topshiriqdagi «87» — eski son; o‘shandan beri sinovlar qo‘shilgan).

O‘lchov vositasi: `tests/laboratoriya/vr-sxemalar.e2e.cjs --soxta` — sxema JSON'iga `"vr"` rejimini **faqat sinov ichida**
qo‘shib (fayl o‘zgarmaydi) har sxemani iPhone 7 landshaft emulyatsiyasida (667×375 @2, iOS 15 UA, giroskop yo‘q — surish bilan
qarash) VR ga kiritadi, barcha teleport stansiyalarini aylanib chiqadi (draw call, ishchi hudud), nazar (dwell 1.2 s) bilan
birinchi to‘g‘ri simni ulaydi va konsol xatolarini yig‘adi. Chromium + SwiftShader (dasturiy GPU): **FPS bu yerda ma’nosiz**.

## Xulosa

1. **Kutilmagan yaxshi holat:** VR qatlami (`engine/vr.js` va yordamchilari) allaqachon deyarli sxemadan mustaqil. 21 ta
   sxemaning **hammasi** VR'ni sinov ichida yoqganda ochiladi, stansiyalar aylanadi, nazar bilan sim ulanadi, konsolda xato yo‘q
   (jadval — a). Sxemaga xos joylar kam va asosan 3D ko‘rinish qatlamida (b).
2. **Kutilmagan muammo — katta shitlar.** Motor sxemalarida avto shit 0.8–0.9 m keng (motor-07/08/11); butun shit linza
   maydonining 70% iga sig‘dirilganda klemma radiusi 0.28–0.32° ga, qo‘shni klemmalar orasi ~0.7° ga tushadi — giroskop
   titrashida aniq tanlash qiyin. Yechim (1-bosqich): katta shit avtomatik zonalarga bo‘linadi («Shit 1, 2…»).
3. **Draw call** «orta» darajada ikki ko‘z uchun jami 81–545 (motor-08 «Umumiy» ko‘rinishida eng ko‘p) — ≤ 600 chegarasida;
   «past» darajadagi o‘lchov 5-bosqichda (`docs/vr-barcha-sxemalar-hisobot.md`).
4. **Yoritish-01 da hali bo‘lmagan umumiy funksiyalar** (topshiriq ro‘yxatidan): jahon paneli (qadamlar, taymer, ball, xato),
   C maslahatining 3 pog‘onasi (hozir — sxema maslahatlari ketma-ket), terminal yopishish radiusi mm da (hozir — hit sferasi + 1.5°),
   ko‘p stansiyali sxemada chiplar to‘ri (hozir — 2 qatorgacha, ortiqchasi ustma-ust tushadi), VR dan chiqish — 3D ga qaytish
   (hozir — VR kirish ekraniga), `vr-test.html` da E preset (hozir A–D). 1-bosqichda umumiy qatlamda bajariladi.
5. **Katalogda yo‘q o‘zaro ta’sir turlari:** harakat datchigi (yurib kirish) va impuls rele hech bir mavjud sxemada yo‘q —
   umumiy ro‘yxatda (`OZARO`) qo‘shish joyi ko‘rsatiladi, kod yozilmaydi (spekulyativ kod yo‘q).

## a) Sxemalar ro‘yxati

Qurilmalar — element turi (×son). Klemma — barcha klemmalar soni, sim — to‘g‘ri javobdagi simlar soni (`togriSimlar`).
O‘zaro ta’sir: almash — kalit / avtomat dastasi / karta / suzgich va h.k.; lahzali — knopka, radio pult; pozitsiya — o‘tkazgich
kalit (L1/L2), tanlagich (I–0–II). Barcha sxemada sim ulash bor. «St.» — VR teleport stansiyalari (Umumiy bilan), draw call —
«orta» daraja, ikki ko‘z jami, stansiyalar ichida eng kattasi. Klemma ° — sim sinovida klemma burchak radiusi (shit stansiyasidan).

| id | nomi | guruh | daraja | 3D | VR | qurilmalar | klemma | sim | o‘zaro ta’sir | St. | draw call | klemma ° |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| yoritish-01 | Bir klavishali kalit orqali lampa | yoritish | 1 | qo‘lda (`sahna3d`) | **bor** | vvod, avtomat_1p, taqsimlash_qutisi, kalit_1, lampa_patron | 22 | 9 | almash | 5 | 167 | 0.29 (Umumiy) / 1.82 (Shit) |
| yoritish-02 | Kuch avtomati (MCCB) va kalit | yoritish | 1 | avto | yo‘q | vvod, avtomat, kalit_1, lampochka | 11 | 5 | almash | 4 | 111 | 1.04 |
| yoritish-03 | O‘tish kalitlari bilan navbatli yoritish | yoritish | 2 | avto | yo‘q | vvod, avtomat_1p, kalit_2y×4, lampochka×5 | 27 | 15 | almash, pozitsiya | 11 | 157 | 0.94 |
| yoritish-04 | Lyuminessent lampa, ikki joydan | yoritish | 4 | avto | yo‘q | vvod, hisoblagich_1f, difavtomat, avtomat_1p, kalit_2y×2, drossel, lyum_lampa, starter | 27 | 13 | almash, pozitsiya | 7 | 93 | 0.60 |
| uy-shiti-01 | Hisoblagich, difavtomat, rozetka, yoritish, ventilyator | uy_shiti | 3 | avto | yo‘q | vvod, hisoblagich_1f, avtomat, difavtomat, kalit_1×3, lampochka×2, rozetka, ventilyator | 31 | 19 | almash | 9 | 168 | 0.55 |
| uy-shiti-02 | Mehmonxona xonasi — karta kaliti | uy_shiti | 3 | avto | yo‘q | vvod, avtomat×3, karta_kalit, modulli_kontaktor, rozetka, lampochka | 29 | 17 | almash | 5 | 107 | 0.50 |
| motor-01 | To‘g‘ridan-to‘g‘ri ishga tushirish (DOL) | motorlar | 2 | avto | yo‘q | manba_3f, avtomat, kontaktor, motor_3f, tugma×2 | 39 | 16 | almash, lahzali | 3 | 229 | 0.63 |
| motor-02 | DOL — issiqlik relesi, signal lampalari | motorlar | 3 | avto | yo‘q | manba_3f, avtomat×2, kontaktor, issiqlik_relesi, motor_3f, tugma×2, signal_lampa×3 | 59 | 30 | almash, lahzali | 3 | 259 | 0.41 |
| motor-03 | Ikki joydan boshqarish | motorlar | 3 | avto | yo‘q | manba_3f, avtomat, kontaktor, motor_3f, tugma×4 | 47 | 19 | almash, lahzali | 3 | 241 | 0.53 |
| motor-04 | Reversiv boshqaruv (konveyer) | motorlar | 4 | avto | yo‘q | manba_3f, avtomat, kontaktor×2, issiqlik_relesi, motor_3f, tugma×3 | 69 | 33 | almash, lahzali | 3 | 247 | 0.42 |
| motor-05 | Nasos — suzgich, qo‘lda/avto | motorlar | 3 | avto | yo‘q | manba_3f, avtomat, kontaktor, motor_3f, tugma×2, tanlagich, suzgich | 46 | 20 | almash, lahzali, pozitsiya | 4 | 241 | 0.55 |
| motor-06 | Ikki motor, vaqt relesi bilan ketma-ket | motorlar | 4 | avto | yo‘q | manba_3f, avtomat, kontaktor×2, motor_3f×2, tugma×2, vaqt_relesi | 64 | 28 | almash, lahzali | 4 | 367 | 0.41 |
| motor-07 | Navbatma-navbat — rele, 2 vaqt relesi | motorlar | 5 | avto | yo‘q | manba_3f, avtomat, kontaktor×2, motor_3f×2, tugma×2, rele, vaqt_relesi×2 | 77 | 34 | almash, lahzali | 4 | 379 | **0.32** |
| motor-08 | Uchta motorni mustaqil boshqarish | motorlar | 4 | avto | yo‘q | manba_3f, avtomat×3, kontaktor×3, issiqlik_relesi×3, motor_3f×3, tugma×6 | 137 | 60 | almash, lahzali | 5 | **545** | **0.29** |
| motor-09 | Yulduz–uchburchak (avtomatik) | motorlar | 5 | avto | yo‘q | manba_3f, avtomat, kontaktor×3, issiqlik_relesi, motor_6, tugma×2, vaqt_relesi | 89 | 40 | almash, lahzali | 3 | 295 | 0.41 |
| motor-10 | Yulduz–uchburchak (qo‘lda) | motorlar | 4 | avto | yo‘q | manba_3f, avtomat, kontaktor×3, issiqlik_relesi, motor_6, tugma×3 | 88 | 41 | almash, lahzali | 3 | 295 | 0.41 |
| motor-11 | Reversiv yulduz–uchburchak | motorlar | 5 | avto | yo‘q | manba_3f, avtomat, kontaktor×4, issiqlik_relesi, motor_6, tugma×3, vaqt_relesi | 109 | 56 | almash, lahzali | 3 | 307 | **0.30** |
| motor-12 | Darvoza motori — bir fazali reversiv | motorlar | 3 | avto | yo‘q | vvod, avtomat, tanlagich, kontaktor×2, motor_1f | 47 | 16 | almash, pozitsiya | 3 | 229 | 0.54 |
| motor-13 | Chastota o‘zgartirgich va radio pult | motorlar | 4 | avto | yo‘q | manba_3f, avtomat×2, chastota_ozgartirgich, radio_pult, motor_3f | 34 | 18 | almash, lahzali | 3 | 229 | 0.58 |
| avtomatika-01 | Solenoid klapan — taymer va qo‘lda | avtomatika | 4 | avto | yo‘q | vvod, avtomat, tugma×2, tanlagich, vaqt_kaliti, rele, solenoid, signal_lampa | 36 | 18 | almash, pozitsiya | 3 | 81 | 0.41 |
| olchash-01 | Motor zanjirida voltmetr va ampermetr | olchash | 3 | avto | yo‘q | manba_3f, avtomat, voltmetr, kontaktor, ampermetr, motor_3f, tugma×2 | 43 | 19 | almash, lahzali | 3 | 241 | 0.49 |

Hammasi 2D va 3D. Shit qurilmalari klemmalari orasidagi masofa barcha sxemada 15.6–20 mm (avto shit, 2D tartibi bo‘yicha).

## b) yoritish-01 da VR qanday ulangan

| Fayl | Vazifasi | Sxemaga xosmi |
|---|---|---|
| `schemes/yoritish-01.json` | `"rejimlar": ["2d","3d","vr"]` — VR tugmasi shu bilan ko‘rinadi | **ha** (yagona yoqish joyi) |
| `mashq.js` | `rejimniOrnat('vr')` → `VRRejim` (yig‘ilgan `uch.min.js` dan), menyu amallari (topshiriq, tekshir, qayta), chiqqanda natija | yo‘q |
| `engine/vr.js` (1289 q.) | VR sessiyasi, kirish/chiqish, giroskop/surish, markazlash, pult/klaviatura, nazar + dwell, MENYU belgisi, chiplar, amallar menyusi, HUD qoidasi, FPS bosqichlari, debug | yo‘q (pastda — istisnolar) |
| `engine/vr-geometriya.js`, `vr-linza.js` | stereo geometriya (IPD, linza o‘qi, ndcShift, s_auto), yostiq/doira, buzilish pass'i | yo‘q |
| `engine/vr-ekran.js`, `uygoq.js`, `vr-matematika.js`, `nazar.js` | iOS/PWA/ko‘rinadigan maydon, ekranni uyg‘oq tutish, sensor matematikasi, Dwell | yo‘q |
| `engine/sifat.js`, `render-sozlama.js` | sifat darajalari (VR — orta), pixelRatio, statik soya | yo‘q |
| `engine/view3d.js` | `tanlaNdc`, `markazniBos` (VR bosishi), `fokusNuqta` (stansiya ramkasi), `ishchiQutilar`, `stansiyaOlcham` | qisman (pastda) |
| `vr-test.html` | kalibrovka sahifasi, A–D rejimlar, havolalar | **ha** — havolalar faqat `yoritish-01` ga |
| `tests/.../vr-stereo.e2e.cjs`, `vr-tiniqlik.e2e.cjs` | VR sinovlari | ha (Q1/X1/SA1/HL1) — faqat sinov |

**Sxemaga xos joylar (VR qatlamida qattiq yozilgan koordinata yo‘q):**
- Teleport chiplari VR da 3D sahnaning DOM chiplaridan (`.v3d-fokus [data-fokus]`) **o‘qib olinadi**: qo‘lda sahnada
  `view3d.js` dagi `FOKUS_NOMI` (avtomat_1p → Shit, taqsimlash_qutisi → Quti, kalit_1 → Kalit, lampa_patron → Lampa) —
  shuning uchun yoritish-01 da «UMUMIY / SHIT / QUTI / KALIT / LAMPA»; avto sahnada nom o‘rniga element id («SA1», «M1»).
- `vr.js` izohlarida SHIT/QUTI/KALIT/LAMPA (faqat matn).
- `view3d.js fokusNuqta` da tur bo‘yicha kamera siljishlari (`lampa_patron`, `avtomat_1p`, pol/shift) — 3D ko‘rinish qatlami
  (3D rejim ham ishlatadi); VR linza rejimida yo‘nalish shundan olinadi, masofa ishchi hududdan hisoblanadi.
- Boshlang‘ich nuqta: VR 3D kamerasi turgan joydan boshlanadi (avto sahnada — umumiy ko‘rinish, shit uzoqda).

**Umumiy (sxemadan mustaqil) qism** — qolgan hammasi: stereo, tiniqlik, yostiq, menyu, dwell, HUD, FPS moslashuvi,
nazar raycast va klemmaga yopishish (`v3d.kl` — har qanday sxemaning klemmalari), tugma/dastak bosish (`amalTop` — 2D rasmidagi
`data-amal` qismlar), ishchi hudud (klemmalar bbox), stansiya masofasi.

**Topshiriqdagi tuzatishlardan yoritish-01 da bajarilgani:** stereo geometriya (IPD, linza o‘qi, 0% stereo, ndcShift) — ha;
tiniqlik (RT ruxsati, pixelRatio, matnlar) — ha; chiplar ishchi hududni to‘smasligi — ha; yostiq + barrel — ha; vr-test.html
— A–D (E yo‘q). Yo‘q bo‘lganlar — Xulosa, 4-band.

## c) VR ga xos xavflar

| Xavf | Qaysi sxemalar | Baho / chora |
|---|---|---|
| Kichik klemmalar (butun shit ramkasida < 0.35°) | motor-07, motor-08, motor-11; 0.4–0.45°: motor-02/04/06/09/10, avtomatika-01 | Katta shit zonalari (avtomatik, ishchi hudud > 0.45 m bo‘lsa), yopishish radiusi 9–13 mm |
| Draw call ko‘p (≥ 350 jami, orta) | motor-06, motor-07, motor-08 (545) | ≤ 600 chegarasida; «past» darajada qayta o‘lchanadi. Oshsa — avval soya/birlash (3D ko‘rinishi o‘zgarmasin) |
| Ko‘p stansiya (≥ 8 chip) | yoritish-03 (11), uy-shiti-01 (9), motor-08 (zonalar bilan 11) | Chiplar to‘ri 2 qatordan oshganda ustma-ust tushardi — qatorlar soni dinamik |
| Lahzali tugma (PUSK/STOP) nazar bilan | motor-01…11, motor-13, olchash-01 | `markazniBos` 400 ms bosib, qo‘yib yuboradi (2D/3D dagi kabi); dwell takrorlamaydi (qulf) |
| Pozitsiya (o‘tkazgich, tanlagich) | yoritish-03/04, motor-05/12, avtomatika-01 | Har bosish — keyingi holat (2D dagi kabi), xabar bilan |
| Tok berish (avtomat dastasi) | hammasi | Shitdagi avtomat rasmidagi dastak (`amalTop`) — nazar bilan; «Tok bering» qadami panelda |
| Simni stansiyalar orasida tortish | shit → devor/shift/pol (yoritish-02…04, uy-shiti, motor) | Sim qo‘lda bo‘lsa menyu ochilmaydi (oldingi qaror) — bosh burib (giroskop) yoki Umumiy ko‘rinishdan ulanadi; C maslahati yo‘nalishni ko‘rsatadi. Haqiqiy qutida tekshirilishi kerak |
| Harakat datchigi, impuls rele | katalogda yo‘q | Kod yozilmaydi; qo‘shish joyi — `vr-konfig.js OZARO` |
| Qo‘lda sahna faqat yoritish-01 | — | Qolganlari avto xona; yangi xona modeli kerak emas |

Hech bir sxema VR ga sig‘maydigan darajada katta emas (eng kattasi motor-08: 19 qurilma, 137 klemma, 60 sim).

## d) O‘tkazish tartibi va hajm

Oddiydan murakkabga (qurilma/klemma soni, o‘zaro ta’sir turlari bo‘yicha):

1. yoritish-02, yoritish-03, yoritish-04 — yoritish (devor/shift, o‘tkazgich kalit)
2. uy-shiti-02, uy-shiti-01 — uy shiti (rozetka, karta kaliti, ventilyator)
3. motor-01, motor-12, motor-13, olchash-01, motor-03, motor-05, avtomatika-01, motor-02 — bitta motor, knopkalar
4. motor-04, motor-06, motor-10, motor-09, motor-07, motor-11, motor-08 — reversiv / ikki motor / yulduz-uchburchak / katta shit

Hajm: umumiy qatlam (1–2-bosqich) — asosiy ish; har sxema — JSON'da `"vr"` rejimi + smoke sinov (kod o‘zgarishi kutilmaydi,
audit buni ko‘rsatdi). Katalog (4) — kichik. Sinovlar (5) — umumiy birlik sinovlari + barcha sxemalar uchun bitta smoke skript.
