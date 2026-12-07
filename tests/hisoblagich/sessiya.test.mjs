// Sahifa ortidagi sessiya: nosozlik inyektori → xabar → javob → orqaga qaytarish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session, faultOptions, localMidnight } from '../../hisoblagich/ui/session.js';

const H = 3600000;
const todayMs = localMidnight(Date.parse('2026-06-07T12:00:00+05:00'));

test('nosozliklar ro‘yxati uyga va manbaga mos', () => {
  const types = (house, source) => faultOptions(house, source).map((f) => f.type);
  assert.ok(!types('uy-1', 'aggregate').includes('ac.weakCapacitor'));
  assert.ok(types('uy-2', 'aggregate').includes('ac.weakCapacitor'));
  assert.ok(!types('uy-1', 'submeter').includes('house.looseContact'));
});

test('sog‘lom uyda xabar yo‘q; nasos qisqa sikli → xabar → javob → qaytarish', () => {
  const session = new Session({ houseId: 'uy-1', todayMs });
  let snap = session.snapshot();
  assert.equal(snap.now, session.liveStart);
  assert.ok(snap.learning.ready);
  assert.equal(snap.messages.length, 0);
  assert.ok(snap.series.length > 100 && snap.series.length <= 361);
  assert.ok(snap.todayKwh > 0);

  session.inject('pump.shortCycling', 1);
  session.seek(session.now + 12 * H);
  snap = session.snapshot();
  const first = snap.messages.find((m) => /tez-tez/.test(m.message.title));
  assert.ok(first, 'xabar kelishi kerak');
  assert.ok(snap.devices.find((d) => d.id === 'pump').level !== 'green');

  session.feedback(first.id, 'ack');
  assert.equal(session.snapshot().messages.find((m) => m.id === first.id).answered, 'ack');

  session.seek(session.liveStart);
  assert.equal(session.snapshot().messages.length, 0);
});

test('nom berish va tasdiqlash qayta hisobsiz ko‘rinadi', () => {
  const session = new Session({ houseId: 'uy-1', todayMs });
  session.rename('pump', 'Quduq nasosi');
  const pump = session.snapshot().devices.find((d) => d.id === 'pump');
  assert.equal(pump.label, 'Quduq nasosi');
  assert.equal(pump.confirmed, true);
});

test('15 daqiqalik o‘qishda sifat cheklangan deb ko‘rsatiladi', () => {
  const session = new Session({ houseId: 'uy-1', intervalS: 900, todayMs });
  const snap = session.snapshot(24 * H);
  assert.equal(snap.quality.tier, 'limited');
  assert.equal(snap.events.length, 0);
});
