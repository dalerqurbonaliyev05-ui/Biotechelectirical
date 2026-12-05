# /uy QA audit — reja va boshlang‘ich holat (baseline)

> **Bosqich:** faqat NOSOZLIKLARNI TOPISH. Ishlab chiqarish kodi o‘zgartirilmadi (faqat `tests/qa/`, `docs/qa/` qo‘shildi).
> **Tarmoq:** `claude/epic-planck-uhyy79` (so‘ralgan `qa/uy-audit` o‘rniga — sessiya faqat shu tarmoqqa push qila oladi;
> asos: `main` 315e170 bilan bir xil commit). **Merge qilinmaydi.**

## 1. Repo tuzilmasi (qisqa)

| Yo‘l | Vazifa |
|---|---|
| `index.html`, `style.css`, `script.js` | Bosh sayt (uz/ru/en) |
| `laboratoriya/` | Lab (**muzlatilgan `lab-v1`**, commit 1133134) |
| `uy/` | VR uy: `index.html`, `uy.css`, `house.json`, `sw.js`, `manifest.webmanifest`, `src/`, `build/` (esbuild chiqishi), `vendor/lab-v1/` (lab nusxasi), `schemes/` (lab nusxasi), `tools/` (yig‘ish) |
| `uy/src/` | `main.js` (kirish), `uy-reja.js` (house.json validatsiya), `xona-yuklash.js` (RoomLoader), `zal.js`, `progress.js`, `sozlamalar.js`, `rooms/` (V2: RoomBuilder, layout, yurish, topshiriq), `markaz/`, `sessiya/` (V3 SessionManager), `ui/` (PanelRenderer, Modal, vidjetlar), `animatsiya.js` (GSAP) |
| `scripts/` | `check-lab-frozen`, `validate-house`, `sync-lab-schemes`, `house-ui` |
| `tests/uy`, `tests/laboratoriya` | Mavjud sinovlar (`node --test` + Playwright `*.e2e.cjs`) |
| **`tests/qa/`** | **Shu audit sinovlari (yangi)** |
| **`docs/qa/`** | **Shu audit hujjatlari (yangi)** |

/uy marshrutlari: `/uy/`, `/uy/yurish-testi`, `/uy/markaz-testi`, bosh sahifadagi karta.

## 2. lab-v1 va `/uy/vendor/lab-v1` farqi

`diff -rq laboratoriya/engine uy/vendor/lab-v1/engine`:
- Faqat farq qiladigan fayllar: `i18n.js`, `state.js`, `view3d.js`, `vr.js` (hammasi `UY-PATCH` izohli).
- Faqat labda bor: `sahifa.js`, `uch-kirish.js`, `uch.min.js(.json)`, `view2d.js` (uy ularni ishlatmaydi).
- Qolgan 40+ fayl bayt-bayt bir xil (`tests/uy/nusxa.test.mjs` tekshiradi).

## 3. Buyruqlar

| Maqsad | Buyruq |
|---|---|
| Bog‘liqliklar | `cd uy/tools && npm ci` |
| Yig‘ish | `cd uy/tools && npm run yig` |
| Mavjud sinovlar (CI) | `cd uy/tools && npm test` |
| lab muzlatish | `node scripts/check-lab-frozen.mjs` |
| Mavjud brauzer sinovlari | `NODE_PATH=$(npm root -g) node tests/uy/<markaz-v3\|uy-oqim\|uy-xonalar\|xona-xotira\|uy-sayqal\|uy-ikki-koz>.e2e.cjs` |
| **QA birlik sinovlari (ataylab yiqiladi)** | `cd tests/qa && npm run qa` |
| QA statik tahlil | `cd tests/qa && npm run qa:lint` / `npm run qa:tsc` |
| Lint / tsc | Loyihada **ESLint/TS sozlamasi yo‘q** — `tests/qa/static/` da faqat audit uchun vaqtinchalik config (global ESLint 10.1, TypeScript 6.0.2) |

## 4. Baseline (o‘zgarishsiz `main` 315e170)

| Tekshiruv | Natija |
|---|---|
| `npm ci` (uy/tools) | OK |
| `npm test` (uy/tools) | **227/227 o‘tdi**, lab-frozen OK |
| `node scripts/check-lab-frozen.mjs` | **OK — 18 yo‘l 1133134 bilan bir xil** (teg yo‘q, commit bo‘yicha tekshirildi) |
| Mavjud e2e (`markaz-v3`, `uy-oqim`) | exit 0 (153 s, 36 s) |
| Mavjud e2e (`uy-xonalar`, `uy-sayqal`, `uy-ikki-koz`) | audit hisobotida (§Baseline) |
| ESLint (custom config) | 1 xato / 2 ogohlantirish — hammasi zararsiz yoki muzlatilgan nusxada |
| `tsc --checkJs` | faqat shovqin (DOM turlari) — real xato topilmadi |
| Brauzer | Chromium (Playwright 1.63). **WebKit/Safari: mavjud emas, tekshirilmadi** |

> Eslatma: mavjud e2e sinovlar `docs/screens/**` dagi **kuzatiladigan** PNG fayllarni qayta yozadi. Audit paytida har yurgizishdan keyin `git checkout -- docs/screens` qilindi (commitga tushmaydi).

### /uy build hajmi (`uy/build/`)

| Fayl | Xom | gzip | Izoh |
|---|---|---|---|
| `chunk-2L5C5RQ5.js` | 1042.5 KB | 289 KB | umumiy (three.js + lab-v1 + uy) |
| `chunk-YMMGXG22.js` | 69.5 KB | 27 KB | **GSAP** (alohida chunk) |
| `main.js` | 68.0 KB | 25 KB | kirish |
| `yurish-testi.js` | 2.3 KB | 1.3 KB | sinov sahifasi |
| `chunk-PDZRZTDV.js` | 0.3 KB | 0.3 KB | — |

## 5. Hisobot belgilari

- **TAKRORLANDI** — sinov/skript bilan qayta hosil qilindi (nom hisobotda).
- **KOD ORQALI ASOSLANDI** — kodni o‘qib aniqlandi, ishga tushirib tasdiqlanmadi.
- **GUMON** — taxmin; qurilmada/qo‘shimcha ma’lumot bilan tekshirish kerak.
- Qurilmaga bog‘liq (telefon, VR ko‘zoynak, haqiqiy gyro/FPS, iOS Safari) — «QURILMADA TEKSHIRILADI» ro‘yxatiga.
- Linza qiymatlari (f=45, R=20, k1=0.34) — taxminiy; xato hisoblanmaydi.

## 6. Bosqichlar (har biri alohida commit)

1. **Reja + baseline** (shu fayl)
2. Statik tahlil natijalari (`docs/qa/uy-audit-static.md`)
3. Birlik sinovlari (`tests/qa/*.test.mjs`)
4. Playwright (`tests/qa/e2e/`)
5. Qurilma o‘lchamlari sinovlari
6. Sessiya / kirish qulayligi sinovlari
7. Hisobot (`docs/qa/uy-audit-hisobot.md`)
