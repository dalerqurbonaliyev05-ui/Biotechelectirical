// Manba adapterlari: CSV o'qish va HTTP orqali yuborish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, csvReplay } from '../../hisoblagich/adapters/csv-replay.js';
import { pushReadings } from '../../hisoblagich/adapters/http-push.js';
import { analyzeReadings } from '../../hisoblagich/ui/csv-analysis.js';
import { simulate } from '../../hisoblagich/sim/simulator.js';
import { SAMPLE_HOUSE } from '../../hisoblagich/sim/house.js';
import { START, HOUR } from './_yordam.mjs';

test('CSV: Excel ko‘rinishi (nuqtali vergul, kasr vergul, mahalliy vaqt)', () => {
  const { readings, errors, assumedTz } = parseCsv('﻿ts;p_w;v_v\r\n09.12.2026 10:00:10;1500,5;219,4\r\n2026-12-09 10:00:00;150;221\r\n');
  assert.deepEqual(errors, []);
  assert.equal(assumedTz, true);
  assert.deepEqual(readings.map((r) => [new Date(r.ts).toISOString(), r.p_w, r.v_v]), [
    ['2026-12-09T05:00:00.000Z', 150, 221],
    ['2026-12-09T05:00:10.000Z', 1500.5, 219.4],
  ]);
});

test('CSV: yaroqsiz qatorlar qator raqami va sababi bilan, bo‘sh quvvat nol deb olinmaydi', () => {
  const { readings, errors, assumedTz } = parseCsv([
    'ts,p_w,v_v,deviceId',
    '2026-12-09T05:00:00Z,100,220,fridge',
    '2026-12-09T05:00:10Z,,220,',
    '2026-12-09T05:00:20Z,-5,220,',
    'kecha,100,220,',
    '',
  ].join('\n'));
  assert.equal(readings.length, 1);
  assert.equal(readings[0].deviceId, 'fridge');
  assert.equal(assumedTz, false);
  assert.deepEqual(errors.map((e) => e.line), [3, 4, 5]);
  assert.throws(() => parseCsv('a,b\n1,2'), /ts/);
});

test('CSV adapteri: portsiyalar va vaqtni hozirga surish', async () => {
  const text = ['ts,p_w', ...Array.from({ length: 1201 }, (_, i) => `${new Date(START + i * 1000).toISOString()},100`)].join('\n');
  const now = START + 90 * 24 * HOUR;
  const source = csvReplay(text, { shiftToMs: now });
  const sizes = [];
  for await (const batch of source.batches()) sizes.push(batch.length);
  assert.deepEqual(sizes, [500, 500, 201]);
  assert.equal(Date.parse(source.readings.at(-1).ts), now);
  assert.equal(Date.parse(source.readings[0].ts), now - 1200 * 1000);
});

const reply = (status, body) => new Response(JSON.stringify(body), { status });

test('yuborish: 500 talab bo‘lib, kalit sarlavhada, rad etilganlar umumiy tartib raqami bilan', async () => {
  const requests = [];
  const send = async (url, options) => {
    const batch = JSON.parse(options.body);
    requests.push({ url, auth: options.headers.Authorization, size: batch.length });
    return reply(200, { inserted: batch.length - 1, duplicates: 0, rejected: [{ index: 1, reason: 'p_w manfiy' }] });
  };
  const result = await pushReadings([Array.from({ length: 700 }, () => ({ p_w: 1 }))], { url: 'http://x/api/ingest', apiKey: 'kalit', fetch: send });
  assert.deepEqual(requests.map((r) => r.size), [500, 200]);
  assert.equal(requests[0].auth, 'Bearer kalit');
  assert.equal(result.sent, 700);
  assert.equal(result.inserted, 698);
  assert.deepEqual(result.rejected.map((r) => r.index), [1, 501]);
});

test('yuborish: 429 va 500 da kutib qayta urinadi, 401 da darhol to‘xtaydi', async () => {
  const statuses = [429, 500, 200];
  const waits = [];
  const options = { url: 'u', apiKey: 'k', sleep: async (ms) => waits.push(ms) };
  const ok = await pushReadings([[{ p_w: 1 }]], {
    ...options,
    fetch: async () => {
      const status = statuses.shift();
      return reply(status, status === 200 ? { inserted: 1 } : { error: 'x' });
    },
  });
  assert.equal(ok.inserted, 1);
  assert.deepEqual(waits, [61000, 2000]);

  let calls = 0;
  await assert.rejects(pushReadings([[{ p_w: 1 }]], { ...options, fetch: async () => { calls++; return reply(401, { error: 'API kalit noto‘g‘ri' }); } }), /401.*kalit/);
  assert.equal(calls, 1);
  await assert.rejects(pushReadings([[{ p_w: 1 }]], { ...options, retries: 2, fetch: async () => { throw new TypeError('uzildi'); } }), /tarmoq/);
});

test('CSV tahlili: unutilgan dazmol topiladi, o‘rganish davri ochiq aytiladi', () => {
  const faults = [{ type: 'iron.leftOn', strength: 1, startMs: START + 14 * HOUR }];
  const { readings } = simulate({ startMs: START + 10 * HOUR, endMs: START + 18 * HOUR, intervalS: 10, seed: 7, house: SAMPLE_HOUSE, faults });
  const csv = ['ts,p_w,v_v', ...readings.map((r) => `${r.ts},${r.p_w},${r.v_v}`)].join('\n');
  const analysis = analyzeReadings(parseCsv(csv).readings, { registry: SAMPLE_HOUSE.devices });
  assert.equal(analysis.count, readings.length);
  assert.equal(analysis.intervalS, 10);
  assert.equal(analysis.learning.ready, false);
  const iron = analysis.episodes.filter((e) => /dazmol/i.test(e.text.title));
  assert.ok(iron.some((e) => e.level === 'red'), JSON.stringify(analysis.episodes.map((e) => e.text.title)));
  assert.equal(analyzeReadings([]), null);
});
