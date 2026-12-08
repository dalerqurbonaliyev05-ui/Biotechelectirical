// Server testlari uchun baza: haqiqiy migratsiyalar PGlite (Postgres, WASM) ga qo'llanadi,
// `db.rpc` esa PostgREST kabi nomlangan parametrlar bilan funksiyani chaqiradi.
// Supabase'ning o'zi emas: faqat rollar va auth.users o'rnini bosuvchi minimal qism yaratiladi.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS = new URL('../../hisoblagich-server/supabase/migrations/', import.meta.url);

export async function createBase() {
  const pg = new PGlite();
  await pg.exec(`
    create role anon; create role authenticated; create role service_role;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
  `);
  // 0003 pg_cron talab qiladi — lokal bazada yo'q.
  for (const file of ['0001_hm_schema.sql', '0002_hm_functions.sql']) {
    await pg.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }

  const signatures = new Map();
  async function signature(name) {
    if (!signatures.has(name)) {
      const { rows } = await pg.query(
        `select p.proargnames as names,
                array(select format_type(t, null) from unnest(p.proargtypes::oid[]) with ordinality u(t, i) order by i) as types,
                format_type(p.prorettype, null) as returns
         from pg_proc p where p.proname = $1 and p.pronamespace = 'public'::regnamespace`, [name]);
      if (rows.length !== 1) throw new Error(`funksiya topilmadi: ${name}`);
      signatures.set(name, rows[0]);
    }
    return signatures.get(name);
  }

  const db = {
    async rpc(name, args) {
      const { names, types, returns } = await signature(name);
      const given = Object.keys(args).sort();
      if (given.join() !== [...(names ?? [])].sort().join()) throw new Error(`${name}: parametrlar mos emas (${given})`);
      const values = names.map((key, i) => {
        const value = args[key];
        if (value == null) return null;
        return types[i] === 'jsonb' ? JSON.stringify(value) : value;
      });
      const call = names.map((key, i) => `${key} => $${i + 1}::${types[i]}`).join(', ');
      const { rows } = await pg.query(`select public.${name}(${call}) as r`, values);
      return returns === 'void' ? null : rows[0].r;
    },
  };

  const users = new Map(); // email → {id, password}
  const tokens = new Map();
  const auth = {
    async createUser(email, password) {
      if (users.has(email)) return null;
      const id = randomUUID();
      await pg.query('insert into auth.users (id) values ($1)', [id]);
      users.set(email, { id, password });
      return id;
    },
    async signIn(email, password) {
      const user = users.get(email);
      if (!user || user.password !== password) return null;
      const token = randomUUID();
      tokens.set(token, user.id);
      return { token, expiresIn: 3600, userId: user.id };
    },
    async getUserId(token) {
      return tokens.get(token) ?? null;
    },
    async deleteUser(id) {
      await pg.query('delete from auth.users where id = $1', [id]);
      for (const [email, user] of users) if (user.id === id) users.delete(email);
      for (const [token, userId] of tokens) if (userId === id) tokens.delete(token);
    },
  };

  const rows = async (sql, params) => (await pg.query(sql, params)).rows;
  return { pg, db, auth, rows };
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
