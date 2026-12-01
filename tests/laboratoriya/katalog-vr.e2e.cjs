// Katalog: VR tayyor sxemada «VR» belgisi va VR ga kirish tugmasi (kompyuterda — «VR ni sinash (split-screen)»,
// telefonda — «VR da ochish»); VR yo‘q sxemada tugma yo‘q; karta bosilsa — mashq, tugma — ?rejim=vr.
//   NODE_PATH=$(npm root -g) node tests/laboratoriya/katalog-vr.e2e.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const pw = require('playwright');

const ILDIZ = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';
const ROYXAT = JSON.parse(fs.readFileSync(path.join(ILDIZ, 'laboratoriya/schemes/royxat.json'))).sxemalar;
const VR = ROYXAT.filter((id) => (JSON.parse(fs.readFileSync(path.join(ILDIZ, `laboratoriya/schemes/${id}.json`))).rejimlar || []).includes('vr'));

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

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch();
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  for (const [nom, opts] of [['kompyuter', { viewport: { width: 1280, height: 800 } }], ['telefon', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA }]]) {
    const ctx = await b.newContext(opts);
    const pg = await ctx.newPage();
    const xatolar = [];
    pg.on('pageerror', (e) => xatolar.push(String(e)));
    await pg.route('**/fonts.g*', (r) => r.abort());
    await pg.goto(`http://localhost:${port}/laboratoriya/simulyator/`);
    await pg.waitForSelector('#kartalar .karta', { timeout: 15000 });
    const k = await pg.evaluate(() => [...document.querySelectorAll('#kartalar .karta')].map((c) => ({
      href: c.querySelector('.karta-havola')?.getAttribute('href'), vr: c.querySelector('.karta-vr')?.getAttribute('href') || null,
      matn: c.querySelector('.karta-vr')?.textContent || '', belgi: !!c.querySelector('.tag.vr'),
    })));
    const vrli = k.filter((x) => x.vr);
    ok(k.length === ROYXAT.length, `[${nom}] ${k.length} karta`);
    ok(vrli.length === VR.length && vrli.every((x) => x.vr === `${x.href}?rejim=vr` && x.belgi), `[${nom}] VR tugmasi faqat VR tayyor sxemalarda (${vrli.length}/${VR.length}), «VR» belgisi bilan`);
    ok(k.filter((x) => !x.vr).every((x) => !x.belgi), `[${nom}] VR yo‘q sxemada tugma va belgi yo‘q`);
    const kut = nom === 'telefon' ? 'VR da ochish' : 'VR ni sinash (split-screen)';
    ok(vrli.every((x) => x.matn === kut), `[${nom}] tugma matni «${vrli[0]?.matn}»`);
    if (nom === 'kompyuter' && vrli.length) {
      // Karta bosilsa — mashq (2D/3D), VR tugmasi — ?rejim=vr
      const id = vrli[0].href.split('/').pop();
      await pg.click(`.karta-vr[href="${vrli[0].vr}"]`);
      await pg.waitForURL(`**/laboratoriya/${id}?rejim=vr`, { timeout: 8000 });
      await pg.waitForFunction(() => window.__vr && !window.__vr.kirish.hidden, null, { timeout: 30000 }).catch(() => {});
      ok(await pg.evaluate(() => !!window.__vr && !window.__vr.kirish.hidden), `[${nom}] VR tugmasi — sahifa VR kirish ekrani bilan ochildi`);
      await pg.goBack();
      await pg.waitForSelector('#kartalar .karta');
      const box = await pg.locator('#kartalar .karta').first().locator('.karta-rasm').boundingBox();
      await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await pg.waitForURL(/\/laboratoriya\/[a-z0-9-]+$/, { timeout: 8000 });
      ok(!/rejim=vr/.test(pg.url()), `[${nom}] karta rasmini bosish — oddiy mashq sahifasi (${pg.url().split('/').pop()})`);
    }
    ok(xatolar.length === 0, `[${nom}] xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  await b.close();
  s.close();
  let hammasi = true;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) hammasi = false; }
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
