// Cloudflare D1 o'rniga sinov uchun: Node'ning o'rnatilgan SQLite'i (node:sqlite) ustida D1 API.
// Faqat server ishlatadigan qismi: prepare().bind().all()/first()/run() va batch().
// D1 ham SQLite, shuning uchun SQL (json_each, RETURNING, partial index, upsert) aynan shu yerda sinaladi.
import { DatabaseSync } from 'node:sqlite';

const value = (v) => {
  if (v === undefined) throw new Error('D1_TYPE_ERROR: undefined qiymat bog‘lanmaydi');
  return typeof v === 'boolean' ? Number(v) : v;
};
const plain = (row) => (row ? { ...row } : null);

export function createD1(sqlite = new DatabaseSync(':memory:')) {
  sqlite.exec('PRAGMA foreign_keys = ON'); // D1'da standart yoqilgan
  const stats = { written: 0, read: 0, queries: 0 };

  class Statement {
    constructor(sql, args = []) {
      this.sql = sql;
      this.args = args;
    }

    bind(...args) {
      return new Statement(this.sql, args.map(value));
    }

    exec() {
      stats.queries++;
      const before = sqlite.prepare('SELECT total_changes() AS n').get().n;
      const statement = sqlite.prepare(this.sql);
      const results = statement.all(...this.args).map(plain); // SELECT, RETURNING va oddiy yozuv uchun bir xil
      const changes = sqlite.prepare('SELECT total_changes() AS n').get().n - before;
      stats.written += changes;
      stats.read += results.length;
      return { results, meta: { changes } };
    }

    async all() {
      return this.exec();
    }

    async first() {
      return this.exec().results[0] ?? null;
    }

    async run() {
      return this.exec();
    }
  }

  return {
    sqlite,
    stats,
    prepare: (sql) => new Statement(sql),
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((s) => s.exec());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
  };
}
