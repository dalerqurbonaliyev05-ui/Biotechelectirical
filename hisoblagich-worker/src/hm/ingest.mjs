// POST /api/ingest — hisoblagich (yoki shlyuz) o'qishlarni yuboradi.
import { validateReading } from '../../../hisoblagich/engine/clean.js';
import { runEvaluation } from './evaluate.mjs';
import { HttpError, json, readJson, sha256, failure } from './util.mjs';

const MAX_BATCH = 500;
const MAX_BYTES = 256 * 1024;
const KEEP_MS = 30 * 24 * 3600000;
const DEVICE_ID = /^[\w.-]{1,40}$/;

function medianInterval(rows) {
  const times = [...new Set(rows.map((r) => r[0]))].sort((a, b) => a - b);
  const diffs = times.slice(1).map((t, i) => (t - times[i]) / 1000).sort((a, b) => a - b);
  return diffs.length ? diffs[Math.floor(diffs.length / 2)] : null;
}

/** Har bir o'qishni tekshiradi: yaroqlilari bazaga, qolganlari sababi bilan qaytadi. */
export function prepare(batch, publicId, now) {
  const rows = [];
  const rejected = [];
  batch.forEach((raw, index) => {
    const reading = raw && typeof raw === 'object' ? { ...raw, meterId: raw.meterId ?? publicId } : raw;
    let reason = validateReading(reading, { now });
    if (!reason && reading.meterId !== publicId) reason = 'meterId bu kalitga mos emas';
    if (!reason && Date.parse(reading.ts) < now - KEEP_MS) reason = 'ts 30 kundan eski';
    if (!reason && reading.deviceId != null && !(typeof reading.deviceId === 'string' && DEVICE_ID.test(reading.deviceId))) {
      reason = 'deviceId noto‘g‘ri';
    }
    if (reason) rejected.push({ index, reason });
    else rows.push([Date.parse(reading.ts), reading.deviceId ?? '', reading.p_w, reading.v_v ?? null, reading.i_a ?? null, reading.f_hz ?? null, reading.pf ?? null]);
  });
  return { rows, rejected };
}

export async function handleIngest(request, { db, notifier, config, now = Date.now(), log = console.error }) {
  try {
    if (request.method !== 'POST') throw new HttpError(405, 'Faqat POST');
    const key = request.headers.get('x-api-key') ?? request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!key) throw new HttpError(401, 'API kalit yo‘q');
    const meter = await db.rpc('hm_meter_auth', { p_key_hash: sha256(key) });
    if (!meter) throw new HttpError(401, 'API kalit noto‘g‘ri');
    if (!await db.rpc('hm_rate_hit', { p_bucket: `ingest:${meter.meter}`, p_limit: 60, p_window_s: 60 })) {
      throw new HttpError(429, 'So‘rovlar juda tez-tez. O‘qishlarni to‘plab yuboring.');
    }

    const batch = await readJson(request, MAX_BYTES);
    if (!Array.isArray(batch) || !batch.length) throw new HttpError(400, 'JSON massiv kutilgan');
    if (batch.length > MAX_BATCH) throw new HttpError(413, `Bitta so‘rovda ko‘pi bilan ${MAX_BATCH} ta o‘qish`);

    const { rows, rejected } = prepare(batch, meter.public_id, now);
    if (!rows.length) return json({ accepted: 0, inserted: 0, duplicates: 0, rejected }, 422);
    const { inserted } = await db.rpc('hm_ingest', { p_meter: meter.meter, p_rows: rows, p_interval: medianInterval(rows) });

    // Tahlil xatosi qabulni bekor qilmaydi: o'qishlar allaqachon saqlangan.
    try {
      await runEvaluation(meter.meter, { db, notifier, now, gapS: config.evalGapS });
    } catch (error) {
      log('hm eval:', error?.name, error?.message);
    }
    return json({ accepted: rows.length, inserted, duplicates: rows.length - inserted, rejected });
  } catch (error) {
    return failure(error, log);
  }
}
