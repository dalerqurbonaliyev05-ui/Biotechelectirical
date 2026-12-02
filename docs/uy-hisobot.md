# «Uy» — ko‘p xonali VR uy: hisobot

Shox `uy/mvp`. Arxitektura: [`uy-arxitektura.md`](./uy-arxitektura.md), laboratoriya muzlatilgani:
[`LAB_FROZEN.md`](./LAB_FROZEN.md).

## Nima qilindi

0. **Laboratoriya muzlatildi.**
   - `lab-v1` = `1133134` (21 sxema VR bilan).
   - `scripts/check-lab-frozen.mjs` (npm test va CI) lab fayllari va eski trenajorlar o‘zgarmaganini tekshiradi.
   - Teg lokal yaratildi, lekin GitHub'ga push qilish bu sessiyadan proksi siyosati bilan taqiqlangan. Uni egasi bir marta
     push qiladi (buyruq `LAB_FROZEN.md` da). Teg yo‘q joyda skript commit bo‘yicha tekshiradi.
1. **Audit va arxitektura.** Tuzilmaga mos papkalar:
   - `src/uy` → `uy/src`, `public/uy` → `uy/`.
   - Laboratoriya nusxasi `uy/vendor/lab-v1`; to‘rt fayl `UY-PATCH` izohi bilan o‘zgartirilgan, qolganlari bayt-bayt bir xil.
   - Sxemalar sinxroni: `uy/schemes`.
2. **`house.json`.** Zal + 21 xona, JSON Schema, validatsiya (`scripts/validate-house.mjs`, sinovlar) va xona turlari
   reestri (`hall`, `scheme`).
3. **RoomLoader.** Bir vaqtda bitta xona, chiqishda to‘liq tozalanadi. O‘tishda qorayish va «Yuklanmoqda» belgisi
   (VR da ikkala ko‘z markazida).
   - VR holati yangi xonaga uzatiladi: to‘liq ekran va ekran uyg‘oqligi qayta so‘ralmaydi.
   - 10× zal ↔ 1-xona o‘tishdan keyin xotira, DOM, WebGL resurslari va draw call o‘zgarmaydi.
4. **Zal.**
   - 21 eshik, har biri holati bilan: ochiq / tugadi ✓ / yopiq 🔒 «Avval: …».
   - Umumiy progress paneli.
   - Teleport chiplari eshiklarga ham ishlaydi; eshikka 1.2 s qarasa — xonaga o‘tadi.
5. **Barcha 21 sxema xona.** «Xona tugadi» (ball, xatolar, vaqt) → «Keyingi xona» / «Zalga» / «Qolish». Laboratoriyaning VR
   sifati to‘liq: stereo, yostiq, tiniqlik, chiplar shitni to‘smaydi, nazar/snap, panel, C maslahati.
6. **Progress.** `ProgressStore` + localStorage (`uy:progress:v1`):
   - buzuq qiymat xavfsiz tiklanadi;
   - «Qaytadan boshlash» tasdiq bilan;
   - sahifa yangilanganda oxirgi xonadan davom etadi.
7. **Marshrut va karta.** `/uy` → `/uy/`; bosh sahifadagi «Ilovalar» bo‘limida «Uy» kartasi. Kompyuterda split-screen
   sinovi; telefonda «VR ga kirish», to‘liq ekran, ekran o‘chmasligi va qayta markazlash ishlaydi.
8. **Sayqal.**
   - Kechiktirib yuklash va keyingi xonani oldindan yuklash.
   - «past» darajada tekstura hajmi kichik.
   - Birinchi kirishda yo‘riqnoma.
   - Ovoz (WebAudio, yoqish/o‘chirish).
   - Sifat darajalari va `?debug=1`.

## Xonalar jadvali

VR, «past» daraja, iPhone 7 landshaft emulyatsiyasi. Draw call — ikki ko‘z jami, xona stansiyalari ichida eng kattasi.
Chegara: ≤ 300/ko‘z (zal ≤ 150/ko‘z).

| Xona | Sxema | VR holati | Draw call (past) | Stansiyalar | Muammolar |
|---|---|---|---|---|---|
| Zal | — | tayyor | 51 (25.5/ko‘z) | 22 | — |
| 1. Yoritish 1 | `yoritish-01` | tayyor | 168 (84/ko‘z) | 7 | — |
| 2. Yoritish 2 | `yoritish-02` | tayyor | 112 (56/ko‘z) | 6 | — |
| 3. Yoritish 3 | `yoritish-03` | tayyor | 158 (79/ko‘z) | 13 | — |
| 4. Yoritish 4 | `yoritish-04` | tayyor | 94 (47/ko‘z) | 9 | — |
| 5. Uy shiti 1 | `uy-shiti-01` | tayyor | 169 (84.5/ko‘z) | 13 | — |
| 6. Uy shiti 2 | `uy-shiti-02` | tayyor | 68 (34/ko‘z) | 9 | — |
| 7. O‘lchash 1 | `olchash-01` | tayyor | 193 (96.5/ko‘z) | 9 | — |
| 8. Motor 1 | `motor-01` | tayyor | 183 (91.5/ko‘z) | 5 | — |
| 9. Motor 2 | `motor-02` | tayyor | 208 (104/ko‘z) | 9 | — |
| 10. Motor 3 | `motor-03` | tayyor | 193 (96.5/ko‘z) | 7 | — |
| 11. Motor 5 | `motor-05` | tayyor | 193 (96.5/ko‘z) | 6 | — |
| 12. Motor 12 | `motor-12` | tayyor | 183 (91.5/ko‘z) | 7 | — |
| 13. Motor 4 | `motor-04` | tayyor | 198 (99/ko‘z) | 9 | — |
| 14. Motor 6 | `motor-06` | tayyor | 290 (145/ko‘z) | 8 | — |
| 15. Motor 8 | `motor-08` | tayyor | 430 (215/ko‘z) | 13 | — |
| 16. Motor 10 | `motor-10` | tayyor | 236 (118/ko‘z) | 9 | — |
| 17. Motor 13 | `motor-13` | tayyor | 183 (91.5/ko‘z) | 5 | — |
| 18. Motor 7 | `motor-07` | tayyor | 300 (150/ko‘z) | 8 | — |
| 19. Motor 9 | `motor-09` | tayyor | 236 (118/ko‘z) | 9 | — |
| 20. Motor 11 | `motor-11` | tayyor | 246 (123/ko‘z) | 9 | — |
| 21. Avtomatika 1 | `avtomatika-01` | tayyor | 81 (40.5/ko‘z) | 7 | — |

Hech bir xona o‘tkazib yuborilmadi. Eng og‘iri motor-08: 215/ko‘z.

## Sinovlar (hammasi o‘tdi)

- `cd uy/tools && npm test` — check-lab-frozen, validate-house, sxemalar sinxroni, 192 birlik sinovi (174 laboratoriya + 18 uy).
- `tests/uy/uy-oqim.e2e.cjs` — asosiy oqim: /uy → zal → VR → eshikka nazar → 1-xona → nazar bilan sim → «Xona tugadi» →
  2-xona ochildi; progress yangilashdan keyin saqlangan; «Qaytadan boshlash»; buzuq progress; konsolda xato yo‘q.
- `tests/uy/uy-xonalar.e2e.cjs` — 21/21 xona (yuqoridagi jadval).
- `tests/uy/xona-xotira.e2e.cjs` — 10× o‘tish: heap 9.5 → 9.5 MB, DOM 145 → 145, geometriya/tekstura/draw call bir xil.
- `tests/uy/uy-ikki-koz.e2e.cjs` — ikki ko‘z bir xil tasvir ko‘radi (667×375 va 667×260, `UY_VP=`): zal, eshik, chiplar
  menyusi (6 qator), ☰ menyu, panel, 1-xona (o‘tishdan keyin), C maslahat, «Xona tugadi», motor-08 Shit 1.
  - Piksellar: har ko‘z linza o‘qi atrofidagi kesma bir xil — vertikal siljish 0, gorizontal 0–6 px (stereo disparitet),
    o‘rtacha farq 0.4–2.8/255.
  - HUD: har element ikkala ko‘zda birga ko‘rinadi yoki birga yashirinadi; matni va joyi bir xil.
  - Stereo geometriya xonadan xonaga o‘tganda o‘zgarmaydi.
- `tests/uy/uy-sayqal.e2e.cjs` — yo‘riqnoma, ovoz, til almashtirish (3D yozuvlar ham), kompyuterda «Xona tugadi» dialogi, sifat darajalari, kompyuterda split-screen, iPhone 7 past+debug.
- Laboratoriya: VR smoke `tests/laboratoriya/vr-sxemalar.e2e.cjs` (21/21) va lab birlik sinovlari — o‘zgarishsiz o‘tadi.

FPS bu yerda o‘lchanmaydi: SwiftShader dasturiy GPU. Haqiqiy FPS faqat telefonda ko‘rinadi.

## Telefonda va VR qutida tekshirish

1. **Haqiqiy FPS:** `/uy/?quality=past&debug=1` — zal, keyin 1-xona; og‘ir xona — motor-08 (Shit 1 zonasi).
2. **Giroskop:** zalda boshni burish silliqmi; «Qayta markazlash» (☰ menyusi).
3. **Ko‘z oralig‘i:** rasm bitta bo‘lib qo‘shiladimi (IPD slayderi «VR ga kirish» oynasida).
4. **iPhone Safari to‘liq ekran:** bosh ekranga qo‘shilganda va oddiy brauzerda.
   - Xonadan xonaga o‘tishda VR uzilmaydimi?
   - Ekran o‘chmaydimi?
5. **Pult:** A — tanlash, C — maslahat, joystik — yurish; eshikka qarab kirish (1.2 s).
6. **Progress:** sahifani yopib ochganda xonalar holati saqlanadimi.

Qaysi xonadan boshlash: zal → 1-xona (Yoritish 1, eng yengil) → motor-08 (eng og‘iri).
