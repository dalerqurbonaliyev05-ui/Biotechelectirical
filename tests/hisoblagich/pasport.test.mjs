// 4-bosqich: kabinetda qurilma pasporti (model, cos φ) va ulanish turi (1 / 3 faza, avtomatik).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBase, fakeTelegram, CONFIG, post } from './_baza.mjs';
import { handleAccount, cleanDevices } from '../../hisoblagich-worker/src/hm/account.mjs';
import { handleIngest } from '../../hisoblagich-worker/src/hm/ingest.mjs';
import { TelegramNotifier } from '../../hisoblagich-worker/src/hm/telegram.mjs';
import { START, MIN } from './_yordam.mjs';

async function world() {
  const base = await createBase();
  const tg = fakeTelegram();
  const deps = { ...base, config: { ...CONFIG, evalGapS: 0, maxPerOwner: 4 }, api: tg.api, notifier: new TelegramNotifier(tg.api), log: () => {} };
  const call = async (body, token) => {
    const response = await handleAccount(post('/api/hm', body, { 'x-real-ip': '10.0.0.1', ...(token && { authorization: `Bearer ${token}` }) }), deps);
    return { status: response.status, ...await response.json() };
  };
  const ingest = async (key, body, now) => {
    const response = await handleIngest(post('/api/ingest', body, { authorization: `Bearer ${key}` }), { ...deps, now });
    return { status: response.status, ...await response.json() };
  };
  const { token } = await call({ action: 'register', login: 'pasport', password: 'parol-12345', name: 'Sinov', phone: '901234599', consent: true });
  return { ...base, call, ingest, token };
}

test('cleanDevices: model va cos φ tekshiriladi, bo‘sh qoldirilsa null', () => {
  const [a, b] = cleanDevices([
    { kind: 'karcher', nominalW: 1800, model: '  Kärcher K5  ', ratedPf: '0.834' },
    { kind: 'kettle', nominalW: 2000, model: '', ratedPf: '' },
  ]);
  assert.equal(a.model, 'Kärcher K5');
  assert.equal(a.rated_pf, 0.83);
  assert.equal(b.model, null);
  assert.equal(b.rated_pf, null);
  assert.throws(() => cleanDevices([{ kind: 'kettle', ratedPf: 1.4 }]), /PF/);
  assert.throws(() => cleanDevices([{ kind: 'kettle', ratedPf: 0.1 }]), /PF/);
  assert.equal(cleanDevices([{ kind: 'kettle', model: 'x'.repeat(100) }])[0].model.length, 60);
});

test('kabinet: pasport saqlanadi, yangilanadi va tahlilga ratedPf bo‘lib boradi', async () => {
  const w = await world();
  const meter = await w.call({ action: 'meterCreate', label: 'Uy', devices: [{ kind: 'karcher', nominalW: 1800, model: 'K5', ratedPf: 0.82 }] }, w.token);
  assert.equal(meter.status, 200);
  let me = await w.call({ action: 'me' }, w.token);
  assert.deepEqual(me.meters[0].devices.map((d) => [d.kind, d.model, d.rated_pf]), [['karcher', 'K5', 0.82]]);

  const upd = await w.call({ action: 'meterUpdate', meter: meter.id, devices: [{ kind: 'karcher', nominalW: 1800, model: 'K5 Premium', ratedPf: '' }, { kind: 'kettle' }] }, w.token);
  assert.equal(upd.status, 200);
  me = await w.call({ action: 'me' }, w.token);
  const byKind = Object.fromEntries(me.meters[0].devices.map((d) => [d.kind, d]));
  assert.equal(byKind.karcher.model, 'K5 Premium');
  assert.equal(byKind.karcher.rated_pf, null);
  assert.equal(byKind.kettle.model, null);

  const bad = await w.call({ action: 'meterUpdate', meter: meter.id, devices: [{ kind: 'kettle', ratedPf: 5 }] }, w.token);
  assert.equal(bad.status, 400);
});

test('snapshot: L1–L3 kelsa "3 faza", oddiy o‘qishda "1 faza"', async () => {
  const w = await world();
  const three = await w.call({ action: 'meterCreate', label: 'Sex', devices: [] }, w.token);
  const one = await w.call({ action: 'meterCreate', label: 'Uy', devices: [] }, w.token);
  assert.equal(three.status, 200, JSON.stringify(three));
  assert.equal(one.status, 200, JSON.stringify(one));
  const ts = (ms) => new Date(ms).toISOString();
  const rows3 = [];
  const rows1 = [];
  for (let s = 0; s < 120; s++) {
    const ms = START + s * 1000;
    for (const phase of ['L1', 'L2', 'L3']) rows3.push({ deviceId: phase, ts: ts(ms), p_w: 200, v_v: 228, pf: 0.9 });
    rows1.push({ ts: ts(ms), p_w: 300, v_v: 226 });
  }
  const now = START + 3 * MIN;
  assert.equal((await w.ingest(three.apiKey, rows3, now)).status, 200);
  assert.equal((await w.ingest(one.apiKey, rows1, now)).status, 200);
  const me = await w.call({ action: 'me' }, w.token);
  const supply = Object.fromEntries(me.meters.map((m) => [m.label, m.snapshot?.supply]));
  assert.deepEqual(supply.Sex, { phases: 3, auto: true, list: ['L1', 'L2', 'L3'] });
  assert.deepEqual(supply.Uy, { phases: 1, auto: true });
});
