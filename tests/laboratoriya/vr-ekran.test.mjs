// VR ekrani: iOS / «Bosh ekranga qo‘shish» aniqlash, ko‘rinadigan maydon, menyu histerezisi, PWA manifest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  iosmi, iosBrauzer, ilovaRejimi, yoriqnomaTuri, korinadiganMaydon, menyuTorlimi, menyuHolati, MENYU_HISTEREZIS,
} from '../../laboratoriya/engine/vr-ekran.js';

const ILDIZ = new URL('../../', import.meta.url);
const oqi = (rel) => readFileSync(new URL(rel, ILDIZ), 'utf8');
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
const IPAD_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

test('iOS aniqlash: iPhone, iPadOS (Mac + teginish), Android emas', () => {
  assert.equal(iosmi(SAFARI), true);
  assert.equal(iosmi(CHROME_IOS), true);
  assert.equal(iosmi(IPAD_MAC, 5), true);
  assert.equal(iosmi(IPAD_MAC, 0), false);
  assert.equal(iosmi(ANDROID, 5), false);
  assert.equal(iosBrauzer(SAFARI), 'safari');
  assert.equal(iosBrauzer(CHROME_IOS), 'chrome');
});

test('ilova rejimi: navigator.standalone yoki display-mode standalone/fullscreen', () => {
  assert.equal(ilovaRejimi({ standalone: true }), true);
  assert.equal(ilovaRejimi({ displayMode: 'standalone' }), true);
  assert.equal(ilovaRejimi({ displayMode: 'fullscreen' }), true);
  assert.equal(ilovaRejimi({ standalone: false, displayMode: 'browser' }), false);
  assert.equal(ilovaRejimi({}), false);
});

test('yo‘riqnoma: faqat iOS brauzerida, ilova rejimida va ko‘rilgandan keyin — yo‘q', () => {
  const br = { standalone: false, displayMode: 'browser' };
  assert.equal(yoriqnomaTuri({ ua: SAFARI, korinish: br }), 'safari');
  assert.equal(yoriqnomaTuri({ ua: CHROME_IOS, korinish: br }), 'chrome');
  assert.equal(yoriqnomaTuri({ ua: SAFARI, korinish: { standalone: true } }), null);
  assert.equal(yoriqnomaTuri({ ua: SAFARI, korinish: { displayMode: 'standalone' } }), null);
  assert.equal(yoriqnomaTuri({ ua: SAFARI, korinish: br, korilgan: true }), null);
  assert.equal(yoriqnomaTuri({ ua: ANDROID, touch: 5, korinish: br }), null);
});

test('ko‘rinadigan maydon: visualViewport ustun, bo‘lmasa window.inner* (nominal screen emas)', () => {
  const w = { innerWidth: 667, innerHeight: 375, screen: { width: 375, height: 667 }, visualViewport: { width: 667, height: 260.4, offsetTop: 0, offsetLeft: 0 } };
  assert.deepEqual(korinadiganMaydon(w), { x: 0, y: 0, w: 667, h: 260 });
  assert.deepEqual(korinadiganMaydon({ innerWidth: 667, innerHeight: 300 }), { x: 0, y: 0, w: 667, h: 300 });
  assert.equal(menyuTorlimi(260), true);
  assert.equal(menyuTorlimi(261), false);
  assert.equal(menyuTorlimi(375), false);
});

test('menyu histerezisi: ≤ −35° da sanaladi, ≥ −25° da yopiladi (panel ustida bo‘lmasa), yopilgach qayta qurollanish', () => {
  assert.deepEqual(MENYU_HISTEREZIS, { ochish: -35, ochishS: 1.5, yopish: -25 });
  // yopiq, qurollangan
  assert.equal(menyuHolati({ ochiq: false, qurollangan: true }, -40).sanash, true);
  assert.equal(menyuHolati({ ochiq: false, qurollangan: true }, -30).sanash, false); // −35 va −25 orasi — o‘lik zona
  // ochiq: −30° da yopilmaydi, −25° da (panel tashqarisida) yopiladi, panel ustida — yopilmaydi
  assert.equal(menyuHolati({ ochiq: true }, -30).yopildi, false);
  assert.equal(menyuHolati({ ochiq: true }, -25).yopildi, true);
  assert.equal(menyuHolati({ ochiq: true }, -15, true).yopildi, false);
  // yopilgandan keyin (qurollanmagan) pastga qarab tursa ham qayta ochilmaydi — miltillash yo‘q
  let h = { ochiq: false, qurollangan: false };
  h = menyuHolati(h, -40);
  assert.equal(h.sanash, false);
  h = menyuHolati(h, -24); // yuqoriga chiqdi — qurollandi
  assert.equal(h.qurollangan, true);
  assert.equal(menyuHolati(h, -36).sanash, true);
});

test('PWA: manifest faqat /laboratoriya/ doirasida, ikonkalar mavjud, sahifalarda meta teglar; service worker yo‘q', () => {
  const m = JSON.parse(oqi('laboratoriya/manifest.webmanifest'));
  assert.equal(m.name, 'EnergyVibe Laboratoriya');
  assert.equal(m.start_url, '/laboratoriya/yoritish-01');
  assert.equal(m.scope, '/laboratoriya/');
  assert.equal(m.display, 'fullscreen');
  assert.ok(m.display_override.includes('standalone'));
  assert.equal(m.orientation, 'landscape');
  assert.equal(m.background_color, '#000000');
  assert.equal(m.theme_color, '#000000');
  for (const n of ['192', '512']) {
    const ik = m.icons.find((i) => i.sizes === `${n}x${n}`);
    assert.ok(ik, n);
    assert.ok(existsSync(new URL(ik.src.slice(1), ILDIZ)), ik.src);
  }
  assert.ok(existsSync(new URL('laboratoriya/ikonka/lab-180.png', ILDIZ)));
  for (const p of ['laboratoriya/mashq.html', 'laboratoriya/index.html', 'laboratoriya/simulyator/index.html']) {
    const h = oqi(p);
    assert.match(h, /<link rel="manifest" href="\/laboratoriya\/manifest\.webmanifest">/, p);
    assert.match(h, /<link rel="apple-touch-icon" sizes="180x180" href="\/laboratoriya\/ikonka\/lab-180\.png">/, p);
    assert.match(h, /name="apple-mobile-web-app-capable" content="yes"/, p);
    assert.match(h, /name="apple-mobile-web-app-status-bar-style" content="black-translucent"/, p);
    assert.match(h, /name="apple-mobile-web-app-title"/, p);
    assert.match(h, /viewport-fit=cover/, p);
    assert.match(h, /name="theme-color"/, p);
    assert.doesNotMatch(h, /serviceWorker/, p);
  }
  // Sayt bosh sahifasiga tegilmagan
  assert.doesNotMatch(oqi('index.html'), /laboratoriya\/manifest/);
});

test('iOS da requestFullscreen / orientation.lock chaqirilmaydi (vr.js da iOS tekshiruvi ostida)', () => {
  const v = oqi('laboratoriya/engine/vr.js');
  const i = v.indexOf('if (!this.ios) {');
  assert.ok(i > 0);
  const blok = v.slice(i, v.indexOf('\n    }\n', i));
  assert.match(blok, /requestFullscreen/);
  assert.match(blok, /orientation\.lock/);
  const kod = v.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.equal((kod.match(/\.requestFullscreen/g) || []).length, 1, 'requestFullscreen faqat shu blokda');
});
