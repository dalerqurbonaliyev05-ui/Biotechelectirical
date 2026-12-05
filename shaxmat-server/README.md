# Energetika shaxmati — onlayn server (Telegram + Supabase)

Supabase loyihasi: `fpwzxmkgcmkhcnowpehz` (https://fpwzxmkgcmkhcnowpehz.supabase.co).

| Qism | Qayerda | Vazifa |
|---|---|---|
| Jadval `chess_rooms` | `supabase/migrations/0001_chess_rooms.sql` | Xonalar. RLS yoqilgan, siyosat yo'q — faqat Edge Function'lar (service role) o'qiydi/yozadi |
| `chess-api` | `supabase/functions/chess-api` | Mini App uchun API: create / join / get / move / resign / mine. `initData` tekshiriladi, har yurish dvigatel bilan tekshiriladi |
| `chess-bot` | `supabase/functions/chess-bot` | Telegram webhook: `/start KOD`, `/new`, `/oyin`, `/qoidalar` |
| Umumiy kod | `supabase/functions/_shared/shaxmat-core.js` | Dvigatel + xona + bot mantig'i. **Avtomatik yig'iladi:** `cd oyinlar-src && npm run build:server` |

Ikkala funksiya ham joylangan (`verify_jwt: false` — ular o'z autentifikatsiyasini qiladi: `initData` HMAC va webhook `secret_token`).

## Sizdan nima kerak (bir marta)

1. **Bot yarating.** Telegram'da [@BotFather](https://t.me/BotFather) → `/newbot` → nom va `...bot` bilan tugaydigan username bering.
   Token (`123456:ABC...`) va username'ni oling. **Tokenni hech kimga yubormang va chatga yozmang.**
2. **Supabase'da sirlarni kiriting** (Dashboard → Edge Functions → Secrets, yoki `supabase secrets set`):

   | Nom | Qiymat |
   |---|---|
   | `TG_BOT_TOKEN` | BotFather bergan token |
   | `TG_WEBHOOK_SECRET` | ixtiyoriy uzun tasodifiy qator (A–Z, a–z, 0–9, `_`, `-`; 1–256 belgi) |
   | `TG_BOT_USERNAME` | bot username, `@`siz |
   | `APP_URL` | `https://www.energyvibe.uz/oyinlar/energetika-shaxmati/` (standart shu) |
   | `ALLOWED_ORIGINS` | `https://www.energyvibe.uz,https://energyvibe.uz` (standart shu) |

3. **Webhook'ni ulang** (token va maxfiy qatorni o'zingiz qo'yasiz):

   ```bash
   curl "https://api.telegram.org/bot<TOKEN>/setWebhook" \
     --data-urlencode "url=https://fpwzxmkgcmkhcnowpehz.supabase.co/functions/v1/chess-bot" \
     --data-urlencode "secret_token=<TG_WEBHOOK_SECRET>" \
     --data-urlencode 'allowed_updates=["message"]'
   ```
4. **Saytga bot nomini bering.** `oyinlar-src` ni quriganda `NEXT_PUBLIC_TG_BOT=<username>` o'rnatiladi
   (yoki `oyinlar-src/lib/shaxmat/online/config.ts` dagi qiymat o'zgartiriladi), so'ng `npm run deploy`.
5. *(Ixtiyoriy)* BotFather → `/setmenubutton` → botni tanlang → URL: `APP_URL`, nom: «O'ynash». Yoki `/newapp` bilan Mini App yarating.
6. Sinash: botga `/start` yozing → «O'yinni ochish» → «Yangi o'yin → Onlayn → Yangi xona ochish» → havolani do'stingizga yuboring.

## Qayta joylash (kod o'zgarsa)

```bash
cd oyinlar-src && npm run build:server        # _shared/shaxmat-core.js ni yangilaydi
supabase functions deploy chess-api chess-bot --no-verify-jwt --project-ref fpwzxmkgcmkhcnowpehz
```

## Eslatmalar va cheklovlar

- Eski xonalarni tozalash: `select chess_cleanup_rooms();` (SQL) — davriy ishga tushirish uchun `pg_cron` ulash mumkin.
- Tezlik cheklovi (rate limit) yo'q: `initData` bilan tasdiqlangan foydalanuvchi ko'p so'rov yuborishi mumkin. Jiddiy yuklama bo'lsa, `chess-api` ga so'rov sanagich qo'shing.
- Xona kodi 6 belgi (≈10⁹ variant) — taxmin qilib bo'lmaydigan, lekin kod bilingan har qanday Telegram foydalanuvchisi bo'sh o'rinni egallay oladi.
- Mijoz hozircha **polling** ishlatadi (1.5–4 s); server Realtime Broadcast yuboradi (`chess-<KOD>` kanali, `room` hodisasi), uni mijozga ulash — kelgusi yaxshilash.
- Server CPU: har yurishda o'yin boshidan qayta o'ynaladi (40 yurishli o'yinda ~millisekundlar). Juda uzun o'yinlarda kuzating.
