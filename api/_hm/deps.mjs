// Muhit o'zgaruvchilaridan sozlama va ulanishlar. Sirlar faqat shu yerda o'qiladi (.env.example ga qarang).
import { MockNotifier } from '../../hisoblagich/alerts/mock-notifier.js';
import { createSupabase } from './supabase.mjs';
import { createTelegram, TelegramNotifier } from './telegram.mjs';
import { HttpError, failure } from './util.mjs';

const number = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);

export function loadConfig(env = process.env) {
  return {
    supabaseUrl: env.HM_SUPABASE_URL?.replace(/\/+$/, ''),
    supabaseKey: env.HM_SUPABASE_SERVICE_ROLE_KEY,
    botToken: env.TELEGRAM_BOT_TOKEN,
    botUsername: env.TELEGRAM_BOT_USERNAME?.replace(/^@/, ''),
    webhookSecret: env.TELEGRAM_WEBHOOK_SECRET,
    registrationOpen: env.HM_REGISTRATION === 'open',
    maxMeters: number(env.HM_MAX_METERS, 5),
    maxPerOwner: number(env.HM_MAX_METERS_PER_OWNER, 1),
    evalGapS: number(env.HM_EVAL_GAP_S, 300),
  };
}

export function createDeps(config = loadConfig()) {
  if (!config.supabaseUrl || !config.supabaseKey) throw new HttpError(503, 'Server hali sozlanmagan');
  const { db, auth } = createSupabase({ url: config.supabaseUrl, key: config.supabaseKey });
  const api = config.botToken ? createTelegram({ token: config.botToken }) : null;
  // Token bo'lmasa ham ishlaydi: xabar yuborilmaydi, logga faqat sarlavha yoziladi.
  const mock = new MockNotifier((line) => console.log(line.split('\n')[1]));
  return { config, db, auth, api, notifier: api ? new TelegramNotifier(api) : mock };
}

/** Sozlanmagan serverda ham tushunarli javob qaytsin. */
export async function withDeps(handler) {
  try {
    return await handler(createDeps());
  } catch (error) {
    return failure(error);
  }
}
