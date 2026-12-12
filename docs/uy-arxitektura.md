# «Uy» — ko‘p xonali VR uy: audit va arxitektura (1-bosqich)

Maqsad: `energyvibe.uz/uy/` — zal (hub) va xonalar. Xonalarning bir qismi «sxema yig‘ish» xonasi: talaba zaldan
eshik orqali xonaga kiradi (VR yoki oddiy 3D), sxemani yig‘adi, tekshiradi va keyingi xonaga o‘tadi.
**Laboratoriya o‘zgarmaydi** (`docs/LAB_FROZEN.md`, `lab-v1` = `1133134`).

## Tuzilma (loyihaga mos ekvivalent)

Sayt statik: Vercel repo ildizini to‘g‘ridan-to‘g‘ri tarqatadi. Root'da `package.json`, `src/`, `public/` yo‘q.
Root'ga `package.json` yoki `public/` qo‘shish Vercel'ning build/chiqish papkasi aniqlashini o‘zgartirib, butun saytni
buzishi mumkin. Shuning uchun topshiriqdagi `src/uy/**` va `public/uy/**` o‘rniga bitta papka:

| Topshiriqda | Bu loyihada | Izoh |
|---|---|---|
| `src/uy/**` | `uy/src/**` | manba (ES modullar) |
| `src/uy/vendor/lab-v1/` | `uy/vendor/lab-v1/` | laboratoriya nusxasi (snapshot) |
| `public/uy/**` | `uy/` (`index.html`, `build/*.js`, `house.json`) | brauzerga beriladigan fayllar |
| `public/uy/schemes/` | `uy/schemes/` | sxema JSON nusxalari (faqat o‘qish) |
| marshrut `/uy` | `uy/index.html` + `vercel.json` da `/uy` → `/uy/` | `/laboratoriya` uslubida |
| `npm test` | `uy/tools/package.json` (`npm test`) + `.github/workflows/uy-test.yml` | root'da package.json yo‘q |
| skriptlar | `scripts/*.mjs` | |

## a) Laboratoriyadan nima kerak — fayllar xaritasi (lab-v1)

| Kerak | lab-v1 fayli | Nima uchun |
|---|---|---|
| Sxema yuklash, holat, ball | `engine/state.js` (`Lab`) | simlar, element holati, ball/xato/maslahat, hodisalar |
| Tekshirish | `engine/checker.js` | `tekshir()`, `togriSimlar()` |
| Simulyatsiya | `engine/simulator.js` | tarmoq, qisqa tutashuv, yuklamalar |
| Elementlar | `engine/elements/*` | qurilmalar (2D rasm — 3D yuzasi), klemmalar |
| 3D sahna | `engine/view3d.js`, `view3d-avto.js`, `birlash.js`, `render-sozlama.js`, `sifat.js`, `moslik.js` | xona shabloni, avto joylash, simlar, raycast |
| VR runtime | `engine/vr.js`, `vr-geometriya.js`, `vr-linza.js`, `vr-ekran.js`, `vr-matematika.js`, `nazar.js`, `uygoq.js`, `vr-konfig.js`, `vr-maslahat.js` | stereo, yostiq shakli, tiniqlik, kiritish (pult/klaviatura/nazar), snap, panel, chip-menyu, C maslahati |
| Matnlar | `engine/i18n.js`, `ranglar.js` | uz/ru/en |
| Kutubxonalar | `vendor/three/` (r160), `vendor/nosleep/` | |
| Uslublar | `lab.css` | `.v3d`, `.vr-*` (VR qatlami, menyu, belgilar) |
| Sxemalar | `schemes/*.json` (21 ta) | xonalar mazmuni |

Laboratoriya sahifasi (`mashq.js`) dan faqat g‘oya olinadi (VR amallari: topshiriq/tekshir/qayta) — kod uy'da yangidan yoziladi.

## b) Qayta ishlatish usuli

- **Laboratoriyadan import YO‘Q.** `uy/vendor/lab-v1/` — yuqoridagi fayllarning `lab-v1` dagi nusxasi
  (`engine/`, `vendor/three`, `vendor/nosleep`, `lab.css`). `README.md` da manba commit va har bir o‘zgartirilgan fayl.
- Nusxadagi o‘zgarishlar minimal va `UY-PATCH` izohi bilan belgilanadi; qolgan fayllar lab-v1 bilan bayt-bayt bir xil
  (`tests/uy/snapshot.test.mjs` tekshiradi).
- **Sxemalar:** `node scripts/sync-lab-schemes.mjs` — `git show lab-v1:laboratoriya/schemes/<id>.json` → `uy/schemes/`
  (faqat o‘qish nusxasi, qo‘lda tahrirlanmaydi). `--tekshir` rejimi va sinov nusxa lab-v1 bilan bir xilligini tekshiradi.
- **Yig‘ish:** `uy/tools/yig.mjs` (esbuild, target safari14.1, importmap yo‘q — laboratoriya bilan bir xil sabab):
  `uy/src/main.js` + nusxa + three → `uy/build/` (V2 dan: esbuild splitting — `main.js`, umumiy chunk, GSAP alohida chunk;
  i18n ham ichida — sahifada bitta nusxa). Manifest `uy/build/manifest.json`, eskirmaganini `tests/uy/yigish.test.mjs` tekshiradi.

## c) Nusxadagi laboratoriyaga xos joylar va umumlashtirish (faqat nusxada)

| Joy | Muammo | Nusxadagi yechim (`UY-PATCH`) |
|---|---|---|
| `state.js` `energyvibe-lab-natijalar`, `energyvibe-lab-qoralama-<id>` | uy laboratoriya natijalari/qoralamasini o‘qib-yozib yuborardi | kalitlar `uy:lab-natijalar`, `uy:qoralama:<id>` |
| `view3d.js` | eshik yo‘q; `yoqot()` sahna geometriya/material/teksturalarini bo‘shatmaydi | `eshiklar` opsiyasi (eshik mesh, `eshik:<id>` stansiyalari, bosish), to‘liq `yoqot()` (traverse + `forceContextLoss`) |
| `vr.js` | xonalar orasida o‘tishda to‘liq ekran/ekran uyg‘oqligi/sensor ruxsati qayta so‘ralardi (iOS'da foydalanuvchi bosishisiz ishlamaydi) | `kir({ otish })` / `chiq({ otish })` — holat yangi xonaga uzatiladi; eshikka nazar (dwell); menyuda boshqa amallar (`amallar.boshqa`) |
| `i18n.js` | uy matnlari yo‘q | `lugatQosh()` — uy kalitlarini qo‘shish |
| Marshrut `/laboratoriya/<id>`, sxema nomlari, koordinatalar | nusxa kodida sxemaga xos qattiq yozilgan joy yo‘q (VR qatlami lab'da allaqachon sxemadan mustaqil); sxema yo‘li uy'da `uy/schemes/` | o‘zgartirish kerak emas |

## d) Katalogdagi sxemalar (lab-v1)

Draw call — laboratoriya VR o‘lchovi, «past» daraja, ikki ko‘z jami (`docs/vr-barcha-sxemalar-hisobot.md`); xonada
2 ta eshik (+2 draw call/ko‘z) qo‘shiladi. Chegara: ≤ 300/ko‘z. Hammasi xona sifatida mos.

| id | guruh | qiyinlik | VR | draw call (past, jami) | xona sifatida |
|---|---|---|---|---|---|
| yoritish-01 | yoritish | 1 | bor | 167 | mos (qo‘lda xona) |
| yoritish-02 | yoritish | 1 | bor | 111 | mos |
| yoritish-03 | yoritish | 2 | bor | 157 | mos |
| yoritish-04 | yoritish | 4 | bor | 93 | mos |
| uy-shiti-01 | uy_shiti | 3 | bor | 168 | mos |
| uy-shiti-02 | uy_shiti | 3 | bor | 107 | mos |
| olchash-01 | olchash | 3 | bor | 192 | mos |
| motor-01 | motorlar | 2 | bor | 182 | mos |
| motor-02 | motorlar | 3 | bor | 207 | mos |
| motor-03 | motorlar | 3 | bor | 192 | mos |
| motor-05 | motorlar | 3 | bor | 192 | mos |
| motor-12 | motorlar | 3 | bor | 182 | mos |
| motor-04 | motorlar | 4 | bor | 197 | mos |
| motor-06 | motorlar | 4 | bor | 289 | mos |
| motor-08 | motorlar | 4 | bor | 429 | mos (eng og‘iri, ~215/ko‘z) |
| motor-10 | motorlar | 4 | bor | 235 | mos |
| motor-13 | motorlar | 4 | bor | 182 | mos |
| motor-07 | motorlar | 5 | bor | 299 | mos |
| motor-09 | motorlar | 5 | bor | 235 | mos |
| motor-11 | motorlar | 5 | bor | 245 | mos |
| avtomatika-01 | avtomatika | 4 | bor | 81 | mos |

Xonalar tartibi `house.json` da: guruhlar (yoritish → uy shiti → o‘lchash → motorlar → avtomatika), guruh ichida qiyinlik
bo‘yicha; har xona oldingisi tugaganda ochiladi.

## e) Xona turlari reestri

`uy/src/xona-turlari.js` — bitta obyekt, har tur o‘z ishini biladi:

```js
export const XONA_TURLARI = {
  hall:   { tekshir(xona, ctx) → xatolar[], sxema(xona, ctx) → sahna (soxta sxema: bo‘sh xona + eshiklar), tugash: null },
  scheme: { tekshir: «scheme» mavjudmi, sxema: uy/schemes/<id>.json (+ "vr" override), tugash: 'tekshiruv' (Lab.tekshir to‘g‘ri) },
};
```

Validatsiya (`uy/src/uy-reja.js`), xona yuklash (`RoomLoader`) va zal faqat reestr orqali ishlaydi: yangi tur
(masalan «nosozlik topish») = reestrga bitta yozuv + `house.json` da `"type"`. Boshqa joy o‘zgarmaydi.

## Asosiy modullar

| Modul | Vazifa |
|---|---|
| `uy/src/uy-reja.js` | `house.json` validatsiyasi (tuzilma + semantika: noma’lum sxema/tur, takroriy id, yetim eshik, siklik ochilish), ochilish mantig‘i |
| `uy/src/progress.js` | `ProgressStore` (get/set/reset) + `LocalStorageAdapter` (`uy:progress:v1`, versiya, buzuq qiymatda xavfsiz tiklash) |
| `uy/src/xona-yuklash.js` | `RoomLoader`: bir vaqtda bitta xona, chiqishda to‘liq tozalash, qorayish + yuklash belgisi, VR holatini uzatish |
| `uy/src/zal.js` | zal: eshiklar matni/holati, umumiy progress paneli |
| `uy/src/ovoz.js` | WebAudio ovozlar (eshik, xona tugadi, xato), yoqish/o‘chirish |
| `uy/src/main.js` | sahifa: house.json, progress, UI, VR tugmasi, yo‘riqnoma |
| `scripts/validate-house.mjs` | `house.json` ni sxemalar bilan tekshiradi (sinov va CI) |
| `scripts/sync-lab-schemes.mjs` | lab-v1 sxemalarini nusxalash / `--tekshir` |

## Xavflar

- Har xonada yangi WebGL kontekst: eski kontekst `forceContextLoss()` bilan bo‘shatiladi (iOS'da kontekstlar soni cheklangan).
  10 marta o‘tish sinovi (xotira, draw call, DOM) — avtomatik.
- VR da xona almashtirish foydalanuvchi bosishisiz bo‘ladi: to‘liq ekran va ekranni uyg‘oq tutish yopilmasdan uzatiladi;
  iOS sensor ruxsati sahifa sessiyasi uchun bir marta.
- Zalda 21 eshik: har biri bitta teksturali tekislik (21 draw call) — zal ≤ 150/ko‘z.
