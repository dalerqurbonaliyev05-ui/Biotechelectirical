// Qurilmani 6 xonali kod bilan ulash.
//   Bot (/hisoblagich yoki ro'yxatdan keyin) → 6 xonali kod (15 daqiqa, bir marta).
//   ESP32 sozlash sahifasida egasi uy Wi-Fi'ini va shu kodni yozadi → ESP32 POST /api/ulash →
//   server har bir kanal uchun hisoblagich (yoki avval ulangan bo'lsa — o'shasi) va doimiy API kalit qaytaradi.
// Kalit ESP32 xotirasida saqlanadi; egasi uni ko'rmaydi va qo'lda yozmaydi.
import { randomInt } from 'node:crypto';
import { HttpError, json, readJson, sha256, randomToken, clientIp, failure } from './util.mjs';
import { createMeter, limit } from './account.mjs';

export const PAIR_TTL_S = 15 * 60;
const CODE = /^\d{6}$/;
const CHIP = /^[0-9A-F]{4,16}$/;

/** Yangi 6 xonali kod (egasining eski kodi bekor bo'ladi). */
export async function createPairCode(db, userId) {
  for (let i = 0; i < 5; i += 1) {
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    if (await db.rpc('hm_pair_create', { p_user: userId, p_code_hash: sha256(`pair:${code}`), p_ttl_s: PAIR_TTL_S })) return code;
  }
  throw new HttpError(503, 'Kod yaratilmadi, qayta urinib ko‘ring');
}

export const pairText = (code) => [
  `🔢 Hisoblagichni ulash kodi: ${code}`,
  '',
  'Kod 15 daqiqa amal qiladi va bir marta ishlaydi. Uni hech kimga bermang.',
  '1. Telefonda Wi-Fi ro‘yxatidan «EnergyVibe-…» tarmog‘ini tanlang. Parol qurilmadagi yorliqda.',
  '2. Ochilgan sahifada uy Wi-Fi tarmog‘ini, uning parolini va shu kodni yozing.',
  '3. «Ulash» bosing. Ulanganda shu chatga xabar keladi.',
  'Sahifa o‘zi ochilmasa, brauzerda 192.168.4.1 manzilini oching.',
].join('\n');

function cleanChannels(input) {
  const list = Array.isArray(input) && input.length ? input : [{}];
  if (list.length > 4) throw new HttpError(400, 'Kanallar 4 tadan ko‘p');
  return list.map((c, i) => {
    const name = typeof c?.nomi === 'string' ? c.nomi.trim().slice(0, 30) : '';
    const phases = Number(c?.faza) === 3 ? 3 : 1;
    return { index: i, name: name || (i === 0 ? 'Umumiy' : `Kanal ${i + 1}`), phases };
  });
}

/** POST /api/ulash {kod, qurilma, kanallar:[{nomi, faza}]} → {kalitlar:[...], hisoblagichlar:[...]} */
export async function handlePair(request, deps) {
  const { db, api, log } = deps;
  try {
    if (request.method !== 'POST') throw new HttpError(405, 'Faqat POST');
    const ip = clientIp(request);
    await limit(db, `pair-ip:${sha256(ip)}`, 10, 900);
    await limit(db, 'pair:all', 300, 3600);
    const body = await readJson(request, 2048);
    const code = String(body?.kod ?? '').trim();
    const chip = String(body?.qurilma ?? '').trim().toUpperCase();
    if (!CODE.test(code)) throw new HttpError(400, 'Kod 6 ta raqam bo‘lsin');
    if (!CHIP.test(chip)) throw new HttpError(400, 'Qurilma raqami noto‘g‘ri');
    const channels = cleanChannels(body.kanallar);

    const owner = await db.rpc('hm_pair_use', { p_code_hash: sha256(`pair:${code}`) });
    if (!owner) throw new HttpError(401, 'Kod noto‘g‘ri yoki eskirgan. Botda /hisoblagich bilan yangisini oling.');

    const result = [];
    for (const ch of channels) {
      const label = `${ch.name} · ${chip.slice(-4)}${ch.phases === 3 ? ' · 3 faza' : ''}`;
      const ref = `${chip}:${ch.index}`;
      const key = `hm_${randomToken(32)}`;
      const existing = await db.rpc('hm_meter_by_device', { p_user: owner.user_id, p_ref: ref, p_key_hash: sha256(key) });
      if (existing) {
        result.push({ id: existing.id, label: existing.label, apiKey: key, yangi: false });
        continue;
      }
      const meter = await createMeter(deps, owner.user_id, label);
      await db.rpc('hm_meter_set_device', { p_user: owner.user_id, p_meter: meter.id, p_ref: ref });
      result.push({ id: meter.id, label, apiKey: meter.apiKey, yangi: true });
    }

    if (api && owner.chat) {
      const lines = result.map((m) => `📟 ${m.label}${m.yangi ? '' : ' (qayta ulandi)'}`);
      await api.call('sendMessage', {
        chat_id: owner.chat,
        text: ['✅ Hisoblagich ulandi.', ...lines, '', 'Birinchi ma’lumot 1–2 daqiqada keladi. Holat: /holat, kabinet: /kabinet', 'Qurilmalarni o‘rgatish (bir marta): /organish'].join('\n'),
      }).catch((error) => (log ?? console.error)('ulash: telegram', error?.message));
    }
    return json({ kalitlar: result.map((m) => m.apiKey), hisoblagichlar: result.map((m) => ({ id: m.id, nomi: m.label })) });
  } catch (error) {
    return failure(error, log);
  }
}
