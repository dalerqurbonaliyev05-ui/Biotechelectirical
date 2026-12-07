// Telegram bot webhook: POST /api/telegram
import { handleWebhook } from './_hm/webhook.mjs';
import { withDeps } from './_hm/deps.mjs';

export default {
  fetch: (request) => withDeps((deps) => handleWebhook(request, deps)),
};
