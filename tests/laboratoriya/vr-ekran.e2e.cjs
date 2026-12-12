// Brauzer sinovi: VR rejimi iPhone 7 o‘lchamlarida (landshaft 667×375 va brauzer paneli bilan ~667×260).
//   NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-ekran.e2e.cjs [skrinshot-papka]
// (Playwright kerak; `node --test` to‘plamiga kirmaydi.) Chromium va (o‘rnatilgan bo‘lsa) WebKit.
// Eslatma: Playwright WebKit / Chromium ≠ iOS Safari. «Bosh ekranga qo‘shish» va haqiqiy panel faqat iPhone'da sinaladi.
//
// Tekshiriladi: (1) menyu tugmalari bir-biri bilan kesishmaydi, (2) menyu markazi o‘z ko‘z yarmi markaziga ±8 px,
// (3) yo‘riqnoma: oddiy brauzerda chiqadi, display-mode: standalone emulyatsiyasida chiqmaydi, Chrome iOS — «Safari'da oching»,
// (4) stereo o‘lchami ko‘rinadigan maydondan, o‘lcham o‘zgarsa qayta hisoblanadi, (5) menyu histerezisi,
// (6) ekranni uyg‘oq tutish: wakeLock bor (mock) / yo‘q (ko‘rinmas video) — kirish, visibilitychange, chiqish.
const http = require('http');
const fs = require('fs');
const path = require('path');
const pw = require('playwright');

const ILDIZ = path.resolve(__dirname, '../..');
const RASM = process.argv[2] || null;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1';
const OLCHAMLAR = [{ width: 667, height: 375 }, { width: 667, height: 260 }];

function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (/^\/laboratoriya\/[a-z0-9-]+\/?$/.test(p) && !/^\/laboratoriya\/(simulyator|vendor|schemes|docs|engine|tools|ikonka)\/?$/.test(p)) p = '/laboratoriya/mashq.html';
      if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(ILDIZ, p), (e, d) => {
        if (e) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(d);
      });
    }).listen(0, () => ok(s));
  });
}

const kesishadi = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

async function sahifa(b, nom, port, { viewport, ua = SAFARI, standalone = false }) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 2, isMobile: nom === 'chromium', hasTouch: true, userAgent: ua });
  if (standalone) {
    // display-mode: standalone emulyatsiyasi (bosh ekran ikonkasidan ochilgan iOS sahifasi)
    await ctx.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
      const asl = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q)
        ? { matches: true, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }
        : asl(q));
    });
  }
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  await pg.route('**/fonts.g*', (r) => r.abort());
  await pg.goto(`http://localhost:${port}/laboratoriya/yoritish-01?rejim=vr`);
  await pg.waitForFunction(() => window.__vr && !window.__vr.kirish.hidden, null, { timeout: 30000 });
  return { ctx, pg, xatolar };
}

async function menyuOlchov(pg) {
  return pg.evaluate(() => {
    const r = (el) => { const x = el.getBoundingClientRect(); return { left: x.left, top: x.top, right: x.right, bottom: x.bottom, width: x.width, height: x.height }; };
    return ['chap', 'ong'].map((tomon) => {
      const koz = document.querySelector(`.vr-koz.${tomon}`);
      const panel = koz.querySelector('.vr-menyu');
      return {
        koz: r(koz),
        panel: panel && r(panel),
        tugmalar: panel ? [...panel.querySelectorAll('.vr-mt')].map((t) => ({ k: t.dataset.k, ...r(t), shrink: getComputedStyle(t).flexShrink })) : [],
        display: panel && getComputedStyle(panel).display,
        nishon: (() => { const n = document.querySelector(`.vr-nishon.${tomon}`).getBoundingClientRect(); return { x: n.left + n.width / 2, y: n.top + n.height / 2 }; })(),
      };
    });
  });
}

async function sina(nom, b, port) {
  const natija = [];
  const ok = (shart, matn) => natija.push([!!shart, matn]);

  for (const viewport of OLCHAMLAR) {
    const tag = `${viewport.width}×${viewport.height}`;
    // --- oddiy brauzer (Safari): yo‘riqnoma chiqadi, «Davom etish» — VR ochiladi ---
    const { ctx, pg, xatolar } = await sahifa(b, nom, port, { viewport });
    await pg.click('.vr-kir');
    const yoriq = await pg.evaluate(() => { const y = document.querySelector('.vr-yoriq'); return { hidden: y.hidden, tur: y.dataset.tur, matn: y.textContent, faol: window.__vr.faol }; });
    ok(!yoriq.hidden && yoriq.tur === 'safari' && !yoriq.faol && /Bosh ekranga qo‘shish/.test(yoriq.matn), `[${tag}] oddiy rejim: yo‘riqnoma chiqdi, VR hali ochilmadi (${yoriq.tur})`);
    await pg.click('.vr-davom');
    await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 5000 });
    const saqlandi = await pg.evaluate(() => localStorage.getItem('energyvibe-vr-yoriqnoma'));
    ok(saqlandi === '1', `[${tag}] «Davom etish» — VR ochildi, tanlov localStorage'da`);
    await pg.waitForTimeout(1500); // sensor kutish tugasin (headless'da giroskop yo‘q — surish rejimi)

    // (4) stereo o‘lchami = ko‘rinadigan maydon
    const m = await pg.evaluate(() => {
      const ws = document.getElementById('ws').getBoundingClientRect();
      const c = document.querySelector('#stage-3d canvas.v3d-c');
      const vv = window.visualViewport;
      return { ws: [ws.left, ws.top, ws.width, ws.height], vv: [vv.width, vv.height], inner: [innerWidth, innerHeight], canvasCss: [c.clientWidth, c.clientHeight], past: document.querySelector('.vr-qatlam').classList.contains('vr-past'), aspect: +window.__v3d.camera.aspect.toFixed(3) };
    });
    ok(m.ws[2] === m.vv[0] && m.ws[3] === m.vv[1] && m.canvasCss[0] === m.vv[0] && m.canvasCss[1] === m.vv[1], `[${tag}] stereo sahna = ko‘rinadigan maydon (ws ${m.ws.join(',')}, canvas ${m.canvasCss.join('×')}, aspect ${m.aspect})`);
    ok(m.past === (viewport.height <= 260), `[${tag}] past ekran sinfi (vr-past=${m.past})`);

    // (1)(2) menyuni majburan ochish
    await pg.evaluate(() => window.__vr.menyuOch());
    await pg.waitForTimeout(300);
    const o = await menyuOlchov(pg);
    for (const [i, koz] of o.entries()) {
      const tomon = i ? 'o‘ng' : 'chap';
      const t = koz.tugmalar;
      let kes = [];
      for (let a = 0; a < t.length; a++) for (let c = a + 1; c < t.length; c++) if (kesishadi(t[a], t[c])) kes.push(`${t[a].k}/${t[c].k}`);
      ok(t.length === 6 && kes.length === 0 && t.every((x) => x.width > 0 && x.height > 0 && x.shrink === '0'), `[${tag}] ${tomon} ko‘z: 6 tugma (Maslahat bilan), kesishma yo‘q, flex-shrink 0 (${kes.join(' ') || 'ok'})`);
      const ichida = t.every((x) => x.left >= koz.koz.left - 0.5 && x.right <= koz.koz.right + 0.5 && x.top >= koz.koz.top - 0.5 && x.bottom <= koz.koz.bottom + 0.5);
      ok(ichida, `[${tag}] ${tomon} ko‘z: hamma tugma o‘z ko‘z yarmi ichida`);
      const pcx = (koz.panel.left + koz.panel.right) / 2, pcy = (koz.panel.top + koz.panel.bottom) / 2;
      // fix/vr-stereo-linza: menyu nazar nuqtasida — linza rejimida bu linza o‘qi (nishon), yarim markazi emas
      const kcx = koz.nishon.x, kcy = koz.nishon.y;
      const dx = pcx - kcx, dy = pcy - kcy;
      ok(Math.abs(dx) <= 8 && Math.abs(dy) <= 8, `[${tag}] ${tomon} ko‘z: menyu markazi nishon (linza o‘qi) dan dx ${dx.toFixed(1)} dy ${dy.toFixed(1)} px (±8)`);
      if (viewport.height <= 260) {
        const ustunlar = new Set(t.map((x) => Math.round(x.left))).size;
        ok(koz.display === 'grid' && ustunlar === 2, `[${tag}] ${tomon} ko‘z: ikki ustunli to‘r (display ${koz.display}, ustunlar ${ustunlar})`);
      } else ok(koz.display === 'flex', `[${tag}] ${tomon} ko‘z: bir ustun (display ${koz.display})`);
    }
    if (RASM) await pg.screenshot({ path: path.join(RASM, `vr-menyu-${nom}-${viewport.width}x${viewport.height}.png`) });
    // Ochilgan zahoti nishon ostidagi tugma qulflangan: dwell vaqtidan ko‘p kutsa ham o‘z-o‘zidan bajarilmaydi
    await pg.evaluate(() => { window.__vr.pauza = 0; });
    await pg.waitForTimeout(2200);
    const qulf = await pg.evaluate(() => ({ ochiq: !!window.__vr.menyu, ostida: window.__vr.maqsad?.it?.k || null, qulf: window.__vr.dwell.qulf }));
    ok(qulf.ochiq && (!qulf.ostida || qulf.qulf === `menyu:${qulf.ostida}`), `[${tag}] ochilganda nishon ostidagi tugma (${qulf.ostida}) qulflangan — 2.2 s da o‘z-o‘zidan bajarilmadi`);

    // (5) histerezis — linza rejimi chiplar menyusi (fix/vr-tiniq-menyu): pastga ≤ −30° 0.6 s → ochiladi; yopilgach qayta ochilishi
    //     uchun avval −25° dan yuqoriga; 1.5 s menyuga qaralmasa yopiladi (sensor yo‘q — vr.pitch)
    const cm = () => pg.evaluate(() => !!window.__vr.chipM?.ochiq);
    await pg.evaluate(() => { window.__vr.menyuYop(); window.__vr.chipYop(); window.__vr.pauza = 0; window.__vr.pitch = -40 * Math.PI / 180; });
    await pg.waitForTimeout(1500);
    ok(!(await cm()), `[${tag}] histerezis: yopilgandan keyin pastga qarab tursa ham qayta ochilmadi (miltillash yo‘q)`);
    await pg.evaluate(() => { window.__vr.pitch = -20 * Math.PI / 180; });
    await pg.waitForTimeout(300);
    await pg.evaluate(() => { window.__vr.pitch = -40 * Math.PI / 180; window.__vr.pauza = 0; });
    await pg.waitForTimeout(250);
    const erta = await cm();
    await pg.waitForTimeout(900);
    const ochildi = await cm();
    ok(!erta && ochildi, `[${tag}] histerezis: −25° dan yuqoriga chiqib, −40° da 0.6 s dan keyin chiplar menyusi ochildi (0.25 s da: ${erta}, 1.15 s da: ${ochildi})`);
    await pg.evaluate(() => { window.__vr.pitch = 0; });
    await pg.waitForTimeout(700);
    const ortada = await cm();
    await pg.waitForTimeout(1400);
    const yopildi = !(await cm());
    ok(ortada && yopildi, `[${tag}] menyuga 1.5 s qaralmasa yopildi (0.7 s da ochiq: ${ortada}, 2.1 s da yopiq: ${yopildi})`);

    // (4) o‘lcham o‘zgarishi (panel chiqdi/yashirindi) — qayta hisoblanadi
    const boshqa = viewport.height === 375 ? 260 : 375;
    await pg.setViewportSize({ width: viewport.width, height: boshqa });
    await pg.waitForTimeout(600);
    const m2 = await pg.evaluate(() => ({ h: document.getElementById('ws').getBoundingClientRect().height, c: document.querySelector('#stage-3d canvas.v3d-c').clientHeight, past: document.querySelector('.vr-qatlam').classList.contains('vr-past') }));
    ok(m2.h === boshqa && m2.c === boshqa && m2.past === (boshqa <= 260), `[${tag}] o‘lcham ${boshqa} ga o‘zgardi — stereo qayta hisoblandi (ws ${m2.h}, canvas ${m2.c}, vr-past ${m2.past})`);

    // Chiqish (3D ga qaytadi) va qayta kirish (VR rejim tugmasi → «VR ga kirish»): yo‘riqnoma endi chiqmaydi
    await pg.evaluate(() => window.__vr.chiq());
    ok(await pg.evaluate(() => document.querySelector('#rejim [data-rejim="3d"]').getAttribute('aria-pressed') === 'true'), `[${tag}] VR dan chiqish — 3D rejimga qaytdi`);
    await pg.click('#rejim [data-rejim="vr"]');
    await pg.click('.vr-kir');
    await pg.waitForFunction(() => window.__vr.faol || !document.querySelector('.vr-yoriq').hidden, null, { timeout: 5000 }).catch(() => {});
    const ikkinchi = await pg.evaluate(() => ({ yoriq: !document.querySelector('.vr-yoriq').hidden, faol: window.__vr.faol }));
    ok(!ikkinchi.yoriq && ikkinchi.faol, `[${tag}] qayta kirish: yo‘riqnoma boshqa chiqmadi, VR darhol ochildi`);
    await pg.evaluate(() => window.__vr.chiq());
    const chiqdi = await pg.evaluate(() => ({ ws: document.getElementById('ws').getAttribute('style') || '', faol: window.__vr.faol }));
    ok(!chiqdi.faol && !/height|width/.test(chiqdi.ws), `[${tag}] chiqishda .ws inline o‘lchamlari tozalandi`);
    ok(xatolar.length === 0, `[${tag}] konsol xatolari yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
    await ctx.close();

    // --- display-mode: standalone emulyatsiyasi: yo‘riqnoma chiqmaydi ---
    const s = await sahifa(b, nom, port, { viewport, standalone: true });
    await s.pg.click('.vr-kir');
    await s.pg.waitForFunction(() => window.__vr.faol || !document.querySelector('.vr-yoriq').hidden, null, { timeout: 5000 }).catch(() => {});
    const st = await s.pg.evaluate(() => ({ yoriq: !document.querySelector('.vr-yoriq').hidden, faol: window.__vr.faol, mm: matchMedia('(display-mode: standalone)').matches }));
    ok(st.mm && !st.yoriq && st.faol, `[${tag}] standalone (bosh ekran) emulyatsiyasi: yo‘riqnoma chiqmadi, VR darhol ochildi`);
    if (RASM && viewport.height === 375) {
      await s.pg.evaluate(() => window.__vr.menyuOch());
      await s.pg.waitForTimeout(300);
      await s.pg.screenshot({ path: path.join(RASM, `vr-standalone-${nom}-${viewport.width}x${viewport.height}.png`) });
    }
    await s.ctx.close();

    // --- Chrome iOS: «Safari'da oching» ---
    const c = await sahifa(b, nom, port, { viewport, ua: CHROME_IOS });
    await c.pg.click('.vr-kir');
    const ch = await c.pg.evaluate(() => { const y = document.querySelector('.vr-yoriq'); return { hidden: y.hidden, tur: y.dataset.tur, matn: y.querySelector('.vr-yoriq-m').textContent }; });
    ok(!ch.hidden && ch.tur === 'chrome' && /Safari’da oching/.test(ch.matn), `[${tag}] Chrome iOS (CriOS): «Safari'da oching» yo‘riqnomasi`);
    if (RASM && viewport.height === 375) await c.pg.screenshot({ path: path.join(RASM, `vr-yoriqnoma-chrome-${nom}-${viewport.width}x${viewport.height}.png`) });
    await c.ctx.close();
  }
  return natija;
}

// (6) Ekranni uyg‘oq tutish: navigator.wakeLock bor (mock) va yo‘q (iOS 15 — ko‘rinmas video) holatlari
async function uygoqSina(nom, b, port) {
  const natija = [];
  const ok = (shart, matn) => natija.push([!!shart, matn]);
  for (const holat of ['native', 'video']) {
    const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: nom === 'chromium', hasTouch: true, userAgent: SAFARI });
    await ctx.addInitScript((h) => {
      window.__wl = { sorov: 0, release: 0 };
      try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ }
      if (h === 'native') {
        Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => ({
          request: (tur) => { window.__wl.sorov++; window.__wl.tur = tur; return Promise.resolve({ release() { window.__wl.release++; return Promise.resolve(); }, addEventListener() {} }); },
        }) });
      } else {
        try { delete Navigator.prototype.wakeLock; } catch (e) { /* e’tiborsiz */ }
        Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => undefined });
      }
    }, holat);
    const pg = await ctx.newPage();
    const xatolar = [];
    pg.on('pageerror', (e) => xatolar.push(String(e)));
    await pg.route('**/fonts.g*', (r) => r.abort());
    await pg.goto(`http://localhost:${port}/laboratoriya/yoritish-01?rejim=vr&debug=1`);
    await pg.waitForFunction(() => window.__vr && !window.__vr.kirish.hidden, null, { timeout: 30000 });
    await pg.click('.vr-kir');
    await pg.waitForFunction(() => window.__vr.faol && window.__vr.uygoq && /wakeLock: (native|video|yo‘q)/.test(document.getElementById('xato-jurnal')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    const kir = await pg.evaluate(() => {
      const v = document.querySelector('body > video');
      return { faol: window.__vr.faol, holat: window.__vr.uygoq?.holat, wl: { ...window.__wl }, video: v && { paused: v.paused, muted: v.muted, pi: v.hasAttribute('playsinline'), loop: v.loop, w: v.getBoundingClientRect().width, op: getComputedStyle(v).opacity },
        jurnal: (document.getElementById('xato-jurnal')?.textContent || '').match(/wakeLock: [^\n|]*/g) };
    });
    if (holat === 'native') {
      ok(kir.faol && kir.holat === 'native' && kir.wl.sorov === 1 && kir.wl.tur === 'screen' && !kir.video, `[uyg‘oq/native] kirish: wakeLock.request('screen') 1 marta, video yo‘q (${JSON.stringify(kir.wl)})`);
    } else {
      ok(kir.faol && kir.holat === 'video' && kir.video && !kir.video.paused && kir.video.muted && kir.video.pi && kir.video.loop && kir.video.w <= 1, `[uyg‘oq/video] kirish: ko‘rinmas video o‘ynayapti (${JSON.stringify(kir.video)})`);
    }
    ok(kir.jurnal && kir.jurnal.some((x) => x.startsWith(`wakeLock: ${holat}`)), `[uyg‘oq/${holat}] ?debug=1 paneli: ${JSON.stringify(kir.jurnal)}`);
    // sahifa yashirilib qaytdi (native: qulf bo‘shagan deb faraz qilinadi)
    await pg.evaluate(() => { if (window.__vr.uygoq.holat === 'native') window.__vr.uygoq.qulf = null; else window.__vr.uygoq.video.pause(); document.dispatchEvent(new Event('visibilitychange')); });
    await pg.waitForTimeout(300);
    const qayta = await pg.evaluate(() => ({ sorov: window.__wl.sorov, paused: document.querySelector('body > video')?.paused }));
    ok(holat === 'native' ? qayta.sorov === 2 : qayta.paused === false, `[uyg‘oq/${holat}] visibilitychange — qayta yoqildi (${JSON.stringify(qayta)})`);
    await pg.evaluate(() => window.__vr.chiq());
    await pg.waitForTimeout(200);
    const chiq = await pg.evaluate(() => ({ release: window.__wl.release, paused: document.querySelector('body > video')?.paused, faol: window.__vr.uygoq.faol }));
    ok(!chiq.faol && (holat === 'native' ? chiq.release === 1 : chiq.paused === true), `[uyg‘oq/${holat}] chiqish: ${holat === 'native' ? 'release()' : 'pause()'} (${JSON.stringify(chiq)})`);
    ok(xatolar.length === 0, `[uyg‘oq/${holat}] sahifa xatolari yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  return natija;
}

(async () => {
  if (RASM) fs.mkdirSync(RASM, { recursive: true });
  const s = await server();
  const port = s.address().port;
  let hammasi = true;
  for (const nom of ['chromium', 'webkit']) {
    let b;
    try {
      b = await pw[nom].launch(nom === 'chromium' ? { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});
    } catch (e) {
      console.log(`\n## ${nom}: O‘TKAZIB YUBORILDI — brauzer o‘rnatilmagan (${String(e.message).split('\n')[0].slice(0, 90)})`);
      continue;
    }
    console.log(`\n## ${nom} (${b.version()})`);
    for (const [shart, matn] of [...await sina(nom, b, port), ...await uygoqSina(nom, b, port)]) { console.log(`${shart ? 'OK  ' : 'XATO'} ${matn}`); if (!shart) hammasi = false; }
    await b.close();
  }
  s.close();
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
