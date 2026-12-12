// Server testlari uchun baza: haqiqiy D1 migratsiyasi Node'ning SQLite'iga (D1 ham SQLite) qo'llanadi,
// `db`/`auth` esa Worker'dagi bilan aynan bir xil qatlam (hisoblagich-worker/src/d1-store.js).
import { readFileSync, readdirSync } from 'node:fs';
import { createD1 } from './_d1.mjs';
import { createD1Store } from '../../hisoblagich-worker/src/d1-store.js';

const MIGRATIONS = new URL('../../hisoblagich-worker/migrations/', import.meta.url);

// Faqat sinovlarda: paketlangan jadvallarni oddiy qatorlar ko'rinishida o'qish uchun.
const VIEWS = `
  CREATE VIEW hm_readings AS
    SELECT c.meter_id, j.value ->> 0 AS ts, c.device_key, j.value ->> 1 AS p_w
    FROM hm_chunks c, json_each(c.data) j;
  CREATE VIEW hm_readings_hourly AS
    SELECT d.meter_id, CAST(h.key AS INTEGER) AS hour, x.key AS device_key, x.value ->> 0 AS n
    FROM hm_hourly_days d, json_each(d.data) h, json_each(h.value) x;
  CREATE VIEW hm_events AS
    SELECT d.meter_id, j.value ->> 0 AS ts_on, j.value ->> 1 AS ts_off, j.value ->> 2 AS device_key
    FROM hm_event_days d, json_each(d.data) j;
`;
const JSON_COLUMNS = new Set(['snapshot', 'engine_state', 'alert_state', 'baseline_json', 'reason_json', 'text_json']);

export async function createBase({ iterations = 1000 } = {}) {
  const d1 = createD1();
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    d1.sqlite.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }
  d1.sqlite.exec(VIEWS);
  // Sinovda parol xeshi tezroq (Worker'da 100 000 iteratsiya).
  const { db, auth } = createD1Store(d1, { iterations });

  /** PostgreSQL uslubidagi $1 parametrlari ham qabul qilinadi; JSON ustunlar obyektga aylanadi. */
  async function rows(sql, params = []) {
    const { results } = await d1.prepare(sql.replace(/\$(\d+)/g, '?$1')).bind(...params).all();
    return results.map((row) => Object.fromEntries(Object.entries(row)
      .map(([k, v]) => [k, JSON_COLUMNS.has(k) && typeof v === 'string' ? JSON.parse(v) : v])));
  }
  const exec = (sql, params = []) => d1.prepare(sql).bind(...params).run();

  return { d1, db, auth, rows, exec };
}

/** Telegram o'rniga: chaqiruvlarni yig'adi. */
export function fakeTelegram() {
  const calls = [];
  let reply = { ok: true, status: 200, description: '' };
  return {
    calls,
    fail(status, description = 'xato') { reply = { ok: false, status, description }; },
    recover() { reply = { ok: true, status: 200, description: '' }; },
    texts: () => calls.filter((c) => c.method === 'sendMessage').map((c) => c.body.text),
    api: {
      async call(method, body) {
        calls.push({ method, body });
        return reply;
      },
    },
  };
}

export const CONFIG = {
  registrationOpen: true, maxMeters: 5, maxPerOwner: 1, evalGapS: 300,
  botToken: 'test-token', botUsername: 'sinov_bot', webhookSecret: 'sinov-sir',
};

export const post = (path, body, headers = {}) => new Request(`http://localhost${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
