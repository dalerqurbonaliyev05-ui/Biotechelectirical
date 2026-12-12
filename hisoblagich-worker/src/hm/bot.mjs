// Telegram bot mantig'i: ulash oqimi, buyruqlar, signal tugmalari.
// Telegram botga foydalanuvchi o'zi yozmaguncha xabar yubora olmaydi — shuning uchun saytdagi havola orqali boshlanadi.
import { DISCLAIMER } from '../../../hisoblagich/engine/explain.js';
import { LEVEL_TEXT } from '../../../hisoblagich/engine/risk.js';
import { CONFIG } from '../../../hisoblagich/engine/config.js';
import { applyFeedback, emptyAlertState } from '../../../hisoblagich/alerts/manager.js';
import { ACTIONS } from '../../../hisoblagich/alerts/message.js';
import { sha256, normalizePhone, safeEqual, randomToken } from './util.mjs';
import { createOwner, rotateKey, limit } from './account.mjs';
import { startLearning, onLearnCallback } from './organish.mjs';
import { createPairCode, pairText } from './ulash.mjs';

const HOUR = 3600000;
const ICON = { green: '🟢', yellow: '🟡', red: '🔴' };
const WORST = ['green', 'yellow', 'red'];

const REG_TTL_S = 15 * 60;
const LOGIN_TTL_S = 10 * 60;

const HELP = [
  'Buyruqlar:',
  '/royxat — ro‘yxatdan o‘tish: hisob va hisoblagich (sayt shart emas)',
  '/hisoblagich — hisoblagich qo‘shish: ESP32 sozlash sahifasi uchun 6 xonali kod',
  '/kabinet — saytdagi kabinetga parolsiz kirish havolasi',
  '/kalit — qo‘lda sozlanadigan qurilma uchun API kalit (ESP32 kalitni o‘zi oladi)',
  '/organish — qurilmalarni birma-bir yoqib o‘rgatish',
  '/qoshish — yangi qurilma qo‘shish',
  '/holat — hozirgi umumiy holat',
  '/qurilmalar — qurilmalar va xavf bali',
  '/hisobot — so‘nggi 7 kun',
  '/elektrik — usta uchun yig‘ma matn',
  '/sokin 8 — 8 soat sariq xabarlarsiz (qizillari keladi)',
  '/stop — xabarlarni to‘xtatish',
  '/yordam — shu ro‘yxat',
  '',
  DISCLAIMER,
].join('\n');

const NOT_LINKED = 'Bu chat hisobga ulanmagan. Yangi bo‘lsangiz — /royxat. Saytda hisobingiz bo‘lsa — energyvibe.uz/hisoblagich/kabinet/ da “Telegramga ulash” tugmasini bosing.';

const site = (config) => (config?.siteUrl ?? 'https://energyvibe.uz').replace(/\/+$/, '');
const CONTACT_KEYBOARD = { keyboard: [[{ text: '📱 Telefon raqamni ulashish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true };

/* Vaqt Toshkent bo'yicha ko'rsatiladi. */
const stamp = (ms) => {
  const d = new Date(ms + CONFIG.tzOffsetMin * 60000);
  const two = (n) => String(n).padStart(2, '0');
  return `${two(d.getUTCDate())}.${two(d.getUTCMonth() + 1)} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
};

const perMeter = (status, build) => (status.meters.length
  ? status.meters.map((m) => [`📟 ${m.label}`, ...(m.snapshot ? build(m, m.snapshot) : ['Hali tahlil qilinadigan ma’lumot kelmagan.'])].join('\n')).join('\n\n')
  : 'Hisobingizda hisoblagich yo‘q.');

const REPORTS = {
  '/holat': (status, now) => perMeter(status, (m, s) => {
    const level = WORST[Math.max(0, ...s.alerts.map((a) => WORST.indexOf(a.level)))];
    const stale = now - m.last_reading_ms > HOUR;
    return [
      `${ICON[level]} Xavf: ${LEVEL_TEXT[level]}`,
      s.reading ? `Oxirgi o‘qish: ${(s.reading.p_w / 1000).toFixed(2)} kW${s.reading.v_v ? `, ${Math.round(s.reading.v_v)} V` : ''} (${stamp(m.last_reading_ms)})` : null,
      stale ? '⚠️ Bir soatdan beri ma’lumot kelmayapti.' : null,
      `Ma’lumot sifati: ${s.quality.label}`,
      s.learning.ready ? null : `O‘rganish rejimi: ${s.learning.days}/${s.learning.needDays} kun`,
      ...s.alerts.map((a) => `${ICON[a.level]} ${a.text.title}`),
    ].filter(Boolean);
  }),

  '/qurilmalar': (status) => perMeter(status, (m, s) => (s.devices.length
    ? s.devices.map((d) => `${ICON[d.level]} ${d.label}: xavf ${LEVEL_TEXT[d.level]} (${d.risk}/100)${d.running ? ', ishlayapti' : ''}${d.metric ? `, ${d.metric}` : ''}`)
    : ['Bu o‘qish oralig‘ida qurilmalarni ajratib bo‘lmaydi yoki ro‘yxat bo‘sh.'])),

  '/hisobot': (status) => perMeter(status, (m) => [
    m.week_kwh != null ? `7 kunlik sarf: ${m.week_kwh.toFixed(1)} kWh` : 'Sarf hali hisoblanmagan.',
    `Signallar: ${m.week_alerts.length} ta`,
    ...m.week_alerts.slice(0, 8).map((a) => `${ICON[a.level]} ${stamp(a.created_ms)} ${a.text.title}${a.resolved ? ' (o‘tgan)' : ''}`),
  ]),

  '/elektrik': (status, now) => `Elektrik uchun hisobot (${stamp(now)})\n\n${perMeter(status, (m, s) => (s.alerts.length
    ? s.alerts.flatMap((a) => [
      '',
      `${ICON[a.level]} ${a.text.title} (ball ${a.risk}/100)`,
      a.since ? `Boshlangan: ${stamp(Date.parse(a.since))}` : null,
      a.text.observed,
      a.text.why,
    ].filter((line) => line != null))
    : ['Faol signal yo‘q.']))}`,
};

const clip = (text) => (text.length > 4000 ? `${text.slice(0, 3990)}…` : text);

async function onCallback(query, { db, auth, api, now }) {
  const chat = query.message?.chat;
  const answer = (text) => api.call('answerCallbackQuery', { callback_query_id: query.id, text });
  if (chat?.type !== 'private') return answer('Faqat shaxsiy chatda');
  const clearButtons = () => api.call('editMessageReplyMarkup', { chat_id: chat.id, message_id: query.message.message_id, reply_markup: { inline_keyboard: [] } });
  const say = (text, extra) => api.call('sendMessage', { chat_id: chat.id, text, ...extra });
  const data = String(query.data ?? '');

  if (data.startsWith('lr:')) {
    const note = await onLearnCallback(data, chat.id, { db, api, now });
    await clearButtons();
    return answer(note);
  }

  if (data === 'reg:consent') {
    if (!await db.rpc('hm_tg_reg_consent', { p_chat: chat.id })) return answer('Muddati o‘tdi. /royxat ni qayta yuboring.');
    await clearButtons();
    await say('Rahmat. Endi raqamingizni pastdagi tugma orqali ulashing — u hisobingizga yoziladi.', { reply_markup: CONTACT_KEYBOARD });
    return answer('');
  }

  if (data === 'consent') {
    if (!await db.rpc('hm_tg_consent', { p_chat: chat.id })) return answer('Havola eskirgan. Saytdan yangisini oling.');
    await clearButtons();
    await say('Rahmat. Endi raqamingizni pastdagi tugma orqali ulashing — u saytdagi raqam bilan solishtiriladi.', { reply_markup: CONTACT_KEYBOARD });
    return answer('');
  }

  if (data === 'delete:yes' || data === 'delete:no') {
    const status = await db.rpc('hm_tg_status', { p_chat: chat.id });
    if (!status) return answer('Hisob topilmadi');
    await clearButtons();
    if (data === 'delete:yes') {
      await auth.deleteUser(status.user_id);
      await say('Hisobingiz va unga tegishli barcha ma’lumotlar o‘chirildi.');
    } else {
      await db.rpc('hm_tg_unlink', { p_chat: chat.id });
      await say('Chat hisobdan uzildi. Ma’lumotlaringiz saqlanib qoldi; xohlasangiz saytda o‘chirishingiz mumkin.');
    }
    return answer('');
  }

  const [, alertId, action] = data.match(/^fb:(\d{1,15}):(ack|electrician|false|mute)$/) ?? [];
  if (!alertId) return answer('');
  const target = await db.rpc('hm_tg_alert', { p_chat: chat.id, p_alert: Number(alertId) });
  if (!target) return answer('Signal topilmadi');
  const state = applyFeedback({ ...emptyAlertState(), ...target.alert_state }, target.alert, action, now);
  await db.rpc('hm_tg_feedback', {
    p_chat: chat.id, p_alert: Number(alertId), p_verdict: action, p_alert_state: state,
    p_mute_ms: action === 'mute' ? state.mutedUntilMs : null,
  });
  await clearButtons();
  return answer(`Qabul qilindi: ${ACTIONS[action]}`);
}

/* ---------- Telegram orqali ro'yxatdan o'tish ---------- */

const keyText = (key, config) => [
  `🔑 API kalit (faqat hozir ko‘rsatiladi, hech kimga bermang):`,
  key,
  '',
  `Qurilma o‘qishlarni serverning /api/ingest manziliga shu kalit bilan yuboradi (manzil: ${site(config)}/hisoblagich/ → «Real hisoblagich ulash»).`,
  'Diqqat: eski kalit endi ishlamaydi. ESP32 bilan ulangan bo‘lsa, uni qayta ulang: qurilmadagi tugmani 5 soniya bosib turing va /hisoblagich kodini kiriting.',
].join('\n');

async function startRegistration(message, { db, api, config }) {
  const chat = message.chat.id;
  const say = (text, extra) => api.call('sendMessage', { chat_id: chat, text, ...extra });
  if (await db.rpc('hm_tg_status', { p_chat: chat })) return say('Siz allaqachon ro‘yxatdan o‘tgansiz.\n\n' + HELP);
  if (!config?.registrationOpen) return say('Ro‘yxatdan o‘tish hozircha yopiq.');
  try {
    await limit(db, `tg-reg:${chat}`, 5, 86400);
  } catch {
    return say('Urinishlar juda ko‘p. Ertaga qayta urinib ko‘ring.');
  }
  const name = String([message.from.first_name, message.from.last_name].filter(Boolean).join(' ')).trim().slice(0, 60) || 'Telegram foydalanuvchisi';
  await db.rpc('hm_tg_reg_start', { p_chat: chat, p_name: name, p_ttl_s: REG_TTL_S });
  return say([
    'EnergyVibe: hisoblagichni ro‘yxatdan o‘tkazish.',
    '',
    'Nima saqlanadi: ismingiz, telefon raqamingiz va hisoblagich o‘qishlari (30 kun, soatlik yig‘indi — 400 kun).',
    'Nima uchun: qurilmalaringizdagi nosozlik belgilari haqida shu chatga ogohlantirish yuborish.',
    'Istalgan payt /stop bilan to‘xtatib, hammasini o‘chirasiz.',
    '',
    DISCLAIMER,
  ].join('\n'), { reply_markup: { inline_keyboard: [[{ text: '✅ Roziman, davom etish', callback_data: 'reg:consent' }]] } });
}

async function finishRegistration(message, reg, deps) {
  const { db, auth, api } = deps;
  const chat = message.chat.id;
  const say = (text) => api.call('sendMessage', { chat_id: chat, text, reply_markup: { remove_keyboard: true } });
  const phone = normalizePhone(message.contact.phone_number.startsWith('+') ? message.contact.phone_number : `+${message.contact.phone_number}`);
  if (!phone?.startsWith('+998')) return say('Hozircha faqat O‘zbekiston raqamlari (+998) qabul qilinadi.');

  // Login Telegram foydalanuvchi id sidan: Telegram uni o'zi tasdiqlaydi, parol kerak emas.
  const login = `tg${message.from.id}`;
  const created = await createOwner({ db, auth }, { login, password: randomToken(24), name: reg.name, phone }); // band bo'lsa — eski hisob
  const owner = await db.rpc('hm_tg_reg_finish', { p_chat: chat, p_login: login });
  if (!owner) return say('Hisob ochilmadi. Birozdan keyin /royxat ni qayta yuboring.');
  if (!created) {
    return say(`✅ Avvalgi hisobingiz shu chatga qayta ulandi.${owner.meters ? '' : '\nHisoblagich qo‘shish: /hisoblagich'}\n\n${HELP}`);
  }

  // Hisoblagich shu yerda ochilmaydi: ESP32 sozlash sahifasida kod kiritilganda ochiladi (o'z kaliti bilan).
  const code = await createPairCode(db, owner.user_id);
  return say(`✅ Ro‘yxatdan o‘tdingiz. Ogohlantirishlar shu chatga keladi.\n\n${pairText(code)}\n\nKod eskirsa: /hisoblagich\nQurilmalarni o‘rgatish (ulangandan keyin, bir marta): /organish\nRo‘yxatni saytda ko‘rish: /kabinet\n\n${HELP}`);
}

async function onContact(message, deps) {
  const { db, api } = deps;
  const chat = message.chat.id;
  const say = (text) => api.call('sendMessage', { chat_id: chat, text, reply_markup: { remove_keyboard: true } });
  // Boshqa odamning kontakti (yoki qo'lda tanlangan kontakt) qabul qilinmaydi.
  if (message.contact.user_id !== message.from.id) {
    return say('Faqat o‘z raqamingizni “📱 Telefon raqamni ulashish” tugmasi orqali yuboring. Havolani qaytadan oching.');
  }
  const pending = await db.rpc('hm_tg_pending', { p_chat: chat });
  if (!pending) {
    const reg = await db.rpc('hm_tg_reg_pending', { p_chat: chat });
    if (reg) return finishRegistration(message, reg, deps);
    return say('Faol ulash so‘rovi yo‘q yoki muddati o‘tgan. Saytdan yangi havola oling yoki /royxat ni yuboring.');
  }
  const phone = normalizePhone(message.contact.phone_number.startsWith('+') ? message.contact.phone_number : `+${message.contact.phone_number}`);
  if (!phone || !safeEqual(phone, pending.phone)) {
    await db.rpc('hm_tg_fail', { p_code_hash: pending.code_hash });
    return say('Raqam saytda ko‘rsatilgan raqamga mos kelmadi. Ulanmadi.');
  }
  if (!await db.rpc('hm_tg_link', { p_chat: chat, p_code_hash: pending.code_hash })) return say('Havola eskirgan. Saytdan yangisini oling.');
  return say(`✅ Ulandi. Bu sinov xabari: ogohlantirishlar shu chatga keladi.\n\n${HELP}`);
}

async function onMessage(message, deps) {
  const { db, api, now } = deps;
  if (message.chat?.type !== 'private' || !message.from) return null;
  if (message.contact) return onContact(message, deps);

  const chat = message.chat.id;
  const say = (text, extra) => api.call('sendMessage', { chat_id: chat, text: clip(text), ...extra });
  const [word = '', arg] = String(message.text ?? '').trim().split(/\s+/);
  const command = word.split('@')[0].toLowerCase();

  if (command === '/royxat' || (command === '/start' && arg === 'royxat')) return startRegistration(message, deps);

  if (command === '/kabinet') {
    const status = await db.rpc('hm_tg_status', { p_chat: chat });
    if (!status) return say(NOT_LINKED);
    const code = randomToken(24);
    await db.rpc('hm_login_code_create', { p_user: status.user_id, p_code_hash: sha256(code), p_ttl_s: LOGIN_TTL_S });
    return say(`Kabinetga kirish havolasi (10 daqiqa, bir marta ishlaydi, hech kimga yubormang):\n${site(deps.config)}/hisoblagich/kabinet/#kod=${code}`);
  }

  if (command === '/hisoblagich') {
    const status = await db.rpc('hm_tg_status', { p_chat: chat });
    if (!status) return say(NOT_LINKED);
    try {
      await limit(db, `pair-code:${chat}`, 10, 3600);
    } catch {
      return say('Kod juda ko‘p so‘raldi. Bir soatdan keyin urinib ko‘ring.');
    }
    return say(pairText(await createPairCode(db, status.user_id)));
  }

  if (command === '/kalit') {
    const status = await db.rpc('hm_tg_status', { p_chat: chat });
    if (!status) return say(NOT_LINKED);
    if (!status.meters.length) return say('Hisobingizda hisoblagich yo‘q. Qo‘shish: /hisoblagich');
    const n = Number.parseInt(arg, 10);
    const meter = status.meters[Number.isInteger(n) && n >= 1 && n <= status.meters.length ? n - 1 : 0];
    if (status.meters.length > 1 && !(n >= 1)) {
      return say(`Qaysi hisoblagich? Masalan: /kalit 1\n${status.meters.map((m, i) => `${i + 1}. ${m.label}`).join('\n')}`);
    }
    const key = await rotateKey(db, status.user_id, meter.id);
    return say(key ? `📟 ${meter.label}\n\n${keyText(key, deps.config)}` : 'Hisoblagich topilmadi.');
  }

  if (command === '/start' && arg) {
    if (!await db.rpc('hm_tg_start', { p_code_hash: sha256(arg), p_chat: chat })) {
      return say('Havola eskirgan yoki ishlatilgan. Saytdan yangisini oling.');
    }
    return say('EnergyVibe hisoblagich nazorati.\n\nUlash uchun roziligingiz kerak: qurilmalaringiz bo‘yicha ogohlantirishlar shu chatga yuboriladi, telefon raqamingiz faqat egalikni tekshirish uchun ishlatiladi. Istalgan payt /stop bilan to‘xtatasiz.\n\n' + DISCLAIMER, {
      reply_markup: { inline_keyboard: [[{ text: '✅ Ogohlantirishlar yuborilishiga roziman', callback_data: 'consent' }]] },
    });
  }

  if (command === '/organish' || command === '/qoshish') {
    return await startLearning(chat, command === '/qoshish' ? 'add' : 'all', deps) ?? say(NOT_LINKED);
  }

  if (Object.hasOwn(REPORTS, command)) {
    const status = await db.rpc('hm_tg_status', { p_chat: chat });
    return say(status ? `${REPORTS[command](status, now)}\n\n${DISCLAIMER}` : NOT_LINKED);
  }

  if (command === '/sokin') {
    const asked = Number.parseInt(arg, 10);
    const hours = Number.isNaN(asked) ? CONFIG.notify.muteH : Math.min(24, Math.max(0, asked));
    if (!await db.rpc('hm_tg_mute', { p_chat: chat, p_until_ms: now + hours * HOUR })) return say(NOT_LINKED);
    return say(hours ? `🔕 ${stamp(now + hours * HOUR)} gacha sariq xabarlar yuborilmaydi. Qizil xavfsizlik xabarlari baribir keladi.` : '🔔 Sokin rejim o‘chirildi.');
  }

  if (command === '/stop') {
    if (!await db.rpc('hm_tg_stop', { p_chat: chat })) return say(NOT_LINKED);
    return say('Xabarlar to‘xtatildi. Hisobingiz va ma’lumotlaringizni ham o‘chiraylikmi? O‘chirilsa, qaytarib bo‘lmaydi.', {
      reply_markup: { inline_keyboard: [[{ text: '🗑 Ha, hammasini o‘chirish', callback_data: 'delete:yes' }], [{ text: 'Yo‘q, faqat chatni uzish', callback_data: 'delete:no' }]] },
    });
  }

  return say(command === '/start' && !await db.rpc('hm_tg_status', { p_chat: chat }) ? NOT_LINKED : HELP);
}

/** Bitta Telegram yangilanishini qayta ishlaydi. */
export async function handleUpdate(update, deps) {
  const context = { now: Date.now(), ...deps };
  if (update?.callback_query) await onCallback(update.callback_query, context);
  else if (update?.message) await onMessage(update.message, context);
}
