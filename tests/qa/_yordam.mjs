// QA audit: umumiy yordamchilar (Node, brauzersiz). Hech qanday ishlab chiqarish kodi o‘zgartirilmaydi.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ILDIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const oqiJson = (yol) => JSON.parse(readFileSync(path.join(ILDIZ, yol), 'utf8'));
export const uyReja = () => oqiJson('uy/house.json');
export const sxemaIdlar = () => oqiJson('uy/schemes/royxat.json').sxemalar;
export const nusxa = (x) => JSON.parse(JSON.stringify(x));

/** localStorage o‘rnini bosuvchi xotira. opt.quota — setItem QuotaExceededError tashlaydi; opt.taqiqlangan — har qanday murojaat SecurityError. */
export function xotira(opt = {}) {
  const m = new Map();
  const xato = (nom) => { const e = new Error(nom); e.name = nom; return e; };
  return {
    getItem: (k) => { if (opt.taqiqlangan) throw xato('SecurityError'); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (opt.taqiqlangan) throw xato('SecurityError'); if (opt.quota) throw xato('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: (k) => { if (opt.taqiqlangan) throw xato('SecurityError'); m.delete(k); },
    get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, _m: m,
  };
}
