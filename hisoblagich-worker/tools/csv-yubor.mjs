// CSV faylni serverga yuboradi:  node csv-yubor.mjs fayl.csv --url https://energyvibe.uz/api/ingest [--hozirga]
// API kalit faqat HM_API_KEY muhit o'zgaruvchisidan olinadi (buyruq qatoriga yozilmaydi).
// --hozirga: vaqtlarni oxirgi o'qish hozirga to'g'ri keladigan qilib suradi (eski yozuv bilan sinash uchun).
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { csvReplay } from '../../hisoblagich/adapters/csv-replay.js';
import { pushReadings } from '../../hisoblagich/adapters/http-push.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { url: { type: 'string' }, hozirga: { type: 'boolean' } },
});
const apiKey = process.env.HM_API_KEY;

if (!positionals[0] || !values.url || !apiKey) {
  console.error('Kerak: fayl.csv, --url <.../api/ingest> va HM_API_KEY muhit o‘zgaruvchisi.');
  process.exit(1);
}
const url = new URL(values.url);
if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
  console.error('Kalit ochiq ketmasligi uchun manzil https bo‘lishi kerak.');
  process.exit(1);
}

try {
  const source = csvReplay(readFileSync(positionals[0], 'utf8'), { shiftToMs: values.hozirga ? Date.now() : null });
  console.log(`Fayldan: ${source.readings.length} ta o‘qish, ${source.errors.length} ta yaroqsiz qator.`);
  for (const e of source.errors.slice(0, 5)) console.log(`  ${e.line}-qator: ${e.reason}`);
  if (source.assumedTz) console.log('Vaqt zonasi yozilmagan: Toshkent vaqti (UTC+5) deb olindi.');

  const result = await pushReadings(source.batches(), {
    url: url.href,
    apiKey,
    onProgress: (t) => process.stdout.write(`\rYuborildi: ${t.sent}`),
  });
  console.log(`\nYangi: ${result.inserted}, takror: ${result.duplicates}, rad etildi: ${result.rejected.length}`);
  for (const r of result.rejected.slice(0, 5)) console.log(`  ${r.index + 1}-o‘qish: ${r.reason}`);
} catch (error) {
  console.error(`\n${error.message}`);
  process.exit(1);
}
