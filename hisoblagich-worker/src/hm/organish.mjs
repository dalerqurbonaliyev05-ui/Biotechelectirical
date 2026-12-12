// Telegram orqali qurilmalarni o'rgatish: "hammasini o'chiring → X ni yoqing → Bu X mi?".
// Har qurilma bir marta o'rgatiladi va o'lchangan quvvati bilan ro'yxatga yoziladi (keyin qayta so'ralmaydi).
// Holat bazada saqlanmaydi: u tugmalar ma'lumotida (callback_data ≤ 64 bayt). Soxta tugma ham faqat
// chat egasining o'z hisoblagichiga ta'sir qiladi va qiymatlar chegaralanadi.
import { CATALOG } from '../../../hisoblagich/engine/catalog.js';
import { extract } from '../../../hisoblagich/engine/extract.js';

const LOOKBACK_MS = 20000;         // "Yoqdim" bosilgan vaqtdan oldin ham sakrash qidiriladi
const MAX_WAIT_MS = 15 * 60000;    // shundan eski "yoqdim" tugmasi eskirgan
const MIN_STEP_W = 10;

// O'rgatish ro'yxati: qo'lda tanlanadigan turlar (televizor — fon yuki, alohida o'rgatilmaydi).
export const LEARN_KINDS = Object.keys(CATALOG).filter((k) => k !== 'tv');

const t36 = (ms) => Math.floor(ms / 1000).toString(36);
const fromT36 = (s) => Number.parseInt(s, 36) * 1000;
const label = (kind) => CATALOG[kind]?.label ?? kind;

/** Qurilma turlari klaviaturasi; o'rgatilganlari ✓ bilan. */
function kindKeyboard(meter, extra = []) {
  const learned = new Set(meter.devices.filter((d) => d.nominal_w).map((d) => d.kind));
  const buttons = LEARN_KINDS.map((k) => ({ text: `${learned.has(k) ? '✓ ' : ''}${label(k)}`, callback_data: `lr:k:${meter.public_id}:${k}` }));
  const rows = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  return { inline_keyboard: [...rows, ...extra, [{ text: '🏁 Tugatdim', callback_data: `lr:x:${meter.public_id}` }]] };
}

/** Yoqish vaqtidan keyingi eng katta ishga tushish (sikl). */
export function findSwitchOn(rows, meterId, sinceMs) {
  const readings = rows.map(([ms, key, p, v, f, pf]) => ({
    meterId, ts: new Date(ms).toISOString(), p_w: p, v_v: v ?? undefined, f_hz: f ?? undefined, pf: pf ?? undefined,
    deviceId: key || undefined,
  }));
  const x = extract(readings, { meterId });
  if (x.intervalS == null) return { error: 'none', lastMs: x.lastMs };
  if (!x.quality.nilm) return { error: 'slow', intervalS: x.intervalS };
  const found = x.cycles
    .filter((c) => c.onMs >= sinceMs - LOOKBACK_MS && c.powerW >= MIN_STEP_W)
    .sort((a, b) => b.powerW - a.powerW)[0];
  return found ? { cycle: found, lastMs: x.lastMs } : { error: 'none', lastMs: x.lastMs };
}

const describe = (c) => [
  `${Math.round(c.powerW)} Vt`,
  c.pf != null ? `PF ${c.pf.toFixed(2).replace('.', ',')}` : null,
  c.peakW > c.powerW * 1.3 ? `ishga tushishda ${Math.round(c.peakW)} Vt` : null,
  c.threePhase ? 'uch fazali' : null,
].filter(Boolean).join(', ');

/** /organish va /qoshish: hisoblagich tanlash yoki to'g'ridan-to'g'ri boshlash. */
export async function startLearning(chat, mode, { db, api }) {
  const say = (text, extra) => api.call('sendMessage', { chat_id: chat, text, ...extra });
  const status = await db.rpc('hm_tg_status', { p_chat: chat });
  if (!status) return null;
  if (!status.meters.length) return say('Hisobingizda hisoblagich yo‘q. Avval /kabinet da qo‘shing.');
  const tag = mode === 'add' ? 'a' : 's';
  if (status.meters.length > 1) {
    return say('Qaysi hisoblagich?', {
      reply_markup: { inline_keyboard: status.meters.map((m) => [{ text: m.label, callback_data: `lr:${tag}:${m.id}` }]) },
    });
  }
  return onLearnCallback(`lr:${tag}:${status.meters[0].id}`, chat, { db, api, now: Date.now() });
}

/** lr:* tugmalari. Javob — callback ga qisqa izoh (yoki ''). */
export async function onLearnCallback(data, chat, { db, api, now }) {
  const say = (text, extra) => api.call('sendMessage', { chat_id: chat, text, ...extra });
  const [, step, meterId, kind, arg] = data.split(':');
  if (step === 'z') {
    await say('Yaxshi, bu yuk haqida boshqa so‘ralmaydi.');
    return '';
  }
  const meter = await db.rpc('hm_tg_meter', { p_chat: chat, p_meter: meterId });
  if (!meter) return 'Hisoblagich topilmadi';
  if (step !== 'q' && kind !== undefined && !LEARN_KINDS.includes(kind)) return 'Noma’lum qurilma';

  switch (step) {
    case 's':
      await say([
        `📟 ${meter.label}: qurilmalarni o‘rgatamiz.`,
        '',
        '1. Iloji boricha hamma qurilmalarni o‘chiring (muzlatgich ishlab tursa ham bo‘ladi — u o‘zi to‘xtab-yonadi).',
        '2. Keyin har bir qurilmani navbat bilan yoqasiz, men uning quvvatini o‘lchab, “Bu shumi?” deb so‘rayman.',
        '',
        'Har qurilma bir marta o‘rgatiladi.',
      ].join('\n'), { reply_markup: { inline_keyboard: [[{ text: '✅ O‘chirdim', callback_data: `lr:o:${meter.public_id}` }]] } });
      return '';
    case 'o':
    case 'a':
      await say(step === 'a'
        ? 'Qaysi qurilmani qo‘shamiz? Uni yoqishdan oldin boshqa qurilmalarni yoqib-o‘chirmang.'
        : 'Qaysi qurilmani yoqasiz?', { reply_markup: kindKeyboard(meter) });
      return '';
    case 'k':
      await say(`${label(kind)} ni hozir yoqing. Hisoblagich ma’lumotni har daqiqada yuboradi — 1–2 daqiqadan so‘ng «Yoqdim» ni bosing.`, {
        reply_markup: { inline_keyboard: [[{ text: '🔌 Yoqdim', callback_data: `lr:y:${meter.public_id}:${kind}:${t36(now)}` }]] },
      });
      return '';
    case 'y': {
      const since = fromT36(arg ?? '');
      if (!(since > 0) || now - since > MAX_WAIT_MS || since > now + 60000) {
        await say('Bu tugma eskirgan. Qurilmani qaytadan tanlang.', { reply_markup: kindKeyboard(meter) });
        return '';
      }
      const data = await db.rpc('hm_load', { p_meter: meter.id, p_window_ms: since - 10 * 60000, p_history_ms: now });
      const found = findSwitchOn(data.readings, meter.public_id, since);
      const retry = { inline_keyboard: [[{ text: '🔁 Yana tekshirish', callback_data: `lr:y:${meter.public_id}:${kind}:${arg}` }]] };
      if (found.error === 'slow') {
        await say('O‘qishlar juda siyrak keladi — qurilmani ajratish uchun har 1–10 soniyada o‘lchash kerak (ESP32 da OLCHASH_S 1).');
        return '';
      }
      if (found.error === 'none') {
        const late = found.lastMs == null || found.lastMs < now - 30000;
        await say(late
          ? 'Yoqilgandan keyingi ma’lumot hali kelmadi. Bir daqiqadan so‘ng qayta bosing.'
          : `Quvvat o‘zgarishi topilmadi. ${label(kind)} haqiqatan yoqilganini tekshiring va qayta bosing.`, { reply_markup: retry });
        return '';
      }
      const watts = Math.round(found.cycle.powerW);
      await say(`Yangi yuk topildi: ${describe(found.cycle)}.\nBu ${label(kind)}mi?`, {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Ha', callback_data: `lr:h:${meter.public_id}:${kind}:${watts}` },
            { text: '❌ Yo‘q', callback_data: `lr:n:${meter.public_id}:${kind}` },
          ]],
        },
      });
      return '';
    }
    case 'n':
      await say(`Unda ${label(kind)} ni o‘chiring, 1 daqiqa kuting va qayta yoqing.`, {
        reply_markup: { inline_keyboard: [[{ text: '🔌 Qayta yoqdim', callback_data: `lr:y:${meter.public_id}:${kind}:${t36(now)}` }]] },
      });
      return '';
    case 'h': {
      const watts = Number.parseInt(arg, 10);
      if (!(watts >= 1 && watts <= 30000)) return 'Quvvat noto‘g‘ri';
      const saved = await db.rpc('hm_learn_save', { p_meter_id: meter.id, p_kind: kind, p_nominal_w: watts });
      if (saved.error) {
        await say('Ro‘yxat to‘lgan (20 ta qurilma). Keraksizini kabinetda o‘chiring: /kabinet');
        return '';
      }
      const updated = await db.rpc('hm_tg_meter', { p_chat: chat, p_meter: meter.public_id });
      await say(`✓ Saqlandi: ${label(kind)} — ${watts} Vt. Endi uni o‘chirishingiz mumkin.\n\nKeyingi qurilma?`, { reply_markup: kindKeyboard(updated) });
      return 'Saqlandi';
    }
    case 'q': {
      // "Yangi qurilma ulandimi?" — o'lchangan quvvat bilan turini tanlash.
      const watts = Number.parseInt(kind ?? '', 10);
      if (!(watts >= 1 && watts <= 30000)) return 'Quvvat noto‘g‘ri';
      const buttons = LEARN_KINDS.map((k) => ({ text: label(k), callback_data: `lr:h:${meter.public_id}:${k}:${watts}` }));
      const rows = [];
      for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
      await say(`~${watts} Vt li qurilma qaysi?`, { reply_markup: { inline_keyboard: rows } });
      return '';
    }
    case 'x': {
      const n = meter.devices.filter((d) => d.nominal_w).length;
      await say(`O‘rgatish tugadi. Ro‘yxatda ${n} ta qurilma bor. Yangi qurilma olsangiz — /qoshish.`);
      return '';
    }
    default:
      return '';
  }
}
