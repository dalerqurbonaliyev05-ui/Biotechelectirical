// QA-030: yangi xona yuklanmasa foydalanuvchi bo‘sh ekranda qolmaydi — eski xona saqlanadi yoki qayta quriladi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomLoader } from '../../uy/src/xona-yuklash.js';

const quruvchiYarat = (qayd, xatoId) => async (id) => {
  if (id === xatoId) throw new Error(`${id}: 404`);
  qayd.push(`+${id}`);
  return { id, yoqot() { qayd.push(`-${id}`); } };
};

test('QA-030: tayyorla() xato bersa — eski xona YO‘QOTILMAYDI, joriy o‘zgarmaydi, xato uzatiladi', async () => {
  const qayd = [];
  const L = new RoomLoader({ qorayishMs: 0, quruvchi: quruvchiYarat(qayd), tayyorla: async (id) => { if (id === 'lab-2') throw new Error('schemes/x.json: 404'); } });
  await L.yukla('lab-1');
  await assert.rejects(L.yukla('lab-2'), /404/);
  assert.equal(L.joriy?.id, 'lab-1');
  assert.deepEqual(qayd, ['+lab-1'], 'lab-1 yo‘qotilmagan va qayta qurilmagan');
  assert.equal(L.band, false);
});

test('QA-030: quruvchi xato bersa (tayyorla o‘tgan) — oldingi xona qayta quriladi, xato uzatiladi', async () => {
  const qayd = [];
  const L = new RoomLoader({ qorayishMs: 0, quruvchi: quruvchiYarat(qayd, 'lab-2') });
  await L.yukla('lab-1');
  await assert.rejects(L.yukla('lab-2'), /404/);
  assert.equal(L.joriy?.id, 'lab-1', 'bo‘sh ekran emas');
  assert.deepEqual(qayd, ['+lab-1', '-lab-1', '+lab-1']);
  assert.equal(L.band, false);
});

test('QA-030: birinchi yuklashda xato — tiklanadigan xona yo‘q, joriy null, band bo‘shaydi', async () => {
  const L = new RoomLoader({ qorayishMs: 0, quruvchi: quruvchiYarat([], 'lab-1') });
  await assert.rejects(L.yukla('lab-1'));
  assert.equal(L.joriy, null); assert.equal(L.band, false);
});

test('QA-030: muvaffaqiyatli o‘tish o‘zgarmagan — bir vaqtda bitta xona', async () => {
  const qayd = [];
  const L = new RoomLoader({ qorayishMs: 0, quruvchi: quruvchiYarat(qayd), tayyorla: async () => {} });
  await L.yukla('lab-1'); await L.yukla('lab-2');
  assert.deepEqual(qayd, ['+lab-1', '-lab-1', '+lab-2']);
  assert.deepEqual(L.hisob, { yaratildi: 2, tozalandi: 1 });
});
