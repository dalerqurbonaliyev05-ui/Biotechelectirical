// Webhook: Telegram `setWebhook` dagi secret_token ni har so'rovda sarlavhada yuboradi.
import { handleUpdate } from './bot.mjs';
import { safeEqual, readJson } from './util.mjs';

export async function handleWebhook(request, deps) {
  const { config, api, log = console.error } = deps;
  if (request.method !== 'POST') return new Response('ok');
  if (!api || !config.webhookSecret) return new Response('not configured', { status: 503 });
  if (!safeEqual(request.headers.get('x-telegram-bot-api-secret-token') ?? '', config.webhookSecret)) {
    return new Response('forbidden', { status: 403 });
  }
  try {
    await handleUpdate(await readJson(request, 64 * 1024), deps);
  } catch (error) {
    log('hm bot:', error?.name, error?.message);
  }
  return new Response('ok'); // Telegram bir xil yangilanishni qayta-qayta yubormasin
}
