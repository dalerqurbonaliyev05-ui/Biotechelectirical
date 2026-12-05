// QA-053 regressiya: imtihon taymeri faol vaqtni yig‘adi; pauzada (ko‘rinmas tab, sessiya pauzasi, «Davom etish» kutilmoqda) vaqt ketmaydi;
// tizim soati o‘zgarishi ta’sir qilmaydi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Taymer } from '../../uy/src/rooms/taymer.js';

const soat = () => { const s = { ms: 1000 }; s.now = () => s.ms; return s; };

test('faol vaqt: soniyalar ketadi, qolgan = limit − sarf', () => {
  const s = soat(); const t = new Taymer(600, { soat: s.now });
  assert.equal(t.qolgan(), 600);
  s.ms += 30000;
  assert.equal(t.qolgan(), 570);
  assert.equal(t.tugadi(), false);
});

test('QA-053: pauzada vaqt ketmaydi (3 s pauza → qolgan vaqt o‘zgarmaydi); davomida yana ketadi', () => {
  const s = soat(); const t = new Taymer(600, { soat: s.now });
  s.ms += 10000; t.pauza('sessiya');
  const q0 = t.qolgan();
  s.ms += 3000;
  assert.equal(t.qolgan(), q0, 'pauzada ayirma 0');
  s.ms += 3_600_000; // bir soat pauzada — imtihon tugab qolmaydi
  assert.equal(t.tugadi(), false);
  assert.equal(t.qolgan(), 590);
  t.davom('sessiya');
  s.ms += 5000;
  assert.equal(t.qolgan(), 585);
});

test('bir nechta sabab: ko‘rinmas tab + «Davom etish» kutilmoqda — ikkalasi yechilgunicha vaqt ketmaydi', () => {
  const s = soat(); const t = new Taymer(600, { soat: s.now });
  t.pauza('korinmas'); t.pauza('sessiya');
  s.ms += 5000;
  t.davom('korinmas'); // tab qaytdi, lekin foydalanuvchi hali «Davom etish» bosmadi
  s.ms += 5000;
  assert.equal(t.qolgan(), 600);
  assert.equal(t.pauzadami(), true);
  t.davom('sessiya'); // «Davom etish» bosildi
  s.ms += 2000;
  assert.equal(t.qolgan(), 598);
});

test('takroriy pauza/davom xavfsiz: ikki marta pauza vaqtni ikki marta yig‘maydi; sababsiz davom hech narsa buzmaydi', () => {
  const s = soat(); const t = new Taymer(100, { soat: s.now });
  s.ms += 4000; t.pauza('a'); t.pauza('a'); s.ms += 4000;
  t.davom('yoq'); // boshqa sabab — pauza hali bor
  s.ms += 4000;
  assert.equal(t.sarfS(), 4);
  t.davom('a'); t.davom('a');
  s.ms += 1000;
  assert.equal(t.sarfS(), 5);
});

test('boshlang‘ich pauza (tab fonda ochilgan) — vaqt ketmaydi; vaqt tugasa tugadi() = true', () => {
  const s = soat(); const t = new Taymer(60, { soat: s.now, pauzada: ['korinmas'] });
  s.ms += 100000;
  assert.equal(t.qolgan(), 60);
  t.davom('korinmas');
  s.ms += 61000;
  assert.equal(t.tugadi(), true);
  assert.ok(t.qolgan() < 0);
});

test('tizim soati (Date.now) o‘zgarsa ham taymer o‘zgarmaydi — monoton soat ishlatiladi', () => {
  const eski = Date.now;
  const s = soat(); const t = new Taymer(600, { soat: s.now });
  try {
    Date.now = () => eski() + 86_400_000; // soat bir kun oldinga surildi
    s.ms += 1000;
    assert.equal(t.qolgan(), 599);
    Date.now = () => eski() - 86_400_000; // orqaga
    s.ms += 1000;
    assert.equal(t.qolgan(), 598);
  } finally { Date.now = eski; }
});

test('standart soat — performance.now (monoton)', () => {
  const t = new Taymer(60);
  const a = t.sarfS();
  assert.ok(a >= 0 && a < 1);
});
