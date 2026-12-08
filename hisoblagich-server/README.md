# Hisoblagich anomaliyalari — server qismi

Sayt statik; server qismi shu repo ichidagi Vercel funksiyalari (`/api`) va Supabase bazasi.

| Manzil | Vazifa |
|---|---|
| `POST /api/ingest` | Hisoblagich o‘qishlarini qabul qiladi (API kalit bilan) |
| `POST /api/hm` | Kabinet: ro‘yxatdan o‘tish, kirish, hisoblagich, Telegramga ulash |
| `POST /api/telegram` | Telegram bot webhooki |
| `/hisoblagich/kabinet/` | Kabinet sahifasi |

Kod: `api/` (marshrutlar), `api/_hm/` (mantiq), `hisoblagich/engine/` va `hisoblagich/alerts/` (brauzer demosi bilan umumiy), `supabase/migrations/` (baza).

## O‘rnatish

Maxfiy kalitlarni kodga ham, chatga ham yozmang — faqat Vercel sozlamalariga.

1. **Bot.** Telegramda `@BotFather` → `/newbot`. Token va bot username’ini saqlab oling.
2. **Baza.** Supabase loyihasining SQL Editor’ida tartib bilan ishga tushiring: `0001_hm_schema.sql`, `0002_hm_functions.sql`, `0003_hm_cron.sql`. Barcha jadvallar `hm_` bilan boshlanadi. Ular bir marta qo‘llanadi.
3. **Vercel → Settings → Environment Variables** (ro‘yxat: `.env.example`):

| Nomi | Qiymati |
|---|---|
| `TELEGRAM_BOT_TOKEN` | BotFather bergan token |
| `TELEGRAM_WEBHOOK_SECRET` | O‘zingiz o‘ylab topgan uzun tasodifiy satr (faqat `A–Z a–z 0–9 _ -`) |
| `TELEGRAM_BOT_USERNAME` | Bot username’i, `@` siz |
| `HM_SUPABASE_URL` | Supabase loyiha manzili |
| `HM_SUPABASE_SERVICE_ROLE_KEY` | Maxfiy (secret / service_role) kalit — brauzerga hech qachon berilmaydi |
| `HM_REGISTRATION` | Ro‘yxatdan o‘tish ochiq bo‘lsin desangiz `open` |
| `HM_MAX_METERS` | Jami hisoblagichlar chegarasi (standart 5) |
| `HM_MAX_METERS_PER_OWNER` | Bitta hisobdagi chegara (standart 1) |
| `HM_EVAL_GAP_S` | Tahlillar orasidagi eng kam vaqt, soniya (standart 300) |

4. **Deploy** qiling (o‘zgaruvchilar yangi deploy’dan keyin kuchga kiradi).
5. **Webhookni ulang** — o‘z kompyuteringizda, PowerShell’da. Avval ikki o‘zgaruvchini o‘zingiz bering, keyin:

```powershell
Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$($env:TELEGRAM_BOT_TOKEN)/setWebhook" -Body @{ url = "https://energyvibe.uz/api/telegram"; secret_token = $env:TELEGRAM_WEBHOOK_SECRET; allowed_updates = '["message","callback_query"]' }
```

Sayt `www.` manziliga yo‘naltirilsa, `url` ga yakuniy manzilni yozing: Telegram yo‘naltirishga ergashmaydi.

## O‘qish yuborish

```
POST /api/ingest
Authorization: Bearer <API kalit>

[{"ts":"2026-12-08T09:00:00Z","p_w":350,"v_v":221}]
```

- Maydonlar: `ts` (vaqt zonasi bilan), `p_w` majburiy; `v_v`, `i_a`, `f_hz`, `deviceId` ixtiyoriy.
- Bitta so‘rovda 500 tagacha; bir daqiqada 60 tagacha so‘rov.
- Takroriy `ts` zarar qilmaydi; kechikkan va tartibsiz o‘qishlar qabul qilinadi.
- Yaroqsiz o‘qishlar javobdagi `rejected` ro‘yxatida sababi bilan qaytadi.

CSV fayldan yuborish (kalit `HM_API_KEY` muhit o‘zgaruvchisidan):

```
node hisoblagich-server/tools/csv-yubor.mjs fayl.csv --url https://energyvibe.uz/api/ingest
```

Umumiy tavsif, ma’lumot formati va keyingi qadamlar: [docs/ANOMALIYA.md](../docs/ANOMALIYA.md).

## Sinov

```
cd tests/hisoblagich
npm install
npm test
```

Server testlari haqiqiy migratsiyalarni PGlite (kompyuterdagi Postgres) ga qo‘llaydi; Supabase va Telegram o‘rniga soxta qismlar ishlaydi.

## Cheklovlar

- Haqiqiy Supabase, Telegram va Vercel bilan hali sinalmagan.
- Tahlil o‘qish kelganda ishlaydi (kamida `HM_EVAL_GAP_S` oraliq bilan): xabar shu vaqtgacha kechikishi mumkin, ma’lumot to‘xtasa tahlil ham to‘xtaydi.
- 5 soniyalik hisoblagich bazada oyiga taxminan 47 MB egallaydi (hisob-kitob, o‘lchanmagan). Supabase bepul tarifida 500 MB va u loyihadagi boshqa jadvallar bilan umumiy.
- Parolni tiklash, kunlik hisobot xabari va QR kod yo‘q.
- Hozircha faqat Telegram. Boshqa kanal (SMS) uchun `send(recipient, message)` usuli bor yangi `Notifier` yoziladi (`api/_hm/telegram.mjs` namuna).
