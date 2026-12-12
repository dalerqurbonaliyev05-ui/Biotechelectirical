// Notifier interfeysi:  send(recipient, message) → Promise<{status: 'sent'|'failed', error?: string}>
// Telegram (Bosqich C) va keyinroq SMS provayder shu interfeysni amalga oshiradi.
// Xato tashlanmaydi: xabar yuborilmasa ham ma'lumot qabul qilish to'xtamasligi kerak.
import { toPlainText } from './message.js';

export class MockNotifier {
  channel = 'mock';

  constructor(log = () => {}) {
    this.outbox = [];
    this.log = log;
  }

  async send(recipient, message) {
    this.outbox.push({ recipient, message });
    this.log(`[mock → ${recipient}]\n${toPlainText(message)}`);
    return { status: 'sent' };
  }

  /** Tugmali savol (masalan, "Yangi qurilma ulandimi?"). buttons: [[{text, data}], ...] */
  async ask(recipient, text, buttons) {
    this.outbox.push({ recipient, question: { text, buttons } });
    this.log(`[mock → ${recipient}] ${text}`);
    return { status: 'sent' };
  }
}
