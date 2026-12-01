# VR — barcha katalog sxemalari: hisobot

Audit: [`vr-barcha-sxemalar-audit.md`](./vr-barcha-sxemalar-audit.md). Branch `claude/inspiring-lovelace-pgp203`.

## Natija

Katalogdagi **21 ta sxemaning hammasi VR da tayyor**, o‘tkazib yuborilgan sxema yo‘q. Yangi sxema qo‘shilmagan, eski
trenajorlarga tegilmagan. 2D va 3D o‘zgarmagan: `node --test` — 174 ta sinov o‘tadi (avvalgi 164 ta + 10 ta yangi).

Har sxema `vr-sxemalar.e2e.cjs` bilan sinalgan: iPhone 7 landshaft emulyatsiyasi, «past» daraja. Sinov quyidagilarni tekshiradi:
- VR ga kiriladi;
- barcha stansiyalar aylanib chiqiladi va bu paytda hech narsa tasodifan tanlanmaydi;
- nazar (dwell) bilan bitta to‘g‘ri sim ulanadi;
- to‘liq to‘g‘ri javob tekshiruvdan o‘tadi (2D/3D bilan bir xil Lab);
- noto‘g‘ri ulash (faza–nol) qisqa tutashuv va uchqun beradi;
- konsolda xato yo‘q.

Jadval ustunlari:
- **Draw call** — ikki ko‘z jami, stansiyalar ichidagi eng kattasi (chegara: ≤ 300/ko‘z, ≤ 600 jami).
- **Klemma °** — sim sinovidagi klemmaning burchak radiusi (stansiyasidan).

| Sxema | VR holati | Stansiyalar | Draw call (past) | Klemma ° | Muammolar / izoh |
|---|---|---|---|---|---|
| yoritish-01 | tayyor (avvaldan) | 5 | 167 (84/ko‘z) | 1.82 | Regressiya yo‘q (vr-stereo, vr-ekran, vr-tiniqlik e2e o‘tadi) |
| yoritish-02 | tayyor | 4 | 111 | 1.04 | — |
| yoritish-03 | tayyor | 11 | 157 | 0.94 | 11 stansiya — chiplar to‘ri 4 qator |
| yoritish-04 | tayyor | 7 | 93 | 0.60 | — |
| uy-shiti-01 | tayyor | 11 | 168 | 1.04 | Shit zonalari |
| uy-shiti-02 | tayyor | 7 | 107 | 0.94 | Shit zonalari |
| motor-01 | tayyor | 3 | 182 | 0.63 | — |
| motor-02 | tayyor | 7 | 207 | 1.00 | Shit zonalari |
| motor-03 | tayyor | 5 | 192 | 0.65 | Shit zonalari |
| motor-04 | tayyor | 7 | 197 | 1.05 | Shit zonalari |
| motor-05 | tayyor | 4 | 192 | 0.55 | — |
| motor-06 | tayyor | 6 | 289 | 0.66 | Shit zonalari |
| motor-07 | tayyor | 6 | 299 | 0.66 | Shit zonalari; tasodifiy tanlov xatosi topilib tuzatildi (pastda) |
| motor-08 | tayyor | 11 | **429 (215/ko‘z)** | 0.71 | Eng katta: 19 qurilma, 137 klemma, 6 shit zonasi |
| motor-09 | tayyor | 7 | 235 | 1.05 | Shit zonalari |
| motor-10 | tayyor | 7 | 235 | 1.05 | Shit zonalari |
| motor-11 | tayyor | 7 | 245 | 1.05 | Shit zonalari |
| motor-12 | tayyor | 5 | 182 | 0.71 | Shit zonalari |
| motor-13 | tayyor | 3 | 182 | 0.58 | — |
| avtomatika-01 | tayyor | 6 | 81 | 0.70 | Shit zonalari |
| olchash-01 | tayyor | 7 | 192 | 1.04 | Shit zonalari |

Draw call hamma joyda chegaradan past: eng kattasi motor-08 da, 215/ko‘z. Instancing yoki soyani o‘chirish kerak bo‘lmadi,
3D ko‘rinishiga tegilmadi. «Orta» darajada eng kattasi 545 jami (motor-08, «Umumiy»). VR standarti — «orta».

## Nima qilindi

- **Umumiy VR qatlami** — sxemadan mustaqil (`engine/vr-konfig.js`, `engine/vr-maslahat.js`, `vr.js`):
  - Teleport stansiyalari sxemadan olinadi, nomi qurilma turidan.
  - Avto sahnada boshlang‘ich nuqta — shit.
  - O‘zaro ta’sir turlari bitta ro‘yxatda (`OZARO`): sim, lahzali tugma, almashtirish, pozitsiya.
  - Klemmaga yopishish radiusi 9–13 mm.
  - Jahon paneli: qadamlar, vaqt, ball, xato. Stansiya ishchi hududining chap chetidan tashqarida turadi (kamida 20°),
    shuning uchun boshni chapga burib o‘qiladi va ishchi hududni yopmaydi.
  - HUD elementlari (panel, chiplar, MENYU) ikkala ko‘zda bir xil qaror bilan ko‘rsatiladi: biror ko‘zga sig‘masa, ikkalasidan
    ham yashiriladi. Avval bitta ko‘zda ko‘rinib, ikkinchisida yo‘qolishi mumkin edi (ko‘z charchaydi).
  - C maslahati 3 pog‘onali (yo‘nalish → klemmalar → javob); ☰ menyusida ham bor.
  - Chiplar to‘ri dinamik.
  - VR dan chiqilganda 3D ga qaytadi.
- **Ixtiyoriy `"vr"` bloki** (stansiyalar, nomlar, boshlang‘ich, snap_mm) va uning validatsiyasi. Hozir hech bir sxemada kerak bo‘lmadi.
- **Katta shit zonalari.** Avto shit 0.45 m dan katta bo‘lsa, VR da «Shit 1, 2…» stansiyalari paydo bo‘ladi. Motor shitlarida klemma
  burchagi ~0.3° dan 0.65–1.05° ga oshdi: giroskop bilan tanlash ancha oson.
- **Topilgan va tuzatilgan xato (barcha sxemalarga, yoritish-01 ga ham tegishli).** Teleportdan keyin stansiya markazidagi klemma
  ~2.4 s dan so‘ng nazar bilan o‘z-o‘zidan tanlanib qolishi mumkin edi.
- **Katalog.** Har VR kartasida «VR» belgisi va tugma bor: telefonda «VR da ochish», kompyuterda «VR ni sinash (split-screen)».
- **`vr-test.html`.** A–E presetlar (E — eski doira) va istalgan VR sxemasi uchun havolalar. Saytda: `energyvibe.uz/vr-test.html`.
- **Hujjatlar.** `laboratoriya/docs/sxema-qoshish.md` («VR» bo‘limi), `CLAUDE.md`.

## Ochiq qolgan xavflar

- **FPS faqat telefonda o‘lchanadi** (SwiftShader'da FPS ma’nosiz). Eng og‘ir sxema — motor-08 «Umumiy»: 429 draw call, yostiq RT.
- **Stansiyalar orasida sim tortish.** Sim qo‘lda bo‘lsa menyu ochilmaydi (avvalgi qaror). Masalan shitdan motorga sim
  bosh burib yoki «Umumiy» ko‘rinishdan ulanadi; C maslahati yo‘nalishni aytadi. Qutida noqulay bo‘lsa, «sim bilan teleport»
  ni qo‘shish mumkin, lekin bu sizning qaroringiz.
- Harakat datchigi va impuls rele katalogda yo‘q, kod yozilmadi (`OZARO` da qo‘shish joyi bor).
- WebKit (Safari dvigateli) muhitda o‘rnatilmagan, faqat Chromium'da sinaldi.

## Telefonda va VR qutida tekshirish

1. **Haqiqiy FPS.** `?debug=1` bilan oching. Avval yengil sxema (yoritish-02), keyin eng og‘iri (motor-08) — «Umumiy» va
   «Shit 3» stansiyalari. FPS va «bosqich» qatorlarini yozing (FPS < 30 da vr_res avtomatik pasayadi).
2. **Giroskop.** Boshni burganda tasvir silliq ergashadimi, «Qayta markazlash» ishlaydimi.
3. **Ko‘z oralig‘i (IPD).** Rasm bitta bo‘lib qo‘shiladimi. Kerak bo‘lsa IPD slayderi.
4. **iPhone Safari.** Bosh ekrandagi ikonkadan to‘liq ekran, ekran o‘chmaydimi.
5. **Pult.** A — tanlash, C — maslahat (1 → 2 → 3 bosish), joystik — yurish.
6. **Nazar bilan ish.** Motor shitida «Shit 1…» zonasiga o‘tib, klemmani 1.2 s qarab tanlash qulaymi. Shitdan motorga sim
   bosh burib ulanadimi. Panel o‘qiladimi: shitdan chapga, ishchi hudud chetidan tashqariga qarang (taxminan 30–40°).

**Qaysi sxemadan boshlash:** avval **yoritish-02** (4 qurilma, 5 sim, eng oddiy avto sahna, yoritish-01 ga o‘xshash).
So‘ng **motor-01** (knopkalar, motor, shit). Oxirida **motor-08** (eng og‘ir — FPS va zonalar sinovi).
