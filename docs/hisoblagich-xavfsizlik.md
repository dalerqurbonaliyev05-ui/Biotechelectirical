# Hisoblagich: xavfsizlik tekshiruvi (7-bosqich)

Sana: 2026-12-12. Qamrov: `hisoblagich-worker/` (Cloudflare Worker + D1), `hisoblagich/` sahifalari,
`hisoblagich-esp32/`, `hisoblagich-worker/tools/google-sheets.gs`.

## Natija qisqacha

| # | Mavzu | Holat |
|---|-------|-------|
| 1 | Saytda maxfiy kalit yo‘qligi (6-band) | ✅ Sahifalarda faqat ochiq server manzili. `loyiha.test.mjs` har sinovda `hisoblagich/` dagi barcha html/js/css’ni Telegram token, `database_id`, Apps Script manzili va uzun hex kalitga tekshiradi. Repo’da ham topilmadi (`git grep`). |
| 2 | Kalitlar qayerda | ✅ `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `SHEETS_WEBHOOK_URL`, `SHEETS_SECRET` — faqat `wrangler secret`. `wrangler.toml` da sir yo‘q. `.dev.vars`, ESP32 `src/sozlama.h` — `.gitignore` da. |
| 3 | Parol va API kalit | ✅ Parol PBKDF2 (100 000 iteratsiya), API kalit va bir martalik kodlar bazada faqat SHA-256 xesh. Kalit faqat bir marta ko‘rsatiladi. |
| 4 | SQL in’ektsiya | ✅ D1 so‘rovlarida faqat `?` bog‘lash; `IN (...)` uchun faqat `?` lar soni yasaladi. |
| 5 | XSS | ✅ Sahifalarda `innerHTML`/`eval` yo‘q — matn faqat `textContent` (`ui/dom.js`). |
| 6 | CORS | ✅ Brauzer so‘rovi faqat `HM_ALLOWED_ORIGINS` dagi saytdan; boshqasi 403. Telegram webhookiga CORS yo‘q. |
| 7 | IP soxtalashtirish | ✅ IP faqat `cf-connecting-ip` dan; `x-real-ip` qayta yoziladi (sinov bor). |
| 8 | Tezlik cheklovlari | ✅ Kirish 10/15 daq. (login), 30/15 daq. (IP); ingest 60/daq.; buyurtma 5/soat (IP), 200/kun (jami). |
| 9 | Telegram webhook | ✅ `X-Telegram-Bot-Api-Secret-Token` vaqt bo‘yicha xavfsiz solishtiriladi (`safeEqual`). |
| 10 | Admin panel | ✅ Huquq serverda (`HM_ADMINS`); kirmagan 401, admin bo‘lmagan 403 (unit va brauzer sinovi). |
| 11 | Mahsulot rasmi | ✅ Faqat WebP/JPEG/PNG (SVG yo‘q), ≤ 300 KB, `nosniff` bilan beriladi. |
| 12 | Google Sheets | ✅ Apps Script `SECRET` ni tekshiradi; `= + - @` bilan boshlangan matn formula bo‘lib qolmaydi. |
| 13 | Xato xabarlari | ✅ Ichki xato tafsiloti tashqariga chiqmaydi (`failure()`), logga faqat nom va xabar. |
| 14 | Shaxsiy ma’lumot | ✅ Telefon kabinetda yashirilgan; buyurtma zaxirasi 180 kundan keyin o‘chadi; xom o‘qishlar 30 kun. |

## Shu bosqichda tuzatildi

- **Sarlavhalar (vercel.json)**: `/hisoblagich/kabinet/` va `/hisoblagich/dokon/admin/` (sessiya tokeni bor sahifalar) uchun
  CSP (`script-src 'self'`, `connect-src 'self' https://*.workers.dev`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, `nosniff`, `noindex`, `no-cache`. `sozlama.js` — `no-cache` (server manzili yangilansa darhol).
  Brauzer sinovi shu sarlavhalar bilan ishlaydi — CSP sahifani buzmasligi tekshiriladi.
- **Mobil menyu** do‘kon, admin, loyiha va simulyatsiya sahifalarida ishlamas edi (`ui/menyu.js`).
- **Navigatsiya**: hisoblagich sahifalarida bir xil menyu (demo, qanday ishlaydi, simulyatsiya, do‘kon).

## Qolgan xavflar (ma’lum, qabul qilingan)

1. **Kunlik 200 buyurtma chegarasi** ataylab to‘ldirilsa, haqiqiy mijoz o‘sha kuni buyurtma bera olmaydi.
   Bu bepul D1 byudjetini himoya qiladi. Spam ko‘paysa — Cloudflare Turnstile (bepul) qo‘shish tavsiya etiladi.
2. **Worker’ni o‘z domeniga ulasangiz** (masalan `api.energyvibe.uz`), vercel.json CSP’dagi `connect-src` va `img-src` ga
   shu domenni qo‘shing, aks holda kabinet va admin serverga ulana olmaydi.
3. **Parolni tiklash yo‘q** — admin parolni unutsa, Cloudflare’da D1 orqali yangi hisob ochiladi.
4. **ESP32**: API kalit qurilma xotirasida ochiq turadi (qurilmaga jismoniy kirgan odam o‘qiy oladi). Kalit faqat shu
   hisoblagichga o‘qish yuborishga ruxsat beradi; o‘g‘irlansa kabinetda yoki botda `/kalit` bilan almashtiriladi.
5. Haqiqiy Cloudflare, Telegram va Google Sheets bilan hali sinalmagan — mahalliy D1 (wrangler) va soxta tashqi xizmatlar bilan sinalgan.

## Sinovlar

```
cd tests/hisoblagich && npm test                               # 91 ta: server, do‘kon, sahifa, simulyatsiya
NODE_PATH=$(npm root -g) node tests/hisoblagich/sahifalar.e2e.cjs  # 12 ta brauzer sinovi (Chromium)
```
