// CSV → Reading. Brauzerda ham, Node'da ham ishlaydi.
// Birinchi qator — ustun nomlari: `ts` va `p_w` majburiy; `v_v`, `i_a`, `f_hz`, `deviceId` ixtiyoriy.
// Ajratuvchi: vergul, nuqtali vergul yoki tab. Oxirgi ikkitasida kasr vergul bilan ham bo'ladi (Excel).
import { validateReading } from '../engine/clean.js';
import { CONFIG } from '../engine/config.js';

const COLUMNS = {
  ts: ['ts', 'time', 'timestamp', 'vaqt'],
  p_w: ['p_w', 'power_w', 'quvvat_w'],
  v_v: ['v_v', 'voltage_v', 'kuchlanish_v'],
  i_a: ['i_a', 'current_a'],
  f_hz: ['f_hz', 'freq_hz'],
  deviceId: ['deviceid', 'device_id', 'qurilma'],
};
const NUMBERS = ['p_w', 'v_v', 'i_a', 'f_hz'];

const cell = (text) => text.trim().replace(/^"(.*)"$/, '$1').trim();

/** Vaqt zonasi yozilmagan bo'lsa, Toshkent vaqti (UTC+5) deb olinadi. */
function parseTime(text) {
  const local = text.match(/^(\d{2})\.(\d{2})\.(\d{4})[ T](\d{2}:\d{2}(?::\d{2})?)$/);
  const value = local ? `${local[3]}-${local[2]}-${local[1]}T${local[4]}` : text.replace(' ', 'T');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return { ts: value, assumed: false };
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(value)) return { ts: value, assumed: false };
  const minutes = CONFIG.tzOffsetMin;
  const two = (n) => String(n).padStart(2, '0');
  return { ts: `${value}+${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`, assumed: true };
}

/**
 * @returns {{readings: object[], errors: {line:number, reason:string}[], assumedTz: boolean}}
 * readings — vaqt bo'yicha tartiblangan, `meterId` siz.
 */
export function parseCsv(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  const header = lines[0] ?? '';
  const separator = [';', '\t', ','].find((s) => header.includes(s)) ?? ',';
  const names = header.split(separator).map((name) => cell(name).toLowerCase());
  const index = Object.fromEntries(Object.entries(COLUMNS).map(([field, aliases]) => [field, names.findIndex((n) => aliases.includes(n))]));
  if (index.ts < 0 || index.p_w < 0) throw new Error('Birinchi qatorda kamida “ts” va “p_w” ustunlari bo‘lishi kerak.');

  const readings = [];
  const errors = [];
  let assumedTz = false;
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const cells = lines[i].split(separator).map(cell);
    const time = parseTime(cells[index.ts] ?? '');
    const reading = { ts: time.ts };
    for (const field of NUMBERS) {
      let value = cells[index[field]];
      if (value === undefined || value === '') continue;
      if (separator !== ',') value = value.replace(',', '.');
      reading[field] = Number(value);
    }
    if (index.deviceId >= 0 && cells[index.deviceId]) reading.deviceId = cells[index.deviceId];
    const reason = validateReading({ ...reading, meterId: 'csv' });
    if (reason) errors.push({ line: i + 1, reason });
    else {
      readings.push(reading);
      assumedTz ||= time.assumed;
    }
  }
  readings.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  return { readings, errors, assumedTz };
}

/**
 * CSV faylni manba adapteri sifatida (adapters/index.js: SourceAdapter).
 * @param {{shiftToMs?: number, batchSize?: number}} [options]
 *   shiftToMs — vaqtlarni oxirgi o'qish shu ondagi bo'ladigan qilib suradi (eski yozuvni sinash uchun).
 */
export function csvReplay(text, { shiftToMs = null, batchSize = 500 } = {}) {
  const parsed = parseCsv(text);
  let { readings } = parsed;
  if (shiftToMs != null && readings.length) {
    const delta = shiftToMs - Date.parse(readings.at(-1).ts);
    readings = readings.map((r) => ({ ...r, ts: new Date(Date.parse(r.ts) + delta).toISOString() }));
  }
  return {
    ...parsed,
    readings,
    async *batches() {
      for (let i = 0; i < readings.length; i += batchSize) yield readings.slice(i, i + batchSize);
    },
  };
}
