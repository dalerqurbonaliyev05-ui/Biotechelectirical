# Energetika shaxmati — onlayn server (Telegram + Supabase)

Supabase loyihasi: `fpwzxmkgcmkhcnowpehz` (https://fpwzxmkgcmkhcnowpehz.supabase.co).

| Qism | Qayerda | Vazifa |
|---|---|---|
| Jadval `chess_rooms` | `supabase/migrations/0001_chess_rooms.sql` | Xonalar. RLS yoqilgan, siyosat yo'q — faqat Edge Function'lar (service role) o'qiydi/yozadi |
| Reyting, soat, durang | `supabase/migrations/0002_chess_rating.sql` | `chess_players` jadvali; xonaga `clock`, `draw`, `abandoned`, `rated`, `rating_change`, `seen_w/b`; `chess_apply_rating` (reytingni bir marta yozadi) |
| Xavfsizlik tuzatishi | `supabase/migrations/0003_chess_rating_search_path.sql` | `chess_rating_delta` uchun qat'iy `search_path` |
| `chess-api` | `supabase/functions/chess-api` | Mini App uchun API: create / join / get / move / resign / offer-draw / accept-draw / decline-draw / mine / profile / leaderboard. `initData` tekshiriladi, har yurish dvigatel bilan tekshiriladi, soat har so'rovda hisoblanadi |
| `chess-bot` | `supabase/functions/chess-bot` | Telegram webhook: `/start KOD`, `/new`, `/oyin`, `/reyting`, `/qoidalar` |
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
5. *(Ixtiyoriy)* BotFather → `/setcommands` → `new - Do'st bilan o'yin`, `reyting - Reyting va top-10`, `oyin - O'yinni ochish`,
   `qoidalar - Qisqa qoidalar`. BotFather → `/setmenubutton` → botni tanlang → URL: `APP_URL`, nom: «O'ynash». Yoki `/newapp` bilan Mini App yarating.
6. Sinash: botga `/start` yozing → «O'yinni ochish» → «Yangi o'yin → Onlayn → Yangi xona ochish» → havolani do'stingizga yuboring.

## Qayta joylash (kod o'zgarsa)

```bash
cd oyinlar-src && npm run build:server        # _shared/shaxmat-core.js ni yangilaydi
supabase functions deploy chess-api chess-bot --no-verify-jwt --project-ref fpwzxmkgcmkhcnowpehz
```

Reyting qoidasini o'zgartirsangiz — `oyinlar-src/lib/shaxmat/online/rating.ts` (`RATING`) va bazadagi `chess_rating_delta`
funksiyasini birga yangilang (yangi migratsiya bilan).

## Eslatmalar va cheklovlar

- Eski xonalarni tozalash: `select chess_cleanup_rooms();` (SQL) — davriy ishga tushirish uchun `pg_cron` ulash mumkin.
- Tezlik cheklovi (rate limit) yo'q: `initData` bilan tasdiqlangan foydalanuvchi ko'p so'rov yuborishi mumkin. Jiddiy yuklama bo'lsa, `chess-api` ga so'rov sanagich qo'shing.
- Xona kodi 6 belgi (≈10⁹ variant) — taxmin qilib bo'lmaydigan, lekin kod bilingan har qanday Telegram foydalanuvchisi bo'sh o'rinni egallay oladi.
- Mijoz hozircha **polling** ishlatadi (1.5–4 s); server Realtime Broadcast yuboradi (`chess-<KOD>` kanali, `room` hodisasi), uni mijozga ulash — kelgusi yaxshilash.
- Soat serverda hisoblanadi: vaqt tugashi xonaga keyingi so'rov kelganda yoziladi (raqib so'rab turadi; ikkalasi ham chiqib ketsa —
  ulardan biri ilovani ochganda `profile` so'rovi yakunlaydi). «Chiqib ketgan» = vaqt tugaganda 45 s dan beri ilova ochiq (ko'rinadigan) holda so'rov yubormagan; yig'ilgan (yashirin) ilova va `profile` so'rovi «ilovada» belgisini qo'ymaydi. Juftlik limitiga 4 yurishdan oldin tugagan (reytingsiz) o'yinlar kirmaydi.
- Server CPU: har yurishda o'yin boshidan qayta o'ynaladi (40 yurishli o'yinda ~millisekundlar). Juda uzun o'yinlarda kuzating.
