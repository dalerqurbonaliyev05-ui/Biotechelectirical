// VR da ekranni uyg‘oq tutish (engine/uygoq.js): native wakeLock va ko‘rinmas video zaxirasi — mock bilan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EkranUygoq } from '../../laboratoriya/engine/uygoq.js';

const oqi = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const kut = () => new Promise((r) => setTimeout(r, 0));

/** Soxta document: video/source elementlari, visibilitychange tinglovchilari. */
function soxtaDoc({ playXato = false } = {}) {
  const tinglov = new Map();
  const d = {
    visibilityState: 'visible',
    body: { bolalar: [], appendChild(x) { this.bolalar.push(x); } },
    yaratilgan: [],
    createElement(tag) {
      const el = {
        tag, attrs: {}, style: {}, bolalar: [], paused: true, oyin: 0, pauza: 0, duration: 0.5, currentTime: 0,
        setAttribute(k, v) { this.attrs[k] = v; },
        appendChild(x) { this.bolalar.push(x); },
        addEventListener() {},
        play() { this.oyin++; if (playXato) return Promise.reject(Object.assign(new Error('blok'), { name: 'NotAllowedError' })); this.paused = false; return Promise.resolve(); },
        pause() { this.pauza++; this.paused = true; },
      };
      d.yaratilgan.push(el);
      return el;
    },
    addEventListener(t, f) { if (!tinglov.has(t)) tinglov.set(t, new Set()); tinglov.get(t).add(f); },
    removeEventListener(t, f) { tinglov.get(t)?.delete(f); },
    yubor(t) { for (const f of [...(tinglov.get(t) || [])]) f(); },
    tinglovchilar: (t) => tinglov.get(t)?.size || 0,
  };
  return d;
}

/** Soxta navigator.wakeLock: request() chaqiruvlari va sentinel.release() sanaladi. */
function soxtaNav({ rad = false } = {}) {
  const n = { sorov: [], sentinellar: [] };
  n.wakeLock = {
    request(tur) {
      n.sorov.push(tur);
      if (rad) return Promise.reject(Object.assign(new Error('yo‘q'), { name: 'NotAllowedError' }));
      const s = { released: false, rel: 0, tinglov: [], release() { this.rel++; this.released = true; this.tinglov.forEach((f) => f()); return Promise.resolve(); }, addEventListener(t, f) { if (t === 'release') this.tinglov.push(f); } };
      n.sentinellar.push(s);
      return Promise.resolve(s);
    },
  };
  return n;
}

test('imkoniyat: wakeLock bor — native, yo‘q — video', () => {
  assert.equal(EkranUygoq.imkoniyat(soxtaNav(), soxtaDoc()), 'native');
  assert.equal(EkranUygoq.imkoniyat({}, soxtaDoc()), 'video');
  assert.equal(EkranUygoq.imkoniyat({}, null), 'yoq');
});

test('wakeLock BOR: kirishda request("screen"), yashirilib qaytganda qayta so‘raladi, chiqishda release()', async () => {
  const nav = soxtaNav(), doc = soxtaDoc(), jurnal = [];
  const u = new EkranUygoq({ nav, doc, jurnal: (m) => jurnal.push(m) });
  assert.equal(await u.yoq(), 'native');
  assert.deepEqual(nav.sorov, ['screen']);
  assert.equal(doc.yaratilgan.length, 0, 'native bo‘lsa video yaratilmaydi');
  assert.ok(jurnal.includes('wakeLock: native'));
  // sahifa yashirildi — brauzer qulfni bo‘shatadi; qaytib ko‘rindi — qayta so‘raladi
  nav.sentinellar[0].release();
  doc.visibilityState = 'hidden'; doc.yubor('visibilitychange');
  assert.equal(nav.sorov.length, 1, 'yashirin paytda so‘ralmaydi');
  doc.visibilityState = 'visible'; doc.yubor('visibilitychange');
  await kut();
  assert.equal(nav.sorov.length, 2, 'ko‘rinish qaytganda qayta so‘raldi');
  // chiqish
  u.ochir();
  assert.equal(nav.sentinellar[1].rel, 1, 'chiqishda release() chaqirildi');
  assert.equal(doc.tinglovchilar('visibilitychange'), 0, 'tinglovchi olib tashlandi');
  doc.yubor('visibilitychange');
  await kut();
  assert.equal(nav.sorov.length, 2, 'chiqqandan keyin qayta so‘ralmaydi');
});

test('wakeLock YO‘Q (iOS < 16.4): ko‘rinmas video, play() SINXRON (bosish ichida), chiqishda pause()', async () => {
  const doc = soxtaDoc(), jurnal = [];
  const u = new EkranUygoq({ nav: {}, doc, jurnal: (m) => jurnal.push(m) });
  const p = u.yoq();
  const v = doc.yaratilgan.find((e) => e.tag === 'video');
  assert.ok(v, 'video yaratildi');
  assert.equal(v.oyin, 1, 'play() yoq() ichida, await siz chaqirildi');
  assert.equal(await p, 'video');
  assert.ok(jurnal.includes('wakeLock: video'));
  for (const a of ['muted', 'playsinline', 'loop']) assert.ok(a in v.attrs, a);
  assert.equal(v.muted, true);
  assert.match(v.style.cssText, /width:1px;height:1px;opacity:0\.01/);
  const manbalar = v.bolalar.map((s) => s.type);
  assert.deepEqual(manbalar, ['video/webm', 'video/mp4']);
  assert.ok(v.bolalar.every((s) => s.src.startsWith('data:video/')), 'manba — base64 (tarmoqsiz)');
  assert.ok(doc.body.bolalar.includes(v));
  // sahifa qaytib ko‘rinsa — video davom etadi
  v.paused = true; doc.yubor('visibilitychange');
  assert.equal(v.oyin, 2);
  u.ochir();
  assert.ok(v.pauza >= 1 && v.paused, 'chiqishda pause()');
  // qayta kirish — o‘sha video qayta ishlatiladi
  await u.yoq();
  assert.equal(doc.yaratilgan.filter((e) => e.tag === 'video').length, 1);
  u.ochir();
});

test('wakeLock rad etilsa — video zaxirasi; ikkalasi ham ishlamasa — "yoq", xato tashlanmaydi', async () => {
  const doc = soxtaDoc();
  const u = new EkranUygoq({ nav: soxtaNav({ rad: true }), doc });
  assert.equal(await u.yoq(), 'video');
  u.ochir();
  const j = [];
  const u2 = new EkranUygoq({ nav: {}, doc: soxtaDoc({ playXato: true }), jurnal: (m) => j.push(m) });
  assert.equal(await u2.yoq(), 'yoq');
  assert.ok(j.includes('wakeLock: yo‘q'));
  assert.doesNotThrow(() => u2.ochir());
  // request o‘zi sinxron xato tashlasa ham
  const u3 = new EkranUygoq({ nav: { wakeLock: { request() { throw new Error('x'); } } }, doc: soxtaDoc() });
  assert.equal(await u3.yoq(), 'video');
});

test('vr.js: uyg‘otish kir() da birinchi await dan OLDIN yoqiladi, chiq() da o‘chiriladi; i18n va debug paneli', () => {
  const v = oqi('laboratoriya/engine/vr.js');
  const kir = v.slice(v.indexOf('  async kir() {'), v.indexOf('\n  }\n', v.indexOf('  async kir() {')));
  const yoq = kir.indexOf('this.uygoq.yoq()'), birinchiAwait = kir.indexOf('await ');
  assert.ok(yoq > 0 && birinchiAwait > yoq, 'uygoq.yoq() birinchi await dan oldin');
  const chiq = v.slice(v.indexOf('  chiq() {'), v.indexOf('\n  }\n', v.indexOf('  chiq() {')));
  assert.match(chiq, /this\.uygoq\?\.ochir\(\)/);
  assert.doesNotMatch(v, /this\.wake\b/, 'eski wakeLock kodi olib tashlangan');
  const i18n = oqi('laboratoriya/engine/i18n.js');
  assert.equal((i18n.match(/'vr\.yoriq_uygoq'/g) || []).length, 3, 'uz/ru/en');
  assert.match(i18n, /Avto-blokirovka → Hech qachon/);
  assert.match(oqi('laboratoriya/mashq.html'), /wakeLock: ' \+/);
  assert.match(oqi('laboratoriya/vendor/nosleep/LICENSE'), /MIT License/);
});
