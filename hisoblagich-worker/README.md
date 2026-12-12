# Hisoblagich anomaliyalari — server (Cloudflare, bepul tarif)

Sayt Vercel'da qoladi (statik). Server — **Cloudflare Worker + D1** (SQLite) + **Cron**. Supabase ishlatilmaydi.

| Manzil | Vazifa |
|---|---|
| `POST /api/ingest` | Hisoblagich o‘qishlarini qabul qiladi (API kalit bilan) |
| `POST /api/hm` | Kabinet: ro‘yxatdan o‘tish, kirish, hisoblagich, Telegramga ulash |
| `POST /api/telegram` | Telegram bot webhooki |
| Cron, har kuni 02:15 UTC | Eski ma’lumotni tozalash |

Kod: `src/index.js` (marshrut, CORS), `src/hm/` (mantiq), `src/d1-store.js` (baza), `src/crypto.js` (parol, token),
`migrations/` (jadvallar, hammasi `hm_` bilan). Dvigatel `hisoblagich/engine/` — brauzer demosi bilan umumiy.

## O‘rnatish (bir marta, o‘z kompyuteringizda)

Maxfiy kalitlarni kodga ham, chatga ham yozmang — faqat `wrangler secret put` orqali.

1. **Cloudflare hisobi** (bepul) — dash.cloudflare.com. Node.js 20+ o‘rnatilgan bo‘lsin.
2. Terminalda:
   ```
   cd hisoblagich-worker
   npm install
   npx wrangler login
   npx wrangler d1 create hisoblagich
   ```
   Chiqqan `database_id` ni `wrangler.toml` dagi `BU_YERGA_D1_ID` o‘rniga yozing (bu maxfiy emas).
3. Jadvallar: `npm run db:migrate`
4. **Bot.** Telegramda `@BotFather` → `/newbot`. Bot username’ini `wrangler.toml` dagi `TELEGRAM_BOT_USERNAME` ga (`@` siz) yozing.
5. Maxfiy qiymatlar (har biri so‘raydi, ekranga chiqmaydi):
   ```
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   ```
   `TELEGRAM_WEBHOOK_SECRET` — o‘zingiz o‘ylab topgan uzun tasodifiy satr (faqat `A–Z a–z 0–9 _ -`).
6. **Deploy:** `npm run deploy`. Oxirida `https://hisoblagich-api.<subdomen>.workers.dev` manzili chiqadi.
7. Saytga ulash: shu manzilni `hisoblagich/sozlama.js` dagi `HM_API` ga yozib, commit qiling (Vercel o‘zi yangilaydi).
8. **Webhook** (PowerShell; token va sirni o‘zingiz o‘zgaruvchiga bering):
   ```powershell
   Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$($env:TELEGRAM_BOT_TOKEN)/setWebhook" -Body @{ url = "https://hisoblagich-api.<subdomen>.workers.dev/api/telegram"; secret_token = $env:TELEGRAM_WEBHOOK_SECRET; allowed_updates = '["message","callback_query"]' }
   ```

Oddiy sozlamalar `wrangler.toml` dagi `[vars]` da:

| Nomi | Ma’nosi |
|---|---|
| `HM_ALLOWED_ORIGINS` | Kabinetga qaysi saytdan murojaat mumkin (CORS). Vercel preview manzillari bu ro‘yxatda yo‘q |
| `HM_REGISTRATION` | `open` — ro‘yxatdan o‘tish ochiq |
| `HM_MAX_METERS` / `HM_MAX_METERS_PER_OWNER` | Jami va bitta hisobdagi hisoblagich chegarasi |
| `HM_EVAL_GAP_S` | Tahlillar orasidagi eng kam vaqt, soniya |

## Ro'yxatdan o'tish: sayt yoki Telegram

- **Sayt:** `/hisoblagich/kabinet/` — login, parol, telefon; keyin “Telegramga ulash” (raqam botda tekshiriladi).
- **Telegram:** botga `/royxat` (yoki `t.me/<bot>?start=royxat`) → rozilik → “Telefon raqamni ulashish”.
  Hisob login'i `tg<Telegram id>`, parol yo'q; hisoblagich va API kalit shu chatda beriladi.
- Bot buyruqlari: `/kabinet` — saytga parolsiz kirish havolasi (10 daqiqa, bir marta), `/kalit` — yangi API kalit
  (eskisi darhol ishlamaydi), `/holat`, `/qurilmalar`, `/hisobot`, `/elektrik`, `/sokin`, `/stop`.
- **Qurilmalarni o'rgatish:** `/organish` — "hammasini o'chiring" → turini tanlash → yoqish → "Bu X mi?"; tasdiqlansa
  qurilma o'lchangan quvvati bilan ro'yxatga yoziladi (shu tur qayta o'rgatilsa — yangilanadi). `/qoshish` — bitta yangi
  qurilma. Holat bazada emas, tugmalar ma'lumotida (`lr:*`). Ro'yxatda yo'q, 7 kunda ≥ 3 marta takrorlangan bir xil
  quvvatli yuk uchun bot bir marta "Yangi qurilma ulandimi?" deb so'raydi (`engine_state.askedNew`).
- Saytdagi tugma uchun bot username'ini `hisoblagich/sozlama.js` dagi `HM_BOT` ga yozing.

## Do‘kon: buyurtmalar Google Sheets’ga

Sayt: `/hisoblagich/dokon/` (mahsulotlar, «Buyurtma berish» formasi: ism, telefon, ixtiyoriy Telegram va email).
Admin panel: `/hisoblagich/dokon/admin/` — kabinet login/paroli bilan, faqat `HM_ADMINS` dagi loginlar uchun.
Boshida 3 ta **sinov mahsuloti** bor (narx va rasm admin panelda almashtiriladi yoki o‘chiriladi).

1. `wrangler.toml` → `HM_ADMINS = "sizning-login"` (kabinetda ro‘yxatdan o‘tgan login).
2. Google Drive’da yangi Google Sheets jadval → Kengaytmalar → Apps Script → `tools/google-sheets.gs` ni joylang.
3. Apps Script: Loyiha sozlamalari → Skript xususiyatlari → `SECRET` = uzun tasodifiy satr.
4. Joylashtirish → Veb-ilova («Men» nomidan, «Hamma» uchun) → `/exec` manzilini oling.
5. `npx wrangler secret put SHEETS_WEBHOOK_URL` (manzil) va `npx wrangler secret put SHEETS_SECRET` (3-banddagi satr).
6. `npx wrangler d1 migrations apply hisoblagich --remote` (yangi `0002_dokon.sql`) va `npm run deploy`.

Har buyurtma avval D1 ga yoziladi, so‘ng Sheets’ga yuboriladi (javob kutilmaydi). Sheets ishlamasa buyurtma yo‘qolmaydi:
admin panelda «Sheets» ustunida xato ko‘rinadi. Jadvalni Excel’ga: Fayl → Yuklab olish → .xlsx.
Bazadagi zaxira nusxa 180 kundan keyin Cron bilan o‘chiriladi. Bir IP dan soatiga 5 ta, jami kuniga 200 ta buyurtma.

## Bepul tarif chegarasi

D1 bepul: kuniga 100 000 qator yozish, 5 mln qator o‘qish, 5 GB. Shuning uchun o‘qishlar 5 daqiqalik bo‘laklarga,
hodisalar va soatlik yig‘indilar kunlik hujjatlarga jamlanadi.

Sinovdagi o‘lchov (5 soniyalik hisoblagich, 1 daqiqada bir yuborish, 5 daqiqada bir tahlil): bitta hisoblagich
sutkasiga ≈ 2 300 qator yozadi va ≈ 13 400 qator o‘qiydi. Ya’ni bepul tarif **taxminan 40 ta hisoblagich**ga yetadi.
Ko‘proq kerak bo‘lsa: yuborishni 5 daqiqada bir qilish yoki Workers Paid ($5/oy, 50 mln yozish).

## O‘qish yuborish

```
POST <server>/api/ingest
Authorization: Bearer <API kalit>

[{"ts":"2026-12-08T09:00:00Z","p_w":350,"v_v":221}]
```

- Maydonlar: `ts` (vaqt zonasi bilan), `p_w` majburiy; `v_v`, `i_a`, `f_hz`, `deviceId` ixtiyoriy.
- Bitta so‘rovda 500 tagacha; bir daqiqada 60 tagacha so‘rov.
- Takroriy `ts` zarar qilmaydi; kechikkan va tartibsiz o‘qishlar qabul qilinadi.

CSV fayldan: `node hisoblagich-worker/tools/csv-yubor.mjs fayl.csv --url <server>/api/ingest` (kalit `HM_API_KEY` dan).

## Sinov

```
cd tests/hisoblagich && npm install && npm test        # baza qatlami node:sqlite ustida D1 o‘rnida
cd hisoblagich-worker && npm install && npm run check  # wrangler dry-run: yig‘ilishini tekshiradi
```

## Cheklovlar

- Haqiqiy Cloudflare, Telegram va hisoblagich bilan hali sinalmagan.
- Tahlil o‘qish kelganda ishlaydi (kamida `HM_EVAL_GAP_S` oraliq bilan); ma’lumot to‘xtasa tahlil ham to‘xtaydi.
- Parolni tiklash, kunlik hisobot xabari va QR kod yo‘q.

## Yangilash: qurilma pasporti (`0003_pasport.sql`)

`hm_devices` ga `model` va `rated_pf` ustunlari qo‘shildi (kabinetdagi «Pasport (ixtiyoriy)»). Yangi Worker kodidan **oldin**
migratsiyani qo‘llang: `npx wrangler d1 migrations apply hisoblagich --remote` yoki D1 Console’da fayldagi ikki
`ALTER TABLE` qatorini bajaring. Ulanish turi (1 / 3 faza) sozlanmaydi: L1–L3 o‘qishlaridan avtomatik aniqlanib,
kabinetda ko‘rsatiladi.
