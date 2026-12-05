# /uy QA audit — statik tahlil natijalari (§2)

Barcha buyruqlar `main` 315e170 da, kod o‘zgartirilmasdan yurgizildi. Belgi: **K** = KOD ORQALI ASOSLANDI, **T** = TAKRORLANDI.

| # | Tekshiruv | Natija |
|---|---|---|
| 1 | `npm run yig` / `uy/build` yangiligi | `tests/uy/yigish.test.mjs` o‘tadi (xesh mos) |
| 2 | ESLint (`tests/qa/static/eslint.config.mjs`, `uy/src scripts uy/tools uy/sw.js uy/vendor/lab-v1/engine`) | 1 xato / 2 ogohlantirish — hammasi muzlatilgan nusxa yoki zararsiz (o‘lik o‘zgaruvchi) |
| 3 | `tsc --checkJs` (strict emas) | Faqat DOM tur shovqini; real tur xatosi yo‘q |
| 4 | TODO / FIXME / `console.log` (`uy/src`, `uy/sw.js`) | **Yo‘q** |
| 5 | Tashqi CDN / `http(s)://` (`uy/src`, `index.html`, `sw.js`, `uy.css`) | **Yo‘q** (w3.org nomlar maydonidan tashqari) |
| 6 | GSAP faqat /uy da, dinamik import | `uy/src/animatsiya.js:9` `import('gsap')` → alohida chunk `chunk-YMMGXG22.js` (`gsap:true`, 69.5 KB). Bosh sayt (`script.js`, `index.html`) GSAP ga tegmaydi |
| 7 | /uy → bosh sayt oqishi | `uy/` dan `../script.js`/`../style.css` importi yo‘q; SW scope `/uy/` |
| 8 | `JSON.parse` try/catch | `progress.js:19`, `sozlamalar.js:43` — tryda. `progress.js:66` — o‘z ob’yektini klonlash (xavfsiz) |
| 9 | `innerHTML` + foydalanuvchi/localStorage qiymati | Bitta joy: `main.js:358` (`nat-statlar`) — **faqat sonlar** (`n.vaqtS`, `n.sxemalar`, `n.xatolar`, `n.yulduz`); sonlar `ProgressStore` tahlilidan o‘tadi → XSS yo‘q (K). Eslatma: `n.*` NaN bo‘lsa «NaN» ko‘rinadi |
| 10 | Versiyasiz kalitlar | `uy:sifat:v1`, `uy:progress:v1`, `uy:sozlama:v1` — versiyali. `uy:qoralama:*` (main.js:375) versiyasiz, lekin prefiks bilan tozalanadi |
| 11 | `localStorage` to‘g‘ridan-to‘g‘ri | `main.js` (sifat, yo‘riq, reset), `ovoz.js`, `progress.js:50`, `sozlamalar.js:37`. **`progress.js:50` va `sozlamalar.js:37` — `typeof localStorage` tryga o‘ralmagan** (QA-003, K; unit sim — T) |
| 12 | `Date.now()` / `performance.now()` | `progress.js` (sessiya vaqt), `Topshiriq` (`performance.now()`), `SessionManager` — soat sakrashi (qurilma sanasi o‘zgarsa) `faoliyat` kalitlariga ta’sir qilishi mumkin (GUMON, past) |
| 13 | dispose / listener / RAF / GSAP-kill juftligi | `addEventListener`: main.js 21, yurish.js 1, SessionManager 2, yurish-testi 4. `removeEventListener`: faqat **yurish.js 1, SessionManager 2** → `main.js` ning 21 ta tinglovchisi hech qachon olinmaydi (bitta sahifa umri uchun normal; xona almashganda yig‘ilmaydi — dinamik: e2e xotira grafigi) |
| 14 | `setInterval` / `clearInterval` | `main.js:496` — **clear yo‘q** (sahifa umri). `topshiriq.js:38/116`, `SessionManager.js:97/96,141` — juft |
| 15 | Global holat | `window.__uy`, `__v3d`, `__vr`, `__lab` (main.js:270,462) — production da ham ochiq (debug; xavf past, K). Singleton: `loader`, `progress`, `sozlama`, `sessiya` modul darajasida |
| 16 | Yo‘q DOM elementlar | `$('id')` yordamchisi null tekshirmaydi (`main.js`) — HTML dagi id o‘zgarsa darhol TypeError (K, past) |
| 17 | Foydalanilmagan eksportlar | **Tekshirilmadi** (vosita yo‘q; ESLint `no-unused-vars` faqat modul ichidagi o‘zgaruvchilarni ko‘radi) |

Chiqish: statik tahlilda **yangi BLOKER yo‘q**; topilganlar (11, 13, 14) hisobotda ID bilan.
