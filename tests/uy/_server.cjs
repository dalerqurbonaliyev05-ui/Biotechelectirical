// Uy brauzer sinovlari uchun oddiy statik server (repo ildizi) va iPhone 7 landshaft konteksti.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ILDIZ = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';

function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (/^\/laboratoriya\/[a-z0-9-]+\/?$/.test(p) && !/^\/laboratoriya\/(simulyator|vendor|schemes|docs|engine|tools|ikonka)\/?$/.test(p)) p = '/laboratoriya/mashq.html';
      if (p === '/uy') p = '/uy/';
      if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(ILDIZ, p), (e, d) => {
        if (e) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(d);
      });
    }).listen(0, () => ok(s));
  });
}

const TELEFON = { viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA };
const GL = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** deviceorientation: telefon landshaftda, gorizontga qaragan (alpha — burilish). Sinov skripti hodisa yuboradi. */
async function sensor(pg, alpha = 0) {
  await pg.evaluate((a) => {
    const e = new Event('deviceorientation');
    Object.assign(e, { alpha: a, beta: 0, gamma: -90, absolute: false });
    window.dispatchEvent(e);
  }, alpha);
}

module.exports = { server, TELEFON, GL, sensor, ILDIZ };
