// Alert menejeri: dvigatel signallaridan QAYSI BIRI egasiga yuborilishini hal qiladi (spamga qarshi).
// Sof funksiyalar: brauzerda (demo) va serverda (Bosqich C) bir xil ishlaydi. `state` JSON bo'la oladi.
import { CONFIG } from '../engine/config.js';
import { HOUR } from '../engine/util.js';

const RANK = { yellow: 1, red: 2 };

export const emptyAlertState = () => ({ sent: {}, mutedUntilMs: 0, offsets: {} });

/** "Noto'g'ri signal" moslashuvi shu kalit bo'yicha: qurilma + signal turi. */
const offsetKey = (alert) => `${alert.deviceId}:${alert.kind}`;

/**
 * @param {import('../engine/types.js').Alert[]} alerts  evaluate() natijasi
 * @returns {{notifications: {alert: object, why: 'new'|'escalated'|'reminder'}[], state: object}}
 */
export function dispatch(alerts, nowMs, state = emptyAlertState(), config = CONFIG) {
  const next = { ...state, sent: { ...state.sent } };
  const notifications = [];
  for (const alert of alerts) {
    const record = next.sent[alert.key];
    const rank = RANK[alert.level];
    if (!rank) continue;

    // Egasi "noto'g'ri" degan turdagi pragi ko'tarilgan. Qizil xavfsizlik signali bunga bo'ysunmaydi.
    const urgent = alert.level === 'red' && alert.category === 'safety';
    const offset = next.offsets[offsetKey(alert)] ?? 0;
    if (!urgent && alert.risk < config.risk.yellow + offset) continue;

    // Sokin rejim faqat sariqni to'xtatadi.
    if (alert.level === 'yellow' && nowMs < next.mutedUntilMs) continue;

    let why = null;
    if (!record) why = 'new';
    else if (rank > record.rank) why = 'escalated';
    else if (alert.reason?.ongoing !== false // tugagan hodisa haqida eslatma yuborilmaydi
      && nowMs - record.atMs >= config.notify.cooldownH[alert.level] * HOUR && nowMs >= record.quietUntilMs) {
      why = 'reminder';
    }
    if (!why) continue;

    // Eng yuqori yuborilgan daraja cooldown ichida saqlanadi: qizil → sariq → qizil miltillashi spam bo'lmasin.
    const cooling = record && nowMs - record.atMs < config.notify.cooldownH[alert.level] * HOUR;
    next.sent[alert.key] = { rank: cooling ? Math.max(rank, record.rank) : rank, atMs: nowMs, quietUntilMs: 0 };
    notifications.push({ alert, why });
  }
  return { notifications, state: next };
}

/**
 * Egasining javobi.
 * @param {'ack'|'electrician'|'false'|'mute'} action
 */
export function applyFeedback(state, alert, action, nowMs, config = CONFIG) {
  const next = { ...state, sent: { ...state.sent }, offsets: { ...state.offsets } };
  const record = next.sent[alert.key] ?? { rank: RANK[alert.level], atMs: nowMs, quietUntilMs: 0 };
  if (action === 'mute') {
    next.mutedUntilMs = nowMs + config.notify.muteH * HOUR;
  } else if (action === 'ack') {
    next.sent[alert.key] = { ...record, quietUntilMs: nowMs + config.notify.cooldownH.yellow * HOUR };
  } else if (action === 'electrician') {
    next.sent[alert.key] = { ...record, quietUntilMs: nowMs + config.notify.electricianQuietH * HOUR };
  } else if (action === 'false') {
    const key = offsetKey(alert);
    next.offsets[key] = Math.min(config.notify.falseMax, (next.offsets[key] ?? 0) + config.notify.falseStep);
    next.sent[alert.key] = { ...record, quietUntilMs: nowMs + config.notify.electricianQuietH * HOUR };
  }
  return next;
}
