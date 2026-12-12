# EnergyVibe (energyvibe.uz) — loyiha qoidalari

Statik sayt (HTML/CSS/JS, bundler yo‘q), Vercel'da joylashgan. Bosh sahifa: `index.html`, `style.css`, `script.js`
(menyu va uz/ru/en tarjimalari `script.js` dagi `I18N` obyektida, til kaliti `energyvibe-lang`).

## Laboratoriya bo‘limi (`/laboratoriya/`)

- Sahifalar: `/laboratoriya/` — bo‘lim bosh sahifasi (simulyatorga kirish tugmalari), `/laboratoriya/simulyator/` — sxemalar
  katalogi (yo‘nalish/daraja/rejim filtrlari, oq mavzu), `/laboratoriya/<id>` — mashq.
- Klemma yorliqlari o‘quvchiga tushunarli bo‘lsin: NO / NC / COM, kirish L1–L3, chiqish T1–T3, A1/A2 (raqamlar faqat izohda).
- Kod: `laboratoriya/` papkasi. Dvigatel `laboratoriya/engine/`, sxemalar `laboratoriya/schemes/*.json`,
  qo‘llanma `laboratoriya/docs/sxema-qoshish.md`.
- Har bir sxema = bitta JSON fayl + `schemes/royxat.json` dagi id. Sxema uchun alohida sahifa kodi yozilmaydi.
- three.js loyiha ichida: `laboratoriya/vendor/three/` (0.160.0). **importmap ishlatilmaydi** (iOS 15 Safari/Chrome uni qo‘llamaydi):
  3D/VR kodi (`engine/uch-kirish.js` → `view3d.js`, `vr.js` va ularning importlari) three bilan birga esbuild orqali
  `engine/uch.min.js` ga yig‘iladi (target safari14.1). Sayt build'siz deploy qilinadi — yig‘ilgan fayl commit qilinadi.
  **3D/VR kodini o‘zgartirsangiz:** `cd laboratoriya/tools && npm ci && npm run yig` va natijani commit qiling
  (`tests/laboratoriya/yigish.test.mjs` yig‘ilgan fayl eskirmaganini tekshiradi). `i18n.js`, `ranglar.js`, `elements/*` yig‘ilmaydi.
- Sinovlar: `node --test tests/laboratoriya/*.test.mjs`. Brauzer sinovi (iOS 15 simulyatsiyasi, Playwright):
  `NODE_PATH=$(npm root -g) node tests/laboratoriya/ios15.e2e.cjs`; VR ekrani (iPhone 7 667×375 / 667×260, menyu, yo‘riqnoma):
  `NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-ekran.e2e.cjs`; VR tiniqligi (4 stansiya skrinshoti + renderer.info):
  `NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-tiniqlik.e2e.cjs [papka] [teg]`.
- Render sifati (`engine/sifat.js`, `engine/render-sozlama.js`): barcha darajalarda MSAA, pixelRatio moslashuvchan (1–2,
  kadr vaqtiga qarab), soya statik (bir marta chiziladi). Postprocessing (FXAA/SMAA/composer) qo‘shilmaydi — iPhone 7 uchun qimmat.
  `?quality=` / `?pr=` qo‘lda berilsa moslashuv o‘chadi; `?exp=` — exposure A/B; `?vrfov=` — VR FOV (standart 75).
- VR stereo geometriyasi (Shinecon SC-G12 kabi ko‘zoynak): `engine/vr-geometriya.js` (sof, f/R/k1 konstantalari BITTA joyda;
  `/vr-test.html` sinov sahifasi ham shu modulni ishlatadi), `engine/vr-linza.js` (linza o‘qidagi principal point, parallel
  ko‘z kameralari, buzilish RT pass'i). Standart: `?vr_center=lens&vr_stereo=auto&vr_k1=0.34&vr_mask=1&vr_dark=1`.
  Eski xulq: `?vr_center=half&vr_stereo=1&vr_k1=0&vr_mask=0&vr_dark=0`. Boshqa: `vr_f`, `vr_r`, `vr_ca`, `vr_fps=0`.
  Sozlamalar localStorage: `vr.diag`, `vr.ipd`, `vr.stereo`.
  Shakl: `?vr_shape=pillow` (standart — har ko‘z butun yarim ekran, nosimmetrik frustum [−So, Si]×[−Sy, Sy], burchaklari qora;
  `?vr_fill=0.70..1.00`, standart 0.95) yoki `circle` (eski R doirasi). FPS < 30: vr_res → fill 0.9 → buzilish o‘chadi.
  Tiniqlik: VR da canvas qurilma dpr'ida, RT = ⌈2·S·ppm·dpr·vr_res⌉ (`?vr_res=0.5..1.5`; FPS < 30 ≥ 2 s — 0.85 qadam, eng kami 0.75,
  so‘ng buzilish o‘chadi). VR standart darajasi `orta`. Menyu (linza rejimi): chiplar standart yashirin, pastda «MENYU» belgisi
  (0.8 s qarash yoki pastga ≤ −30° 0.6 s); sim ulashda ochilmaydi; HUD stansiya ishchi hududi bilan kesishmaydi (?debug=1 — ramkalar). Brauzer sinovi: `NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-stereo.e2e.cjs`.
- PWA faqat `/laboratoriya/` uchun: `laboratoriya/manifest.webmanifest`, ikonkalar `laboratoriya/ikonka/` (sayt logotipidan). Service worker yo‘q.

### QAT’IY QOIDA: yangi sxema faqat egasining aniq buyrug‘i bilan

**Yangi sxema, modul yoki "Tez orada" kartochkasi FAQAT sayt egasi aniq «qo‘sh» deb buyruq berganda qo‘shiladi.**
O‘z tashabbusi bilan, "namuna uchun" yoki boshqa vazifa bilan birga sxema qo‘shilmaydi.
Hozir katalogdagi sxemalar (egasi «qo‘sh» deb buyurgan): `yoritish-01..04`, `uy-shiti-01..02`, `motor-01..13`,
`avtomatika-01`, `olchash-01` — jami 21 ta. Hammasi 2D va 3D: `yoritish-01` — qo‘lda sozlangan 3D xona (`sahna3d`),
qolganlari — avtomatik 3D (`engine/view3d-avto.js`). Ro‘yxat: `laboratoriya/schemes/royxat.json`.
Barcha 21 sxemada VR rejimi bor (`rejimlar` da `"vr"`; `engine/vr.js`, `?rejim=vr`) — telefon + VR ko‘zoynak, reja: `docs/vr-reja.md`,
audit/hisobot: `docs/vr-barcha-sxemalar-audit.md`, `docs/vr-barcha-sxemalar-hisobot.md`.
VR qatlami sxemadan mustaqil: stansiyalar, nomlar, boshlang‘ich nuqta, o‘zaro ta’sir turlari (`OZARO`), yopishish radiusi —
`engine/vr-konfig.js` (sxemadan avtomatik; ixtiyoriy `"vr"` bloki faqat qo‘lda tuzatish), C maslahati va panel qadamlari —
`engine/vr-maslahat.js`. `vr.js` ga sxema nomi/koordinatasi yozilmaydi. Katta avto shit (> 0.45 m) VR da «Shit 1, 2…» zonalariga
bo‘linadi (`view3d.js shitZonalarHisob`). Sinovlar: `node --test` (`vr-runtime.test.mjs`) va
`NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-sxemalar.e2e.cjs [--quality=past] [id …]` (har sxema: VR, stansiyalar, draw call,
nazar bilan sim, to‘g‘ri javob, qisqa tutashuv), `katalog-vr.e2e.cjs` (katalogdagi VR tugmasi).

### Laboratoriya: `lab-v1` muzlatishi olib tashlandi — `lab-v2`

2026-12-13 egasi laboratoriyani muzlatishdan chiqardi (qulaylik tuzatishlari, `docs/LAB_FROZEN.md`). `node scripts/check-lab-frozen.mjs`
endi faqat eski trenajorlarni tekshiradi. «Uy» bo‘limi `lab-v1` nusxasida qoladi (laboratoriyadan import qilmaydi).
Mashq sahifasi qulayligi (telefon/to‘liq ekran): `docs/lab-qulaylik.md`.

## «Uy» bo‘limi (`/uy/`)

- Ko‘p xonali VR uy: zal (hub) va xonalar; hozir 21 sxema xonasi (har biri laboratoriya sxemasi). Hujjatlar:
  `docs/uy-arxitektura.md`, `docs/uy-hisobot.md`.
- Hamma narsa `uy/` papkasida (root'da `package.json`/`public/` yo‘q — Vercel statik ildizni beradi):
  `uy/index.html`, `uy/uy.css`, manba `uy/src/`, yig‘ilgan `uy/build/` (esbuild splitting: `main.js`, `yurish-testi.js`, umumiy
  chunk, GSAP — alohida chunk; `manifest.json`), reja `uy/house.json` (+ `house.schema.json`), sxemalar `uy/schemes/`
  (lab-v1 nusxasi, `node scripts/sync-lab-schemes.mjs` — qo‘lda tahrirlanmaydi).
- V2 xonalar (`docs/uy-xonalar-v2.md`): `uy/src/rooms/` — RoomBuilder (protsedura geometriya, atlas), layoutlar
  (`rooms/layouts/*.json`: lab-standard, lab-sharq, lab-ixcham), shit sxemadan avtomatik (×1.6), S1–S5 grafi va GSAP glide
  (`yurish.js`), «Vazifa» paneli (`topshiriq.js`); xonalar `lab-1…lab-21` (qiyinlik tartibida). Qurilmalar hajmli — `rooms/real-qurilma.js`
  (`o.realModel`; `?real=0` — eski 2D naqsh). GSAP faqat `uy/src` dan
  (`animatsiya.js`, bitta render sikli). Sinov sahifasi `/uy/yurish-testi`.
- V3 VR markaz (`docs/uy-markaz-v3.md`): VR ichida DOM yo‘q — panellar `uy/src/ui/` (PanelRenderer, vidjetlar, Modal);
  markaz `uy/src/markaz/` (zal — `type: markaz`); bitta uzluksiz sessiya `uy/src/sessiya/` (kirish, ruxsatlar, sanoq,
  pauza, chiqish); bitta umumiy renderer (View3D `o.renderer`). Kartalar — `house.json` `ui` bloki, faqat
  `node scripts/house-ui.mjs` yozadi (sxema nomidan; `--tekshir`). PWA faqat `/uy/` (`uy/manifest.webmanifest`, `uy/sw.js`).
  Kompyuterda sinash: `/uy/markaz-testi` (sichqoncha = qarash, split-screen).
- **Laboratoriyadan import qilinmaydi.** Kod `uy/vendor/lab-v1/` nusxasidan; nusxadagi o‘zgarishlar `UY-PATCH` izohli va
  `uy/vendor/lab-v1/nusxa.json` da ro‘yxatda (qolganlari lab-v1 bilan bayt-bayt bir xil — `tests/uy/nusxa.test.mjs`).
- Yangi xona = `uy/house.json` ga bitta yozuv; yangi xona turi = `uy/src/xona-turlari.js` reestriga bitta yozuv.
  Tekshiruv: `node scripts/validate-house.mjs`.
- Kodni o‘zgartirsangiz: `cd uy/tools && npm ci && npm run yig` va natijani commit qiling. Sinovlar: `cd uy/tools && npm test`
  (lab-frozen + house + sxemalar + house-ui + `node --test` lab va uy), CI `.github/workflows/uy-test.yml`. Brauzer:
  `NODE_PATH=$(npm root -g) node tests/uy/<markaz-v3|uy-oqim|uy-xonalar|xona-xotira|uy-sayqal|uy-ikki-koz>.e2e.cjs`
  (`markaz-v3` — bitta sessiya oqimi, skrinshotlar `docs/screens/markaz/`, `docs/screens/xona-lab-1/`)
  (`uy-ikki-koz` — ikki ko‘z piksellari va HUD bir xilligi; `UY_VP=667x260` — brauzer paneli ko‘rinadigan holat).
- Progress: `localStorage` `uy:progress:v1` (`uy/src/progress.js`, adapter almashtiriladi); lab Lab'i `uy:*` kalitlarida.

### Boshqa qoidalar

- "Vositalar" bo‘limidagi eski trenajorlarga (`shit-montaji/`, `avtomat-yigish/`, `uy-elektr-shiti/` va h.k.)
  tegilmaydi, ular laboratoriyaga ko‘chirilmaydi — egasi alohida so‘ramaguncha.
- Laboratoriya ustidagi ish `laboratoriya` branch'ida olib boriladi, `main`'ga merge qilinmaydi
  (egasi Vercel preview'da tekshirib, o‘zi qaror qiladi).
