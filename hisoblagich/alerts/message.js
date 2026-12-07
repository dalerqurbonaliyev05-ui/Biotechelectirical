// Signaldan xabar: tuzilma (telefon maketi uchun) va tayyor matn (Telegram/SMS uchun).
import { explain } from '../engine/explain.js';

const ICON = { yellow: '🟡', red: '🔴' };

export const ACTIONS = {
  ack: '✅ Tushundim',
  electrician: '🔧 Usta chaqirdim',
  false: '❌ Noto‘g‘ri signal',
  mute: '🔕 8 soat sokin',
};

export function buildMessage(alert, label) {
  const text = explain(alert, label);
  return {
    level: alert.level,
    icon: ICON[alert.level],
    title: text.title,
    observed: text.observed,
    why: text.why,
    advice: text.advice,
    disclaimer: text.disclaimer,
    // Qizil xabarda "sokin rejim" tugmasi bo'lmaydi.
    actions: Object.keys(ACTIONS).filter((a) => a !== 'mute' || alert.level !== 'red'),
  };
}

export function toPlainText(message) {
  return [
    `${message.icon} ${message.title}`,
    message.observed,
    message.why,
    `Tavsiya: ${message.advice}`,
    message.disclaimer,
  ].join('\n');
}
