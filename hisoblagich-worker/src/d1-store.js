// Cloudflare D1 (SQLite) ustidagi baza qatlami. Server kodi (api/_hm/*) bazaga faqat `db.rpc(nom, parametrlar)`
// va `auth.*` orqali murojaat qiladi — shu fayl o'sha interfeysni D1 so'rovlari bilan bajaradi.
//
// Bepul tarif chegaralari (kuniga 100 000 qator yozish, 5 mln qator o'qish) uchun:
//   - xom o'qishlar 5 daqiqalik paketlarda (hm_chunks), sikllar va soatlik sarf kunlik paketlarda saqlanadi;
//   - o'zgarmagan qiymat qayta yozilmaydi (signal, qurilma bazasi);
//   - ingest tezlik cheklovi hisoblagich qatorining o'zida (alohida yozuv yo'q).
// D1'da interaktiv tranzaksiya yo'q: atomarlik bitta so'rov (UPDATE ... RETURNING) yoki `batch` bilan.
import { hashPassword, verifyPassword, sha256Hex, randomBase64Url, randomHex } from './crypto.js';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
export const CHUNK_MS = 5 * MIN;
const SESSION_S = 24 * 3600;
const EVENT_DAYS = 31; // tahlilga yuklanadigan sikl kunlari (30 kun saqlanadi)

const dayOf = (ms) => Math.floor(ms / DAY) * DAY;
const parse = (text) => (text == null ? null : JSON.parse(text));
const str = (value) => (value == null ? null : JSON.stringify(value));
const nul = (value) => (value === undefined ? null : value);

/** PostgreSQL percentile_cont(0.5) bilan bir xil: juft sonda o'rtadagi ikkitasining o'rtachasi. */
function median(values) {
  const sorted = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = (sorted.length - 1) / 2;
  return (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2;
}

/**
 * @param {D1Database} DB
 * @param {{now?: () => number, iterations?: number}} [options]
 */
export function createD1Store(DB, { now = Date.now, iterations } = {}) {
  const st = (sql, ...args) => DB.prepare(sql).bind(...args.map(nul));
  const all = async (sql, ...args) => (await st(sql, ...args).all()).results;
  const one = (sql, ...args) => st(sql, ...args).first();
  const changed = async (sql, ...args) => (await st(sql, ...args).run()).meta.changes > 0;
  const batch = (statements) => (statements.length ? DB.batch(statements) : Promise.resolve([]));
  const placeholders = (n) => Array.from({ length: n }, () => '?').join(', ');

  // Bitta so'rov ichida (claim → load → save) kunlik sikl paketlari qayta o'qilmaydi.
  const eventCache = new Map(); // meter → Map(day_ms → [[on, off, dev, features], ...])

  async function eventDays(meter, fromDay) {
    const cached = eventCache.get(meter);
    if (cached && cached.from <= fromDay) return cached.days;
    const rows = await all('SELECT day_ms, data FROM hm_event_days WHERE meter_id = ? AND day_ms >= ? ORDER BY day_ms', meter, fromDay);
    const days = new Map(rows.map((r) => [r.day_ms, parse(r.data)]));
    eventCache.set(meter, { from: fromDay, days });
    return days;
  }

  const flatEvents = (days) => [...days.values()].flat().sort((a, b) => a[0] - b[0]);

  function deviceStatements(meter, devices, existing) {
    const keep = new Set(devices.map((d) => `${d.key}\u0000${d.kind}`));
    const statements = existing
      .filter((d) => !keep.has(`${d.device_key}\u0000${d.kind}`))
      .map((d) => st('DELETE FROM hm_devices WHERE meter_id = ? AND device_key = ?', meter, d.device_key));
    for (const d of devices) {
      statements.push(st(
        `INSERT INTO hm_devices (meter_id, device_key, kind, label, nominal_w, model, rated_pf) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (meter_id, device_key) DO UPDATE SET label = excluded.label, nominal_w = excluded.nominal_w,
           model = excluded.model, rated_pf = excluded.rated_pf`,
        meter, d.key, d.kind, d.label, d.nominal_w, d.model ?? null, d.rated_pf ?? null,
      ));
    }
    return statements;
  }

  async function hourlyDays(meters, fromMs) {
    if (!meters.length) return [];
    return all(
      `SELECT meter_id, day_ms, data FROM hm_hourly_days WHERE meter_id IN (${placeholders(meters.length)}) AND day_ms >= ?`,
      ...meters, dayOf(fromMs),
    );
  }

  const rpc = {
    // ---------- Umumiy ----------

    async hm_rate_hit({ p_bucket, p_limit, p_window_s }) {
      const windowStart = Math.floor(now() / 1000 / p_window_s) * p_window_s * 1000;
      const ingest = /^ingest:(\d+)$/.exec(p_bucket);
      if (ingest) {
        const row = await one(
          `UPDATE hm_meters SET rate_n = CASE WHEN rate_window_ms = ? THEN rate_n + 1 ELSE 1 END, rate_window_ms = ?
           WHERE id = ? RETURNING rate_n`, windowStart, windowStart, Number(ingest[1]));
        return Boolean(row) && row.rate_n <= p_limit;
      }
      const row = await one(
        `INSERT INTO hm_rate (bucket, window_start, n) VALUES (?, ?, 1)
         ON CONFLICT (bucket, window_start) DO UPDATE SET n = n + 1 RETURNING n`, p_bucket, windowStart);
      return row.n <= p_limit;
    },

    // ---------- Hisob va hisoblagichlar ----------

    async hm_owner_create({ p_user, p_login, p_name, p_phone }) {
      const t = now();
      await st('INSERT INTO hm_owners (user_id, login, display_name, phone_e164, terms_ms, created_ms) VALUES (?, ?, ?, ?, ?, ?)',
        p_user, p_login, p_name, p_phone, t, t).run();
      return null;
    },

    async hm_account({ p_user }) {
      const owner = await one('SELECT * FROM hm_owners WHERE user_id = ?', p_user);
      if (!owner) return null;
      const meters = await all(
        'SELECT id, public_id, label, sample_interval_s, last_reading_ms, snapshot FROM hm_meters WHERE owner_id = ? ORDER BY id', p_user);
      const devices = meters.length
        ? await all(`SELECT meter_id, device_key, kind, label, nominal_w, model, rated_pf FROM hm_devices WHERE meter_id IN (${placeholders(meters.length)})
                     ORDER BY device_key`, ...meters.map((m) => m.id))
        : [];
      return {
        login: owner.login,
        display_name: owner.display_name,
        phone: owner.phone_e164,
        linked: owner.telegram_chat_id != null && owner.consent_ms != null,
        muted_until_ms: owner.muted_until_ms,
        meters: meters.map((m) => ({
          id: m.public_id,
          label: m.label,
          interval_s: m.sample_interval_s,
          last_reading_ms: m.last_reading_ms,
          snapshot: parse(m.snapshot),
          devices: devices.filter((d) => d.meter_id === m.id)
            .map((d) => ({ key: d.device_key, kind: d.kind, label: d.label, nominal_w: d.nominal_w, model: d.model, rated_pf: d.rated_pf })),
        })),
      };
    },

    async hm_meter_create({ p_user, p_label, p_key_hash, p_devices, p_max_total, p_max_own }) {
      const publicId = `m_${randomHex(10)}`;
      // Cheklovlar bilan birga bitta so'rov — ikki parallel so'rov chegarani oshira olmaydi.
      const row = await one(
        `INSERT INTO hm_meters (public_id, owner_id, label, api_key_hash, created_ms)
         SELECT ?, ?, ?, ?, ?
         WHERE (SELECT count(*) FROM hm_meters WHERE owner_id = ?) < ? AND (SELECT count(*) FROM hm_meters) < ?
         RETURNING id`, publicId, p_user, p_label, p_key_hash, now(), p_user, p_max_own, p_max_total);
      if (!row) {
        const own = await one('SELECT count(*) AS n FROM hm_meters WHERE owner_id = ?', p_user);
        return { error: own.n >= p_max_own ? 'limit_own' : 'limit_total' };
      }
      await batch(deviceStatements(row.id, p_devices ?? [], []));
      return { id: publicId };
    },

    async hm_meter_update({ p_user, p_meter, p_label, p_key_hash, p_devices }) {
      const row = await one(
        `UPDATE hm_meters SET label = coalesce(?, label), api_key_hash = coalesce(?, api_key_hash)
         WHERE public_id = ? AND owner_id = ? RETURNING id`, p_label, p_key_hash, p_meter, p_user);
      if (!row) return false;
      if (p_devices != null) {
        const existing = await all('SELECT device_key, kind FROM hm_devices WHERE meter_id = ?', row.id);
        await batch(deviceStatements(row.id, p_devices, existing));
      }
      return true;
    },

    async hm_meter_delete({ p_user, p_meter }) {
      return Boolean(await one('DELETE FROM hm_meters WHERE public_id = ? AND owner_id = ? RETURNING id', p_meter, p_user));
    },

    async hm_link_create({ p_user, p_code_hash, p_ttl_s }) {
      await batch([
        st('DELETE FROM hm_link_codes WHERE owner_id = ?', p_user),
        st('INSERT INTO hm_link_codes (code_hash, owner_id, expires_ms) VALUES (?, ?, ?)', p_code_hash, p_user, now() + p_ttl_s * 1000),
      ]);
      return null;
    },

    async hm_unlink({ p_user }) {
      await batch([
        st('UPDATE hm_owners SET telegram_chat_id = NULL, consent_ms = NULL WHERE user_id = ?', p_user),
        st('DELETE FROM hm_link_codes WHERE owner_id = ?', p_user),
      ]);
      return null;
    },

    // ---------- Ma'lumot qabul qilish ----------

    async hm_meter_auth({ p_key_hash }) {
      return one('SELECT id AS meter, public_id FROM hm_meters WHERE api_key_hash = ?', p_key_hash);
    },

    /** p_rows: [[ms, qurilma, p_w, v_v, i_a, f_hz, pf], ...] (pf ixtiyoriy). Takroriy (ms, qurilma) e'tiborsiz qoldiriladi. */
    async hm_ingest({ p_meter, p_rows, p_interval }) {
      const incoming = new Map(); // "start|qurilma" → [[ms, p, v, i, f, pf], ...]
      const hours = new Set();
      let maxMs = -Infinity;
      for (const [ms, device, p, v, i, f, pf] of p_rows) {
        const key = `${Math.floor(ms / CHUNK_MS) * CHUNK_MS}|${device}`;
        if (!incoming.has(key)) incoming.set(key, []);
        incoming.get(key).push([ms, p, v ?? null, i ?? null, f ?? null, pf ?? null]);
        hours.add(Math.floor(ms / HOUR) * HOUR);
        maxMs = Math.max(maxMs, ms);
      }
      const sortedHours = [...hours].sort((a, b) => a - b);
      const from = sortedHours[0];
      const to = sortedHours.at(-1) + HOUR;

      const chunks = new Map(); // shu soatlardagi barcha paketlar (soatlik agregat uchun)
      for (const r of await all('SELECT start_ms, device_key, data FROM hm_chunks WHERE meter_id = ? AND start_ms >= ? AND start_ms < ?',
        p_meter, from, to)) {
        chunks.set(`${r.start_ms}|${r.device_key}`, parse(r.data));
      }

      let inserted = 0;
      const dirty = new Set();
      for (const [key, rows] of incoming) {
        const data = chunks.get(key) ?? [];
        const seen = new Set(data.map((x) => x[0]));
        for (const row of rows) {
          if (seen.has(row[0])) continue;
          seen.add(row[0]);
          data.push(row);
          inserted++;
          dirty.add(key);
        }
        data.sort((a, b) => a[0] - b[0]);
        chunks.set(key, data);
      }

      const statements = [];
      for (const key of dirty) {
        const [start, ...device] = key.split('|');
        statements.push(st(
          `INSERT INTO hm_chunks (meter_id, start_ms, device_key, data) VALUES (?, ?, ?, ?)
           ON CONFLICT (meter_id, start_ms, device_key) DO UPDATE SET data = excluded.data`,
          p_meter, Number(start), device.join('|'), JSON.stringify(chunks.get(key)),
        ));
      }

      if (dirty.size) {
        // Tegilgan soatlarning agregati paketlardan qaytadan hisoblanadi (takroriy va kechikkan o'qishlar uchun to'g'ri).
        const days = new Map();
        for (const r of await all('SELECT day_ms, data FROM hm_hourly_days WHERE meter_id = ? AND day_ms >= ? AND day_ms <= ?',
          p_meter, dayOf(from), dayOf(to - 1))) {
          days.set(r.day_ms, parse(r.data));
        }
        const touchedDays = new Set();
        for (const hour of sortedHours) {
          const sums = {};
          for (const [key, data] of chunks) {
            const [start, ...device] = key.split('|');
            if (Number(start) < hour || Number(start) >= hour + HOUR) continue;
            const name = device.join('|');
            const s = sums[name] ?? (sums[name] = [0, 0, Infinity]);
            for (const [, p] of data) {
              s[0] += 1;
              s[1] += p;
              s[2] = Math.min(s[2], p);
            }
          }
          const day = dayOf(hour);
          const doc = days.get(day) ?? {};
          doc[hour] = { ...doc[hour], ...sums };
          days.set(day, doc);
          touchedDays.add(day);
        }
        for (const day of touchedDays) {
          statements.push(st(
            `INSERT INTO hm_hourly_days (meter_id, day_ms, data) VALUES (?, ?, ?)
             ON CONFLICT (meter_id, day_ms) DO UPDATE SET data = excluded.data`, p_meter, day, JSON.stringify(days.get(day))));
        }
      }

      statements.push(st(
        `UPDATE hm_meters SET last_reading_ms = max(coalesce(last_reading_ms, 0), ?), sample_interval_s = coalesce(?, sample_interval_s)
         WHERE id = ?`, maxMs, p_interval, p_meter));
      await batch(statements);
      return { inserted };
    },

    // ---------- Tahlil ----------

    /** Bitta hisoblagich uchun tahlil huquqini atomar oladi (parallel so'rovlar ikki marta xabar yubormasin). */
    async hm_claim_eval({ p_meter, p_gap_s }) {
      const t = now();
      const m = await one(
        `UPDATE hm_meters SET last_eval_ms = ?
         WHERE id = ? AND last_reading_ms IS NOT NULL AND (last_eval_ms IS NULL OR last_eval_ms <= ?)
         RETURNING public_id, label, engine_state, alert_state, sample_interval_s, last_reading_ms, owner_id`,
        t, p_meter, t - p_gap_s * 1000);
      if (!m) return null;

      const [days, devices, owner] = await Promise.all([
        eventDays(p_meter, dayOf(m.last_reading_ms - EVENT_DAYS * DAY)),
        all('SELECT * FROM hm_devices WHERE meter_id = ?', p_meter),
        one('SELECT telegram_chat_id, consent_ms, muted_until_ms FROM hm_owners WHERE user_id = ?', m.owner_id),
      ]);
      const events = flatEvents(days);
      const openSince = events.find(([on, off]) => off == null && on > m.last_reading_ms - 13 * HOUR)?.[0] ?? null;
      const recent = (key) => median(events.filter((e) => e[2] === key).slice(-30).map((e) => e[3]?.powerW));

      return {
        public_id: m.public_id,
        label: m.label,
        engine_state: parse(m.engine_state),
        alert_state: parse(m.alert_state),
        interval_s: m.sample_interval_s,
        last_reading_ms: m.last_reading_ms,
        open_since_ms: openSince,
        devices: devices.map((d) => ({
          key: d.device_key, kind: d.kind, label: d.label, nominal_w: d.nominal_w, age_years: d.age_years, rated_pf: d.rated_pf ?? null,
          confirmed: Boolean(d.confirmed), baseline: parse(d.baseline_json), recent_w: recent(d.device_key),
        })),
        // /stop dan keyin (rozilik yo'q) chat berilmaydi — xabar yuborilmaydi.
        owner: owner && {
          chat_id: owner.consent_ms != null ? owner.telegram_chat_id : null,
          muted_until_ms: owner.muted_until_ms,
        },
      };
    },

    async hm_load({ p_meter, p_window_ms, p_history_ms }) {
      const [chunkRows, days, hourlyRows] = await Promise.all([
        all('SELECT start_ms, device_key, data FROM hm_chunks WHERE meter_id = ? AND start_ms >= ?',
          p_meter, Math.floor(p_window_ms / CHUNK_MS) * CHUNK_MS),
        eventDays(p_meter, dayOf(p_history_ms)),
        all('SELECT day_ms, data FROM hm_hourly_days WHERE meter_id = ? AND day_ms >= ?', p_meter, dayOf(p_history_ms)),
      ]);

      const readings = [];
      for (const r of chunkRows) {
        for (const [ms, p, v, , f, pf] of parse(r.data)) if (ms >= p_window_ms) readings.push([ms, r.device_key, p, v, f, pf ?? null]);
      }
      readings.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));

      const hourly = [];
      for (const r of hourlyRows) {
        for (const [hour, devices] of Object.entries(parse(r.data))) {
          if (Number(hour) < p_history_ms) continue;
          for (const [device, [n, sum, min]] of Object.entries(devices)) hourly.push([Number(hour), device, n, sum, min]);
        }
      }
      hourly.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));

      const events = flatEvents(days).filter((e) => e[0] >= p_history_ms);
      return { readings, events, hourly };
    },

    /** Tahlil natijasini yozadi. p_events — p_cut_ms dan keyin boshlangan BARCHA sikllar (shu oraliq almashtiriladi). */
    async hm_save_eval({ p_meter, p_cut_ms, p_events, p_closed, p_engine_state, p_baselines, p_snapshot, p_alerts, p_interval }) {
      const fromDay = dayOf(Math.min(p_cut_ms, ...p_closed.map((e) => e[0])));
      const days = await eventDays(p_meter, fromDay);
      const dirty = new Set();
      const dayDoc = (on) => {
        const day = dayOf(on);
        if (!days.has(day)) days.set(day, []);
        return days.get(day);
      };

      for (const [day, list] of days) {
        if (day + DAY <= p_cut_ms) continue;
        const kept = list.filter((e) => e[0] < p_cut_ms);
        if (kept.length !== list.length) {
          days.set(day, kept);
          dirty.add(day);
        }
      }
      for (const [on, off, device, features] of p_events) {
        const list = dayDoc(on);
        const index = list.findIndex((e) => e[0] === on && e[2] === device);
        const row = [on, off ?? null, device, features];
        if (index >= 0) list[index] = row;
        else list.push(row);
        dirty.add(dayOf(on));
      }
      // Oraliqdan oldin boshlanib, hozir yopilgan sikllar.
      for (const [on, off, device, features] of p_closed) {
        const list = days.get(dayOf(on));
        const event = list?.find((e) => e[0] === on && e[2] === device);
        if (!event) continue;
        event[1] = off ?? null;
        event[3] = features;
        dirty.add(dayOf(on));
      }

      const statements = [];
      for (const day of dirty) {
        const list = days.get(day).sort((a, b) => a[0] - b[0]);
        statements.push(list.length
          ? st(`INSERT INTO hm_event_days (meter_id, day_ms, data) VALUES (?, ?, ?)
                ON CONFLICT (meter_id, day_ms) DO UPDATE SET data = excluded.data`, p_meter, day, JSON.stringify(list))
          : st('DELETE FROM hm_event_days WHERE meter_id = ? AND day_ms = ?', p_meter, day));
      }

      statements.push(st(
        'UPDATE hm_meters SET engine_state = ?, snapshot = ?, sample_interval_s = coalesce(?, sample_interval_s) WHERE id = ?',
        str(p_engine_state), str(p_snapshot), p_interval, p_meter));

      for (const [key, baseline] of Object.entries(p_baselines ?? {})) {
        const text = str(baseline);
        // O'zgarmagan baza qayta yozilmaydi (yozuvlar soni tejaladi).
        statements.push(st('UPDATE hm_devices SET baseline_json = ? WHERE meter_id = ? AND device_key = ? AND baseline_json IS NOT ?',
          text, p_meter, key, text));
      }

      const t = now();
      statements.push(st(
        `UPDATE hm_alerts SET resolved_ms = ?
         WHERE meter_id = ? AND resolved_ms IS NULL AND key NOT IN (SELECT json_extract(value, '$.key') FROM json_each(?))`,
        t, p_meter, JSON.stringify(p_alerts.map((a) => ({ key: a.key })))));
      for (const a of p_alerts) {
        statements.push(st(
          `INSERT INTO hm_alerts (meter_id, device_key, key, kind, level, risk, reason_json, text_json, created_ms, last_seen_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (meter_id, key) WHERE resolved_ms IS NULL DO UPDATE
             SET level = excluded.level, risk = excluded.risk, reason_json = excluded.reason_json,
                 text_json = excluded.text_json, last_seen_ms = excluded.last_seen_ms
             WHERE hm_alerts.level IS NOT excluded.level OR hm_alerts.risk IS NOT excluded.risk
                OR hm_alerts.text_json IS NOT excluded.text_json`,
          p_meter, a.device, a.key, a.kind, a.level, Math.round(Number(a.risk)), str(a.reason), str(a.text), t, t));
      }
      await batch(statements);

      const ids = {};
      for (const r of await all('SELECT key, id FROM hm_alerts WHERE meter_id = ? AND resolved_ms IS NULL', p_meter)) ids[r.key] = r.id;
      return ids;
    },

    /** p_log: [{alert_id, channel, status, error}] */
    async hm_save_notify({ p_meter, p_alert_state, p_log, p_unlink }) {
      const t = now();
      const statements = [st('UPDATE hm_meters SET alert_state = ? WHERE id = ?', str(p_alert_state), p_meter)];
      for (const l of p_log) {
        statements.push(st('INSERT INTO hm_notifications (alert_id, channel, status, sent_ms, error) VALUES (?, ?, ?, ?, ?)',
          l.alert_id, l.channel, l.status, t, l.error));
      }
      if (p_unlink) { // foydalanuvchi botni bloklagan
        statements.push(st('UPDATE hm_owners SET telegram_chat_id = NULL WHERE user_id = (SELECT owner_id FROM hm_meters WHERE id = ?)', p_meter));
      }
      await batch(statements);
      return null;
    },

    // ---------- Telegram ----------

    async hm_tg_start({ p_code_hash, p_chat }) {
      // Kodni birinchi ochgan chatga bog'lanadi: boshqa chat shu koddan foydalana olmaydi.
      const row = await one(
        `UPDATE hm_link_codes SET chat_id = ?, consented_ms = NULL
         WHERE code_hash = ? AND used_ms IS NULL AND expires_ms > ? AND attempts < 3 AND (chat_id IS NULL OR chat_id = ?)
         RETURNING code_hash`, p_chat, p_code_hash, now(), p_chat);
      if (!row) return false;
      await st('DELETE FROM hm_link_codes WHERE chat_id = ? AND code_hash <> ?', p_chat, p_code_hash).run();
      return true;
    },

    async hm_tg_consent({ p_chat }) {
      const t = now();
      return changed(
        'UPDATE hm_link_codes SET consented_ms = ? WHERE chat_id = ? AND used_ms IS NULL AND expires_ms > ? AND attempts < 3',
        t, p_chat, t);
    },

    async hm_tg_pending({ p_chat }) {
      return one(
        `SELECT c.code_hash, o.phone_e164 AS phone FROM hm_link_codes c JOIN hm_owners o ON o.user_id = c.owner_id
         WHERE c.chat_id = ? AND c.consented_ms IS NOT NULL AND c.used_ms IS NULL AND c.expires_ms > ? AND c.attempts < 3
         LIMIT 1`, p_chat, now());
    },

    async hm_tg_fail({ p_code_hash }) {
      const row = await one('UPDATE hm_link_codes SET attempts = attempts + 1 WHERE code_hash = ? RETURNING attempts', p_code_hash);
      return row?.attempts ?? null;
    },

    async hm_tg_link({ p_chat, p_code_hash }) {
      const t = now();
      const row = await one(
        `UPDATE hm_link_codes SET used_ms = ?
         WHERE code_hash = ? AND chat_id = ? AND consented_ms IS NOT NULL AND used_ms IS NULL AND expires_ms > ?
         RETURNING owner_id`, t, p_code_hash, p_chat, t);
      if (!row) return false;
      await batch([
        st('UPDATE hm_owners SET telegram_chat_id = NULL, consent_ms = NULL WHERE telegram_chat_id = ? AND user_id <> ?', p_chat, row.owner_id),
        st('UPDATE hm_owners SET telegram_chat_id = ?, consent_ms = ? WHERE user_id = ?', p_chat, t, row.owner_id),
        st("UPDATE hm_meters SET alert_state = '{}' WHERE owner_id = ?", row.owner_id), // faol signallar yangi chatga ham borsin
      ]);
      return true;
    },

    // ---------- Telegram orqali ro'yxatdan o'tish ----------

    async hm_tg_reg_start({ p_chat, p_name, p_ttl_s }) {
      await st(`INSERT INTO hm_tg_reg (chat_id, name, consented_ms, expires_ms) VALUES (?, ?, NULL, ?)
                ON CONFLICT (chat_id) DO UPDATE SET name = excluded.name, consented_ms = NULL, expires_ms = excluded.expires_ms`,
      p_chat, p_name, now() + p_ttl_s * 1000).run();
      return true;
    },

    async hm_tg_reg_consent({ p_chat }) {
      const t = now();
      return changed('UPDATE hm_tg_reg SET consented_ms = ? WHERE chat_id = ? AND expires_ms > ?', t, p_chat, t);
    },

    async hm_tg_reg_pending({ p_chat }) {
      return one('SELECT name FROM hm_tg_reg WHERE chat_id = ? AND consented_ms IS NOT NULL AND expires_ms > ?', p_chat, now());
    },

    /** Login bo'yicha egani topib chatga ulaydi (yangi yoki avval Telegramdan ochilgan hisob). */
    async hm_tg_reg_finish({ p_chat, p_login }) {
      const owner = await one('SELECT user_id FROM hm_owners WHERE login = ?', p_login);
      if (!owner) return null;
      const t = now();
      await batch([
        st('UPDATE hm_owners SET telegram_chat_id = NULL, consent_ms = NULL WHERE telegram_chat_id = ? AND user_id <> ?', p_chat, owner.user_id),
        st('UPDATE hm_owners SET telegram_chat_id = ?, consent_ms = ? WHERE user_id = ?', p_chat, t, owner.user_id),
        st('DELETE FROM hm_tg_reg WHERE chat_id = ?', p_chat),
      ]);
      const meters = await one('SELECT count(*) AS n FROM hm_meters WHERE owner_id = ?', owner.user_id);
      return { user_id: owner.user_id, meters: meters.n };
    },

    async hm_login_code_create({ p_user, p_code_hash, p_ttl_s }) {
      await st('INSERT INTO hm_login_codes (code_hash, user_id, expires_ms) VALUES (?, ?, ?)', p_code_hash, p_user, now() + p_ttl_s * 1000).run();
      return true;
    },

    /** Kod bir marta ishlaydi: o'qilganda o'chiriladi. */
    async hm_login_code_use({ p_code_hash }) {
      const row = await one('DELETE FROM hm_login_codes WHERE code_hash = ? RETURNING user_id, expires_ms', p_code_hash);
      return row && row.expires_ms > now() ? row.user_id : null;
    },

    // ---------- Qurilmani kod bilan ulash (ESP32 sozlash sahifasi) ----------

    /** Egasining eski kodi o'chadi, yangisi yoziladi. Kod band bo'lsa (boshqa egada) false. */
    async hm_pair_create({ p_user, p_code_hash, p_ttl_s }) {
      const t = now();
      await st('DELETE FROM hm_pair_codes WHERE user_id = ? OR expires_ms < ?', p_user, t).run();
      return changed('INSERT INTO hm_pair_codes (code_hash, user_id, expires_ms) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
        p_code_hash, p_user, t + p_ttl_s * 1000);
    },

    /** Kod bir marta ishlaydi. Egasi, uning Telegram chati va hisoblagichlar soni. */
    async hm_pair_use({ p_code_hash }) {
      const row = await one('DELETE FROM hm_pair_codes WHERE code_hash = ? RETURNING user_id, expires_ms', p_code_hash);
      if (!row || row.expires_ms <= now()) return null;
      const owner = await one('SELECT user_id, telegram_chat_id, display_name FROM hm_owners WHERE user_id = ?', row.user_id);
      return owner ? { user_id: owner.user_id, chat: owner.telegram_chat_id, name: owner.display_name } : null;
    },

    /** Shu ESP32 kanali avval ulangan bo'lsa — o'sha hisoblagichga yangi kalit. */
    async hm_meter_by_device({ p_user, p_ref, p_key_hash }) {
      return one('UPDATE hm_meters SET api_key_hash = ? WHERE owner_id = ? AND device_ref = ? RETURNING public_id AS id, label',
        p_key_hash, p_user, p_ref);
    },

    async hm_meter_set_device({ p_user, p_meter, p_ref }) {
      return changed('UPDATE hm_meters SET device_ref = ? WHERE owner_id = ? AND public_id = ?', p_ref, p_user, p_meter);
    },

    /** O'rgatish rejimi: chat egasining hisoblagichi (public id bo'yicha) va undagi qurilmalar. */
    async hm_tg_meter({ p_chat, p_meter }) {
      const m = await one(
        `SELECT m.id, m.public_id, m.label, m.last_reading_ms FROM hm_meters m
         JOIN hm_owners o ON o.user_id = m.owner_id
         WHERE o.telegram_chat_id = ? AND o.consent_ms IS NOT NULL AND m.public_id = ?`, p_chat, p_meter);
      if (!m) return null;
      const devices = await all('SELECT device_key AS key, kind, label, nominal_w FROM hm_devices WHERE meter_id = ? ORDER BY device_key', m.id);
      return { ...m, devices };
    },

    /** O'lchangan quvvat bilan qurilmani saqlaydi: shu turdagi qurilma bo'lsa yangilaydi (bir marta so'raladi). */
    async hm_learn_save({ p_meter_id, p_kind, p_nominal_w }) {
      const same = await one('SELECT device_key FROM hm_devices WHERE meter_id = ? AND kind = ? ORDER BY device_key LIMIT 1', p_meter_id, p_kind);
      if (same) {
        await st('UPDATE hm_devices SET nominal_w = ?, confirmed = 1, baseline_json = NULL WHERE meter_id = ? AND device_key = ?',
          p_nominal_w, p_meter_id, same.device_key).run();
      } else {
        const count = await one('SELECT count(*) AS n FROM hm_devices WHERE meter_id = ?', p_meter_id);
        if (count.n >= 20) return { error: 'limit' };
        await st('INSERT INTO hm_devices (meter_id, device_key, kind, nominal_w, confirmed) VALUES (?, ?, ?, ?, 1)',
          p_meter_id, p_kind, p_kind, p_nominal_w).run();
      }
      return { key: same?.device_key ?? p_kind };
    },

    async hm_tg_status({ p_chat }) {
      const owner = await one('SELECT user_id, display_name, muted_until_ms FROM hm_owners WHERE telegram_chat_id = ?', p_chat);
      if (!owner) return null;
      const t = now();
      const weekAgo = t - 7 * DAY;
      const meters = await all(
        'SELECT id, public_id, label, last_reading_ms, snapshot, sample_interval_s FROM hm_meters WHERE owner_id = ? ORDER BY id', owner.user_id);
      const ids = meters.map((m) => m.id);
      const hourly = await hourlyDays(ids, weekAgo);
      const alerts = ids.length
        ? await all(`SELECT meter_id, created_ms, level, text_json, resolved_ms FROM hm_alerts
                     WHERE meter_id IN (${placeholders(ids.length)}) AND created_ms > ? ORDER BY created_ms DESC`, ...ids, weekAgo)
        : [];

      return {
        user_id: owner.user_id,
        display_name: owner.display_name,
        muted_until_ms: owner.muted_until_ms,
        meters: meters.map((m) => {
          let wh = null;
          for (const r of hourly.filter((h) => h.meter_id === m.id)) {
            for (const [hour, devices] of Object.entries(parse(r.data))) {
              if (Number(hour) <= weekAgo) continue;
              for (const [n, sum] of Object.values(devices)) {
                wh = (wh ?? 0) + (sum / n) * Math.min(3600, n * (m.sample_interval_s ?? 60));
              }
            }
          }
          return {
            id: m.public_id,
            label: m.label,
            last_reading_ms: m.last_reading_ms,
            snapshot: parse(m.snapshot),
            week_kwh: wh == null ? null : wh / 3600000,
            week_alerts: alerts.filter((a) => a.meter_id === m.id).slice(0, 20).map((a) => ({
              created_ms: a.created_ms, level: a.level, text: parse(a.text_json), resolved: a.resolved_ms != null,
            })),
          };
        }),
      };
    },

    async hm_tg_mute({ p_chat, p_until_ms }) {
      return changed('UPDATE hm_owners SET muted_until_ms = ? WHERE telegram_chat_id = ?', p_until_ms, p_chat);
    },

    /** /stop: xabarlar darhol to'xtaydi; chat hisobni o'chirish tugmasi uchun hozircha qoladi. */
    async hm_tg_stop({ p_chat }) {
      return changed('UPDATE hm_owners SET consent_ms = NULL WHERE telegram_chat_id = ?', p_chat);
    },

    async hm_tg_unlink({ p_chat }) {
      const existed = await changed('UPDATE hm_owners SET telegram_chat_id = NULL, consent_ms = NULL WHERE telegram_chat_id = ?', p_chat);
      await st('DELETE FROM hm_link_codes WHERE chat_id = ?', p_chat).run();
      return existed;
    },

    /** Tugma bosilganda: signal shu chat egasiniki ekanini tekshiradi. */
    async hm_tg_alert({ p_chat, p_alert }) {
      const row = await one(
        `SELECT m.id AS meter, m.alert_state, a.key, a.device_key, a.kind, a.level
         FROM hm_alerts a JOIN hm_meters m ON m.id = a.meter_id JOIN hm_owners o ON o.user_id = m.owner_id
         WHERE a.id = ? AND o.telegram_chat_id = ?`, p_alert, p_chat);
      if (!row) return null;
      return {
        meter: row.meter,
        alert_state: parse(row.alert_state),
        alert: { key: row.key, deviceId: row.device_key, kind: row.kind, level: row.level },
      };
    },

    async hm_tg_feedback({ p_chat, p_alert, p_verdict, p_alert_state, p_mute_ms }) {
      const row = await one(
        `SELECT m.id FROM hm_alerts a JOIN hm_meters m ON m.id = a.meter_id JOIN hm_owners o ON o.user_id = m.owner_id
         WHERE a.id = ? AND o.telegram_chat_id = ?`, p_alert, p_chat);
      if (!row) return false;
      const statements = [
        st('INSERT INTO hm_feedback (alert_id, verdict, created_ms) VALUES (?, ?, ?)', p_alert, p_verdict, now()),
        st('UPDATE hm_meters SET alert_state = ? WHERE id = ?', str(p_alert_state), row.id),
      ];
      if (p_mute_ms != null) statements.push(st('UPDATE hm_owners SET muted_until_ms = ? WHERE telegram_chat_id = ?', p_mute_ms, p_chat));
      await batch(statements);
      return true;
    },

    // ---------- Tozalash (Cron, har kuni) ----------

    async hm_cleanup() {
      const t = now();
      await batch([
        st('DELETE FROM hm_chunks WHERE start_ms < ?', t - 30 * DAY),
        st('DELETE FROM hm_event_days WHERE day_ms < ?', dayOf(t - 30 * DAY)),
        st('DELETE FROM hm_hourly_days WHERE day_ms < ?', dayOf(t - 400 * DAY)),
        st('DELETE FROM hm_alerts WHERE resolved_ms < ?', t - 180 * DAY),
        st('DELETE FROM hm_link_codes WHERE expires_ms < ?', t - DAY),
        st('DELETE FROM hm_rate WHERE window_start < ?', t - 2 * DAY),
        st('DELETE FROM hm_sessions WHERE expires_ms < ?', t),
        st('DELETE FROM hm_tg_reg WHERE expires_ms < ?', t),
        st('DELETE FROM hm_login_codes WHERE expires_ms < ?', t),
        st('DELETE FROM hm_pair_codes WHERE expires_ms < ?', t),
      ]);
      return null;
    },
  };

  const db = {
    async rpc(name, args = {}) {
      if (!Object.hasOwn(rpc, name)) throw new Error(`rpc ${name}: topilmadi`);
      return rpc[name](args);
    },
  };

  // Supabase Auth o'rniga: login (email ko'rinishida) + parol xeshi, sessiya tokeni.
  const auth = {
    /** @returns {Promise<string|null>} foydalanuvchi id; login band bo'lsa null */
    async createUser(email, password) {
      const id = crypto.randomUUID();
      const row = await one(
        'INSERT INTO hm_users (id, email, pass_hash, created_ms) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO NOTHING RETURNING id',
        id, email, await hashPassword(password, iterations), now());
      return row?.id ?? null;
    },

    async signIn(email, password) {
      const user = await one('SELECT id, pass_hash FROM hm_users WHERE email = ?', email);
      if (!user || !await verifyPassword(password, user.pass_hash)) return null;
      return auth.createSession(user.id);
    },

    /** Parolsiz sessiya: faqat tekshirilgan yo'l uchun (bir martalik kod). */
    async createSession(userId) {
      const token = randomBase64Url(32);
      await st('INSERT INTO hm_sessions (token_hash, user_id, expires_ms) VALUES (?, ?, ?)',
        await sha256Hex(token), userId, now() + SESSION_S * 1000).run();
      return { token, expiresIn: SESSION_S, userId };
    },

    async getUserId(token) {
      if (typeof token !== 'string' || !token) return null;
      const row = await one('SELECT user_id FROM hm_sessions WHERE token_hash = ? AND expires_ms > ?', await sha256Hex(token), now());
      return row?.user_id ?? null;
    },

    async deleteUser(id) {
      await st('DELETE FROM hm_users WHERE id = ?', id).run();
    },
  };

  return { db, auth };
}
