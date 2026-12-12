// 3D/VR yig‘ilgan fayl (laboratoriya/engine/uch.min.js) va iOS 15 moslik.
// Sayt Vercel'da build'siz deploy qilinadi — yig‘ilgan fayl commit qilinadi. Bu sinovlar:
//  - unda bare 'three' importi yo‘qligini (importmap'siz brauzer, masalan iOS 15 Safari, yuklay olsin),
//  - u manbaga nisbatan eskirmaganini (manba o‘zgarsa: cd laboratoriya/tools && npm ci && npm run yig),
//  - polyfill'lar va eski iPhone uchun yengil darajani tekshiradi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { roundRectPolyfill, atPolyfill, moslikniOrnat } from '../../laboratoriya/engine/moslik.js';
import { sifatAniqla, iosVersiya, eskiIphone } from '../../laboratoriya/engine/sifat.js';

const ILDIZ = new URL('../../', import.meta.url);
const oqi = (rel) => readFileSync(new URL(rel, ILDIZ));
const BUNDLE = 'laboratoriya/engine/uch.min.js';
const MANIFEST = JSON.parse(oqi('laboratoriya/engine/uch.min.json'));

test('yig‘ilgan fayl: bare "three" importi yo‘q (importmap kerak emas)', () => {
  const kod = oqi(BUNDLE).toString();
  assert.doesNotMatch(kod, /from\s*["']three(\/[^"']*)?["']/);
  assert.doesNotMatch(kod, /import\s*\(\s*["']three/);
  assert.doesNotMatch(kod, /^\s*import\s*["']three/m);
  // Qolgan importlar faqat nisbiy (sahifa bilan umumiy modullar)
  const importlar = [...kod.matchAll(/(?:from|import)\s*["']([^"']+)["']/g)].map((m) => m[1]);
  for (const i of importlar) assert.match(i, /^\.\//, `nisbiy bo‘lmagan import: ${i}`);
});

test('yig‘ilgan fayl: manbaga nisbatan eskirmagan (manifest xeshlari mos)', () => {
  assert.equal(createHash('sha256').update(oqi(BUNDLE)).digest('hex'), MANIFEST.chiqish.sha256, 'uch.min.js qo‘lda o‘zgartirilgan yoki manifest eski');
  const eskirgan = Object.entries(MANIFEST.manbalar)
    .filter(([fayl, sha]) => !existsSync(new URL(fayl, ILDIZ)) || createHash('sha256').update(oqi(fayl)).digest('hex') !== sha)
    .map(([fayl]) => fayl);
  assert.deepEqual(eskirgan, [], `Manba o‘zgargan, qayta yig‘ing: cd laboratoriya/tools && npm ci && npm run yig\n${eskirgan.join('\n')}`);
});

test('yig‘ilgan fayl: 3D va VR kodi, three hamda polyfill ichida; mashq.js shu faylni yuklaydi, HTML da importmap yo‘q', () => {
  const m = Object.keys(MANIFEST.manbalar);
  for (const f of ['laboratoriya/engine/view3d.js', 'laboratoriya/engine/vr.js', 'laboratoriya/engine/moslik.js', 'laboratoriya/vendor/three/three.module.min.js']) assert.ok(m.includes(f), f);
  assert.ok(!m.some((f) => f.endsWith('/i18n.js')), 'i18n.js sahifa bilan umumiy — yig‘ilmasligi kerak (til holati bitta)');
  const mashq = oqi('laboratoriya/mashq.js').toString();
  assert.match(mashq, /import\('\.\/engine\/uch\.min\.js'\)/);
  assert.doesNotMatch(mashq, /import\('\.\/engine\/(view3d|vr)\.js'\)/);
  assert.doesNotMatch(oqi('laboratoriya/mashq.html').toString(), /type="importmap"/);
});

// ---------- polyfill'lar ----------
test('moslik: roundRect polyfill yo‘lni to‘g‘ri chizadi (radius son va massiv)', () => {
  const chaqiruv = [];
  const ctx = new Proxy({}, { get: (_, nom) => (...a) => chaqiruv.push([nom, ...a]) });
  roundRectPolyfill.call(ctx, 10, 20, 100, 40, 8);
  assert.deepEqual(chaqiruv[0], ['moveTo', 18, 20]);
  assert.equal(chaqiruv.at(-1)[0], 'closePath');
  assert.equal(chaqiruv.filter((c) => c[0] === 'quadraticCurveTo').length, 4);
  chaqiruv.length = 0;
  roundRectPolyfill.call(ctx, 0, 0, 10, 10, [50]); // radius o‘lchamdan katta — qisqartiriladi
  assert.deepEqual(chaqiruv[0], ['moveTo', 5, 0]);
});

test('moslik: .at() polyfill (manfiy indeks, chegaradan tashqari)', () => {
  assert.equal(atPolyfill.call([1, 2, 3], -1), 3);
  assert.equal(atPolyfill.call([1, 2, 3], 0), 1);
  assert.equal(atPolyfill.call([1, 2, 3], 5), undefined);
  assert.equal(atPolyfill.call('abc', -2), 'b');
});

test('moslik: faqat yo‘q API o‘rnatiladi (mavjudini almashtirmaydi)', () => {
  class Ctx {}
  const g = { CanvasRenderingContext2D: Ctx, Int8Array };
  const o = moslikniOrnat(g);
  assert.ok(o.includes('CanvasRenderingContext2D.roundRect'));
  assert.equal(Ctx.prototype.roundRect, roundRectPolyfill);
  assert.ok(!o.includes('Array.at')); // Node'da Array.prototype.at bor — tegilmaydi
  const ozi = function () {};
  class Ctx2 { roundRect() { ozi(); } }
  const asl = Ctx2.prototype.roundRect;
  moslikniOrnat({ CanvasRenderingContext2D: Ctx2 });
  assert.equal(Ctx2.prototype.roundRect, asl);
});

// ---------- eski iPhone uchun yengil daraja ----------
const IPHONE7_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';
const IPHONE7_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1';
const IPHONE15 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

test('eski iPhone: iOS versiyasi UA dan (Safari va iOS Chrome)', () => {
  assert.deepEqual(iosVersiya(IPHONE7_SAFARI), [15, 8]);
  assert.deepEqual(iosVersiya(IPHONE7_CHROME), [15, 8]);
  assert.deepEqual(iosVersiya(IPHONE15), [17, 4]);
  assert.equal(iosVersiya(ANDROID), null);
});

test('eski iPhone: iPhone 7 (iOS 15, 375×667@2) — past daraja, pr 1.5 dan moslashuvchan (1–2), MSAA, statik soya', () => {
  // feat/vr-tiniqlik: avval pr 1 + antialias yo‘q majburlangan edi (VR da har ko‘z 333×375 px — xiralikning asosiy sababi).
  for (const ua of [IPHONE7_SAFARI, IPHONE7_CHROME]) {
    const s = sifatAniqla('', { ua, ekranW: 375, ekranH: 667, dpr: 2 });
    assert.equal(s.nom, 'past');
    assert.equal(s.pr, 1.5);
    assert.equal(s.prMin, 1);
    assert.equal(s.prMax, 2);
    assert.equal(s.adaptiv, true);
    assert.equal(s.aa, true);
    assert.equal(s.soya, true);
    assert.equal(s.soyaStatik, true);
    assert.equal(s.eski, true);
    assert.match(s.sabab, /eski iPhone/);
  }
});

test('eski iPhone: kichik ekran (375×667@2) yangi iOS da ham eski deb olinadi; katta yangi iPhone — yo‘q', () => {
  assert.equal(eskiIphone({ ua: IPHONE15, ekranW: 375, ekranH: 667, dpr: 2 }).eski, true);   // SE 2/3, 8
  assert.equal(eskiIphone({ ua: IPHONE15, ekranW: 393, ekranH: 852, dpr: 3 }).eski, false);  // iPhone 15
  assert.equal(eskiIphone({ ua: ANDROID, ekranW: 360, ekranH: 640, dpr: 2 }).eski, false);   // iOS emas
});

test('eski iPhone: qo‘lda berilgan ?quality / ?pr / ?aa baribir ustun', () => {
  const m = { ua: IPHONE7_SAFARI, ekranW: 375, ekranH: 667, dpr: 2 };
  assert.equal(sifatAniqla('?quality=yuqori', m).nom, 'yuqori');
  assert.equal(sifatAniqla('?quality=yuqori', m).aa, true);
  assert.equal(sifatAniqla('?pr=1.5', m).pr, 1.5);
  assert.equal(sifatAniqla('?aa=1', m).aa, true);
  // VR rejimida eski iPhone ham 'orta' (fix/vr-tiniq-menyu: VR da 'past' standart emas; pixelRatio/RT ni engine/vr.js boshqaradi)
  const v = sifatAniqla('?rejim=vr', m);
  assert.equal(v.nom, 'orta');
  assert.equal(v.adaptiv, true);
  assert.equal(sifatAniqla('?rejim=vr&quality=past', m).nom, 'past');
  // qo‘lda daraja yoki pr — moslashuv o‘chadi
  assert.equal(sifatAniqla('?quality=past', m).adaptiv, false);
  assert.equal(sifatAniqla('?pr=2', m).adaptiv, false);
  assert.equal(sifatAniqla('?aa=0', m).aa, false);
});
