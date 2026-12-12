// RoomLoader: bir vaqtda bitta xona, o‘tishda oldingisi tozalanadi, VR holati uzatiladi, band holat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomLoader } from '../../uy/src/xona-yuklash.js';

test('RoomLoader: bir vaqtda bitta xona; o‘tishda oldingisi tozalanadi; VR holati uzatiladi; 10× oldinga-orqaga', async () => {
  const tirik = new Set();
  const jurnal = [];
  const quruvchi = async (id, { vrHolat }) => {
    const x = { id, yoqot() { tirik.delete(x); jurnal.push(`-${id}`); }, vrChiq: () => ({ uygoq: 'U', dan: id }) };
    tirik.add(x); jurnal.push(`+${id}${vrHolat ? `<${vrHolat.dan}` : ''}`);
    return x;
  };
  const parda = { qadam: [], qora(v) { this.qadam.push(v ? 'Q' : 'q'); }, yuklanmoqda(m) { this.qadam.push(m ? 'Y' : 'y'); } };
  const L = new RoomLoader({ quruvchi, parda, qorayishMs: 0 });
  await L.yukla('hall');
  for (let i = 0; i < 10; i++) { await L.yukla('r1'); await L.yukla('hall'); }
  assert.equal(tirik.size, 1, 'faqat bitta xona tirik');
  assert.equal(L.joriy.id, 'hall');
  assert.deepEqual(L.hisob, { yaratildi: 21, tozalandi: 20 });
  assert.deepEqual(jurnal.slice(0, 4), ['+hall', '-hall', '+r1<hall', '-r1']);
  assert.equal(parda.qadam.at(-1), 'q', 'parda oxirida ochiladi');
  L.yoqot();
  assert.equal(tirik.size, 0);
});

test('RoomLoader: o‘tish davomida ikkinchi so‘rov e’tiborsiz; quruvchi xato bersa band holat bo‘shaydi', async () => {
  let ruxsat;
  // QA-030 dan keyin: xato bo‘lsa oldingi xona ('a') qayta quriladi — soxta quruvchi takroriy qurilishni darhol bajaradi
  const L = new RoomLoader({ qorayishMs: 0, quruvchi: (id) => (id === 'xato' ? Promise.reject(new Error('yuklanmadi')) : ruxsat ? Promise.resolve({ id, yoqot() {} }) : new Promise((r) => { ruxsat = () => r({ id, yoqot() {} }); })) });
  const p = L.yukla('a');
  assert.equal(await L.yukla('b'), false);
  ruxsat(); await p;
  assert.equal(L.joriy.id, 'a');
  await assert.rejects(L.yukla('xato'));
  assert.equal(L.band, false);
  assert.equal(L.joriy.id, 'a', 'QA-030: oldingi xona tiklandi');
});
