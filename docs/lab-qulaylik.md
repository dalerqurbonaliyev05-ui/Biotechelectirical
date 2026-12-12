# Laboratoriya: mashq sahifasi qulayligi (lab-v2, 2026-12)

Qulaylik tekshiruvi (telefon, yotiq telefon, noutbuk, to‘liq ekran) natijasida kiritilgan o‘zgarishlar.

## Sxema yig‘ish (`engine/view2d.js`)
- **Sensorli bosish:** barmoq ostidagi eng yaqin klemma (ekranda ≤ 26 px) tanlanadi — aniq tegish shart emas.
- **Lupa:** klemmalar zich (qo‘shnigacha < 30 px) yoki mayda (< 10 px) bo‘lsa, birinchi teginish tanlamaydi — shu joyga
  yaqinlashtiradi. Klemma tanlangach / sim ulangach ko‘rinish avvalgi holatiga qaytadi. Surish yoki ikki barmoq lupani bekor qiladi.
- **Pufakcha (`.kl-puf`):** tanlangan klemma nomi uning ustida ko‘rinadi.
- **Qayta sig‘dirish:** `qolda` bayrog‘i — foydalanuvchi o‘zi masshtab/surmagan bo‘lsa, ish maydoni o‘lchami o‘zgarganda sxema
  avtomatik sig‘diriladi; to‘liq ekran va burilishda har doim qayta sig‘diriladi.

## Sahifa (`mashq.html`, `mashq.js`, `lab.css`)
- Holat xabari (toast) 5 s (ogohlantirish/xato 9 s) dan so‘ng yashirinadi, bosilsa — darhol.
- Masshtab tugmalari (+ / − / sig‘dirish) ish maydoni ustida o‘ng yuqorida (`#zoom-suz`, faqat 2D).
- Asboblar paneli guruhlari: `.tb-tahrir`, `.tb-rejim`, `.tb-stat`, `.tb-amal`. Tor ekran va to‘liq ekranda kam ishlatiladigan
  tugmalar (`.tb-qoshimcha`: ball, yordam, joyni tiklash) «⋯» (`#tb-kop`) ortida.
- To‘liq ekran (`body.fs`) va yotiq telefon (`body.ixcham`, balandlik ≤ 520 px) — immersive: sarlavha va elementlar paneli
  yashirin, «‹» orqaga ikonkasi, sim ranglari faqat rang kvadrati. Kompyuterda to‘liq ekranda yon panel yopiladi, chiqishda qaytadi.
- iPhone zaxira rejimi haqida yo‘riqnoma (`h.fs_ios`) faqat bir marta (`energyvibe-lab-fs-yoriq`).
- Telefonda (≤ 700 px) yon panel — pastdan chiquvchi varaq (62 %), «×» bilan yopiladi.
- 3D tor ekranda avto sxemada darhol shitga yaqinlashadi (`v3d.fokus('__shit')`, view3d o‘zgarmagan).
- Yordam matni sensorli ekranda `data-i18n-t` muqobili (`y.1t`, `y.4t`, `y.5t`).

## Katalog
- Filtrlar `<details class="filtr-quti">` ichida: telefonda (≤ 640 px) yig‘ilgan, «Filtr» sarlavhasida faol filtrlar soni.
- Gamburger tugmasi oq mavzuda ko‘rinadi (oq chiziqlar).
