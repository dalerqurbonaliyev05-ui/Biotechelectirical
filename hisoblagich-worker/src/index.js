// Hisoblagich anomaliyalari — Cloudflare Worker (bepul tarif).
//   POST /api/ingest   — hisoblagich o'qishlari (API kalit bilan)
//   POST /api/hm       — kabinet: ro'yxatdan o'tish, kirish, hisoblagichlar, Telegramga ulash
//   POST /api/telegram — Telegram bot webhooki
//   POST /api/ulash    — ESP32 sozlash sahifasi: botdagi 6 xonali kod → doimiy API kalit
//   POST /api/dokon    — do'kon: mahsulotlar, buyurtma (→ Google Sheets), admin amallari
//   GET  /api/dokon/rasm/<id> — mahsulot rasmi
//   Cron (har kuni)    — eski ma'lumotni tozalash
// Mantiq src/hm/ da (avval Vercel api/_hm/ edi, o'zgarishsiz ko'chirildi); baza — D1 (src/d1-store.js).
import { handleIngest } from './hm/ingest.mjs';
import { handleAccount } from './hm/account.mjs';
import { handleWebhook } from './hm/webhook.mjs';
import { handlePair } from './hm/ulash.mjs';
import { createTelegram, TelegramNotifier } from './hm/telegram.mjs';
import { MockNotifier } from '../../hisoblagich/alerts/mock-notifier.js';
import { createD1Store } from './d1-store.js';
import { createShopStore, handleShop } from './dokon.js';

const number = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);

export function loadConfig(env) {
  return {
    botToken: env.TELEGRAM_BOT_TOKEN,
    botUsername: env.TELEGRAM_BOT_USERNAME?.replace(/^@/, ''),
    webhookSecret: env.TELEGRAM_WEBHOOK_SECRET,
    registrationOpen: env.HM_REGISTRATION === 'open',
    siteUrl: env.HM_SITE_URL || 'https://energyvibe.uz',
    maxMeters: number(env.HM_MAX_METERS, 5),
    maxPerOwner: number(env.HM_MAX_METERS_PER_OWNER, 4),
    evalGapS: number(env.HM_EVAL_GAP_S, 300),
    // Admin panelga kira oladigan kabinet loginlari (vergul bilan), masalan "daler".
    admins: String(env.HM_ADMINS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    // Google Apps Script veb-ilova manzili va umumiy sir — ikkalasi ham `wrangler secret put` bilan.
    sheetsUrl: env.SHEETS_WEBHOOK_URL,
    sheetsSecret: env.SHEETS_SECRET,
  };
}

export function createDeps(env, overrides = {}) {
  const config = loadConfig(env);
  const { db, auth } = createD1Store(env.DB);
  const api = config.botToken ? createTelegram({ token: config.botToken }) : null;
  // Token bo'lmasa ham ishlaydi: xabar yuborilmaydi, logga faqat sarlavha yoziladi.
  const notifier = api ? new TelegramNotifier(api) : new MockNotifier((line) => console.log(line.split('\n')[1]));
  const shop = createShopStore(env.DB);
  return { config, db, auth, api, notifier, shop, ...overrides };
}

const ROUTES = {
  '/api/ingest': handleIngest,
  '/api/hm': handleAccount,
  '/api/telegram': handleWebhook,
  '/api/dokon': handleShop,
  '/api/ulash': handlePair,
};
// Brauzerdan chaqiriladigan manzillar (Telegram webhooki brauzerdan chaqirilmaydi).
const BROWSER = new Set(['/api/ingest', '/api/hm', '/api/dokon']);
const route = (pathname) => (pathname.startsWith('/api/dokon/rasm/') ? '/api/dokon' : pathname);

function allowedOrigin(request, env) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const list = String(env.HM_ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

function withCors(response, origin) {
  if (!origin) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

const json = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export default {
  /** `overrides` — faqat sinovlar uchun (soxta Telegram va h.k.). */
  async fetch(request, env, ctx, overrides = {}) {
    const pathname = route(new URL(request.url).pathname);
    const handler = ROUTES[pathname];
    const fromBrowser = BROWSER.has(pathname) && request.headers.has('origin');
    const origin = fromBrowser ? allowedOrigin(request, env) : null;

    if (request.method === 'OPTIONS') {
      if (!handler || !origin) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Api-Key',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        },
      });
    }
    if (!handler) return json({ error: 'Topilmadi' }, 404);
    // Ro'yxatda yo'q saytdan brauzer orqali kelgan so'rov rad etiladi.
    if (fromBrowser && !origin) return json({ error: 'Bu saytdan ruxsat yo‘q' }, 403);
    if (!env.DB) return withCors(json({ error: 'Server hali sozlanmagan' }, 503), origin);

    // Mijoz IP manzili faqat Cloudflare sarlavhasidan: tashqaridan yuborilgan x-real-ip hisobga olinmaydi.
    const headers = new Headers(request.headers);
    headers.set('x-real-ip', request.headers.get('cf-connecting-ip') ?? 'nomalum');
    headers.set('x-forwarded-for', headers.get('x-real-ip'));
    const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer();
    const inner = new Request(request.url, { method: request.method, headers, body });

    // waitUntil: Sheets'ga yuborish javobni kutdirmaydi (sinovda ctx bo'sh — oxirigacha kutiladi).
    const waitUntil = ctx?.waitUntil ? (p) => ctx.waitUntil(p) : undefined;
    const response = await handler(inner, { waitUntil, ...createDeps(env, overrides) });
    return withCors(response, origin);
  },

  async scheduled(event, env) {
    await createD1Store(env.DB).db.rpc('hm_cleanup', {});
    await createShopStore(env.DB).cleanup();
  },
};
