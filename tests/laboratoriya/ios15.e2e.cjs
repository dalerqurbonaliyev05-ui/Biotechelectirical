// Brauzer sinovi: iOS 15 sharoitini simulyatsiya qilib 3D ishga tushishini tekshiradi.
//   NODE_PATH=$(npm root -g) node tests/laboratoriya/ios15.e2e.cjs
// (Playwright kerak; `node --test` to‘plamiga kirmaydi — nomi *.test.mjs emas.)
//
// Simulyatsiya: HTML dagi importmap olib tashlanadi (route), roundRect / Array.prototype.at / <dialog>.showModal
// o‘chiriladi, UA — iPhone 7 (iOS 15.8 Safari), ekran 375×667@2. Chromium va (o‘rnatilgan bo‘lsa) WebKit'da.
// Eslatma: Playwright WebKit — iOS 15 emas; haqiqiy iPhone 7 sinovini faqat qurilmaning o‘zida qilish mumkin.
const http = require('http');
const fs = require('fs');
const path = require('path');
const pw = require('playwright');

const ILDIZ = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';

function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (/^\/laboratoriya\/[a-z0-9-]+\/?$/.test(p) && !/^\/laboratoriya\/(simulyator|vendor|schemes|docs|engine|tools)\/?$/.test(p)) p = '/laboratoriya/mashq.html';
      if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(ILDIZ, p), (e, d) => {
        if (e) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(d);
      });
    }).listen(0, () => ok(s));
  });
}

async function sina(nom, b, port) {
  const natija = [];
  const ok = (shart, matn) => { natija.push([!!shart, matn]); };
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: nom === 'chromium', hasTouch: true, userAgent: UA });
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  await pg.route('**/fonts.g*', (r) => r.abort());
  // importmap'siz HTML (avval bo‘lgan bo‘lsa ham olib tashlanadi)
  await pg.route('**/laboratoriya/yoritish-01*', async (r) => {
    const res = await r.fetch();
    const html = (await res.text()).replace(/<script type="importmap">[\s\S]*?<\/script>/g, '');
    await r.fulfill({ response: res, body: html, headers: { ...res.headers(), 'content-type': 'text/html' } });
  });
  await pg.addInitScript(() => {
    delete CanvasRenderingContext2D.prototype.roundRect; // Safari < 16
    delete Array.prototype.at;                            // Safari < 15.4
    if (window.HTMLDialogElement) delete HTMLDialogElement.prototype.showModal; // Safari < 15.4
    if (HTMLScriptElement.supports) HTMLScriptElement.supports = (t) => t !== 'importmap';
  });
  await pg.goto(`http://localhost:${port}/laboratoriya/yoritish-01?rejim=3d&debug=1`);
  try { await pg.waitForFunction(() => window.__v3d || document.querySelector('#stage-3d .stage-xabar:not([data-i18n="3d.yuklanmoqda"])'), null, { timeout: 30000 }); } catch (e) { /* pastda tekshiriladi */ }
  await pg.waitForTimeout(1500);
  const h = await pg.evaluate(() => ({
    canvas: !!document.querySelector('#stage-3d canvas.v3d-c'),
    v3d: !!window.__v3d,
    xabar: document.querySelector('#stage-3d .stage-xabar')?.textContent || null,
    importmap: !!document.querySelector('script[type="importmap"]'),
    sifat: window.__v3d && { nom: window.__v3d.sifat.nom, pr: window.__v3d.renderer.getPixelRatio(), aa: window.__v3d.sifat.aa, sabab: window.__v3d.sifat.sabab },
    jurnal: document.getElementById('xato-jurnal')?.textContent || '',
    roundRect: typeof CanvasRenderingContext2D.prototype.roundRect,
  }));
  ok(!h.importmap, 'HTML da importmap yo‘q');
  ok(h.canvas && h.v3d, `3D canvas paydo bo‘ldi (View3D: ${h.v3d})`);
  ok(!h.xabar, `xato xabari yo‘q (${JSON.stringify(h.xabar)})`);
  ok(h.roundRect === 'function', 'roundRect polyfill o‘rnatildi');
  // feat/vr-tiniqlik: iPhone 7 — past daraja, MSAA, pixelRatio 1.5 dan moslashuvchan (1–2); avval pr 1 + antialias yo‘q edi (xira)
  ok(h.sifat && h.sifat.nom === 'past' && h.sifat.pr >= 1 && h.sifat.pr <= 2 && h.sifat.aa === true, `iPhone 7: past daraja, MSAA, pixelRatio 1–2 moslashuvchan (${JSON.stringify(h.sifat)})`);
  ok(/moslik polyfill:.*roundRect/.test(h.jurnal) && /3D tayyor/.test(h.jurnal), 'debug jurnali: polyfill va «3D tayyor» yozuvi');
  // <dialog> zaxirasi: «Qaytadan boshlash» → tasdiq → «Ha»
  await pg.evaluate(() => { window.__lab.javobniKorsat(); });
  await pg.evaluate(() => document.getElementById('b-qayta').click());
  await pg.waitForTimeout(300);
  const dlg = await pg.evaluate(() => ({ ochiq: document.getElementById('dlg-tasdiq').hasAttribute('open'), zaxira: document.getElementById('dlg-tasdiq').classList.contains('dlg-zaxira') }));
  ok(dlg.ochiq && dlg.zaxira, `showModal yo‘q — dialog zaxira rejimda ochildi (${JSON.stringify(dlg)})`);
  await pg.evaluate(() => document.querySelector('#dlg-tasdiq button[value="ha"]').click());
  await pg.waitForTimeout(400);
  const keyin = await pg.evaluate(() => ({ ochiq: document.getElementById('dlg-tasdiq').hasAttribute('open'), simlar: window.__lab.simlar.length, url: location.pathname }));
  ok(!keyin.ochiq && keyin.simlar === 0 && keyin.url.endsWith('/yoritish-01'), `«Ha» — dialog yopildi, qaytadan boshlandi, sahifa yuborilmadi (${JSON.stringify(keyin)})`);
  // WebGL konteksti yo‘qolsa — xabar
  await pg.evaluate(() => { const gl = window.__v3d.renderer.getContext(); gl.getExtension('WEBGL_lose_context')?.loseContext(); });
  await pg.waitForTimeout(500);
  const kx = await pg.evaluate(() => document.querySelector('.v3d-kontekst')?.textContent || null);
  ok(!!kx, `kontekst yo‘qolganda xabar: ${JSON.stringify(kx)}`);
  ok(xatolar.filter((x) => !/WebGL context was lost|CONTEXT_LOST/i.test(x)).length === 0, `konsol xatolari yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
  await ctx.close();
  return natija;
}

(async () => {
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
    for (const [shart, matn] of await sina(nom, b, port)) { console.log(`${shart ? 'OK  ' : 'XATO'} ${matn}`); if (!shart) hammasi = false; }
    await b.close();
  }
  s.close();
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
