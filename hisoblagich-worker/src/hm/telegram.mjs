// Telegram Bot API va Notifier. Kutubxonasiz (grammY/telegraf o'rniga fetch): saytda package.json yo'q
// va bizga faqat to'rt-beshta usul kerak. Shaxmat botidagi yondashuv bilan bir xil.
import { ACTIONS, toPlainText } from '../../../hisoblagich/alerts/message.js';

export function createTelegram({ token, fetch: send = fetch }) {
  return {
    async call(method, body) {
      try {
        const response = await send(`https://api.telegram.org/bot${token}/${method}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(8000),
        });
        const data = await response.json().catch(() => null);
        return { ok: Boolean(data?.ok), status: response.status, description: data?.description ?? '' };
      } catch (error) {
        // Xato matnida token bo'lgan manzil chiqib qolmasin — faqat turi.
        return { ok: false, status: 0, description: error.name };
      }
    },
  };
}

function keyboard(message) {
  const buttons = message.actions.map((action) => ({ text: ACTIONS[action], callback_data: `fb:${message.ref}:${action}` }));
  const rows = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  return { inline_keyboard: rows };
}

/** Notifier interfeysi: send(recipient, message) → {status, error?, blocked?}. Xato tashlamaydi. */
export class TelegramNotifier {
  channel = 'telegram';

  constructor(api) {
    this.api = api;
  }

  async send(chatId, message) {
    const result = await this.api.call('sendMessage', {
      chat_id: chatId,
      text: toPlainText(message),
      reply_markup: message.ref ? keyboard(message) : undefined,
    });
    if (result.ok) return { status: 'sent' };
    return { status: 'failed', error: `${result.status} ${result.description}`.slice(0, 200), blocked: result.status === 403 };
  }

  /** Tugmali savol. buttons: [[{text, data}], ...] */
  async ask(chatId, text, buttons) {
    const result = await this.api.call('sendMessage', {
      chat_id: chatId,
      text,
      reply_markup: { inline_keyboard: buttons.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data }))) },
    });
    return result.ok ? { status: 'sent' } : { status: 'failed', error: `${result.status} ${result.description}`.slice(0, 200) };
  }
}
