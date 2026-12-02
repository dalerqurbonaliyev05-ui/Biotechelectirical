// ProgressStore: localStorage adapteri (uy:progress:v1), saqlanish, buzuq qiymatda xavfsiz tiklash, reset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgressStore, LocalStorageAdapter, PROGRESS_KALIT, tahlil } from '../../uy/src/progress.js';

class SoxtaStorage {
  constructor(d = {}) { this.d = { ...d }; }
  getItem(k) { return k in this.d ? this.d[k] : null; }
  setItem(k, v) { this.d[k] = String(v); }
  removeItem(k) { delete this.d[k]; }
}

test('ProgressStore: bo‘sh — boshlang‘ich; xona tugadi — eng yaxshi ball/vaqt, urinishlar; qayta o‘qilganda saqlangan', () => {
  const s = new SoxtaStorage();
  const p = new ProgressStore(new LocalStorageAdapter(s));
  assert.deepEqual(p.get(), { v: 1, xonalar: {}, oxirgi: null });
  p.xonaTugadi('r1', { ball: 80, vaqt: 120, xato: 2 });
  p.xonaTugadi('r1', { ball: 70, vaqt: 90, xato: 3 });
  p.oxirgiXona('r1');
  const q = new ProgressStore(new LocalStorageAdapter(s)).get(); // sahifa yangilandi
  assert.equal(q.xonalar.r1.tugadi, true);
  assert.equal(q.xonalar.r1.engYaxshiBall, 80);
  assert.equal(q.xonalar.r1.engYaxshiVaqt, 90);
  assert.equal(q.xonalar.r1.urinish, 2);
  assert.equal(q.oxirgi, 'r1');
  assert.ok(PROGRESS_KALIT in s.d && PROGRESS_KALIT === 'uy:progress:v1');
});

test('ProgressStore: buzuq JSON, eski versiya, noto‘g‘ri tur — xavfsiz tiklanadi (yiqilmaydi)', () => {
  for (const xom of ['{buzuq', '[]', '{"v":0,"xonalar":{}}', '{"v":1,"xonalar":5}', 'null', '"satr"']) {
    const s = new SoxtaStorage({ [PROGRESS_KALIT]: xom });
    const p = new ProgressStore(new LocalStorageAdapter(s));
    assert.deepEqual(p.get(), { v: 1, xonalar: {}, oxirgi: null }, xom);
    assert.equal(p.tiklandi, true, `${xom}: tiklandi`);
  }
  assert.deepEqual(tahlil('{"v":1,"xonalar":{"a":{"tugadi":true,"ball":"x"}},"oxirgi":7}').holat, { v: 1, xonalar: { a: { tugadi: true, ball: null, engYaxshiBall: null, engYaxshiVaqt: null, xato: null, urinish: 0 } }, oxirgi: null });
});

test('ProgressStore: localStorage yopiq (throw) — xotirada ishlaydi; reset tozalaydi; get — nusxa', () => {
  const yopiq = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); }, removeItem() { throw new Error('x'); } };
  const p = new ProgressStore(new LocalStorageAdapter(yopiq));
  p.xonaTugadi('r1', { ball: 50, vaqt: 10, xato: 0 });
  assert.equal(p.get().xonalar.r1.tugadi, true);
  const g = p.get(); g.xonalar.r1.tugadi = false;
  assert.equal(p.get().xonalar.r1.tugadi, true);
  const s = new SoxtaStorage();
  const q = new ProgressStore(new LocalStorageAdapter(s));
  q.xonaTugadi('r1', { ball: 1, vaqt: 1, xato: 0 });
  q.reset();
  assert.deepEqual(q.get().xonalar, {});
  assert.equal(PROGRESS_KALIT in s.d, false);
});


test('v2: idKochir — sxema id dan lab-N ga, oxirgi xona ham; yangi id dagi yozuv ustidan yozilmaydi', () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  st.setItem('uy:progress:v1', JSON.stringify({ v: 1, oxirgi: 'yoritish-02', xonalar: { 'yoritish-02': { tugadi: true, ball: 80 }, 'motor-01': { tugadi: true, ball: 70 }, 'lab-4': { tugadi: true, ball: 95 } } }));
  const p = new ProgressStore(new LocalStorageAdapter(st));
  const h = p.idKochir({ 'yoritish-02': 'lab-1', 'motor-01': 'lab-4' });
  assert.equal(h.oxirgi, 'lab-1');
  assert.equal(h.xonalar['lab-1'].ball, 80);
  assert.equal(h.xonalar['lab-4'].ball, 95);
  assert.equal(h.xonalar['yoritish-02'], undefined);
  assert.equal(h.xonalar['motor-01'], undefined);
  assert.equal(JSON.parse(m.get('uy:progress:v1')).oxirgi, 'lab-1');
});
