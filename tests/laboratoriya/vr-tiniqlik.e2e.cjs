// VR tiniqligi: iPhone 7 (iOS 15 UA, landshaft 667×375 @2 → 1334×750 fizik piksel) VR rejimida 4 stansiyadan skrinshot
// va render ko‘rsatkichlari (renderer.info, drawing buffer, pixelRatio, antialias, soya).
//   NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-tiniqlik.e2e.cjs [papka] [teg] [qo‘shimcha-query]
// Papka berilsa — skrinshotlar va <teg>.json yoziladi (OLDIN/KEYIN solishtirish uchun). Teg «keyin» (standart) bo‘lsa —
// qabul mezonlari ham tekshiriladi. (Playwright kerak; `node --test` to‘plamiga kirmaydi.)
// Eslatma: headless Chromium (SwiftShader) — dasturiy GPU: FPS bu yerda ma’nosiz, haqiqiy FPS faqat iPhone'da.
// Skrinshotlar ?pr=2 bilan olinadi: moslashuvchan pixelRatio sekin dasturiy GPU da pastga tushib ketmasin (iPhone 7 boshlanishi 1.5).
const http = require('http');
const fs = require('fs');
const path = require('path');
const pw = require('playwright');

const ILDIZ = path.resolve(__dirname, '../..');
const PAPKA = process.argv[2] || null;
const TEG = process.argv[3] || 'keyin';
// vr_fps=0: sekin dasturiy GPU da FPS moslashuvi (vr_res, buzilishni o‘chirish) o‘lchovga aralashmasin — u vr-stereo.e2e.cjs da sinaladi
const QOSHIMCHA = process.argv[4] ?? (TEG === 'keyin' ? 'pr=2&vr_fps=0' : '');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';
const STANSIYALAR = [['shit', 'Q1'], ['quti', 'X1'], ['kalit', 'SA1'], ['lampa', 'HL1']];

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

/** Bitta to‘liq kadrning render ko‘rsatkichlari (ikki ko‘z + soya o‘tishlari). */
async function olchov(pg) {
  return pg.evaluate(async () => {
    const v = window.__v3d, r = v.renderer, gl = r.getContext();
    const kadr = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    const eski = r.info.autoReset;
    r.info.autoReset = false;
    await kadr(); r.info.reset(); await kadr();
    const i = { calls: r.info.render.calls, triangles: r.info.render.triangles, geometries: r.info.memory.geometries, textures: r.info.memory.textures };
    r.info.autoReset = eski;
    const a = gl.getContextAttributes();
    return {
      ...i, pr: r.getPixelRatio(), buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], antialias: a.antialias, samples: gl.getParameter(gl.SAMPLES),
      webgl2: r.capabilities.isWebGL2, soya: r.shadowMap.enabled, soyaAuto: r.shadowMap.autoUpdate, tier: v.sifat.nom, sabab: v.sifat.sabab,
      exposure: r.toneMappingExposure, fov: v.camera.fov, near: v.camera.near, far: v.camera.far, aspect: +v.camera.aspect.toFixed(3),
    };
  });
}

async function sina(b, port) {
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  await pg.route('**/fonts.g*', (r) => r.abort());
  await pg.goto(`http://localhost:${port}/laboratoriya/yoritish-01?rejim=vr${QOSHIMCHA ? `&${QOSHIMCHA}` : ''}`);
  await pg.waitForFunction(() => window.__vr && !window.__vr.kirish.hidden, null, { timeout: 30000 });
  await pg.click('.vr-kir');
  await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 8000 });
  await pg.waitForTimeout(1500); // sensor kutish tugasin (headless — giroskop yo‘q)
  // Skrinshotga xalaqit beradigan vaqtinchalik yozuvlar
  await pg.addStyleTag({ content: '.vr-xabar{display:none!important} #xato-jurnal{display:none!important}' });
  const natija = { teg: TEG, query: QOSHIMCHA, stansiyalar: {} };
  for (const [nom, id] of STANSIYALAR) {
    await pg.evaluate((i) => { window.__vr.joygaOt(i); }, id);
    await pg.waitForTimeout(900);
    const o = await olchov(pg);
    o.kamera = await pg.evaluate(() => {
      const c = window.__v3d.camera.position;
      return [c.x, c.y, c.z].map((x) => +x.toFixed(3));
    });
    natija.stansiyalar[nom] = o;
    if (PAPKA) await pg.screenshot({ path: path.join(PAPKA, `${TEG}-${nom}.png`) });
  }
  natija.xatolar = xatolar;
  await ctx.close();
  return natija;
}

(async () => {
  if (PAPKA) fs.mkdirSync(PAPKA, { recursive: true });
  const s = await server();
  const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const n = await sina(b, s.address().port);
  await b.close();
  s.close();
  if (PAPKA) fs.writeFileSync(path.join(PAPKA, `${TEG}.json`), JSON.stringify(n, null, 2));
  for (const [nom, o] of Object.entries(n.stansiyalar)) {
    console.log(`${nom.padEnd(6)} calls ${o.calls} tri ${(o.triangles / 1000).toFixed(1)}k tex ${o.textures} geo ${o.geometries} | ${o.tier} pr ${o.pr} buf ${o.buffer.join('×')} aa ${o.antialias}/${o.samples} soya ${o.soya}${o.soya ? (o.soyaAuto ? ' auto' : ' statik') : ''} | exp ${o.exposure} fov ${o.fov} near ${o.near} far ${o.far} | kamera ${o.kamera.join(',')}`);
  }
  if (TEG !== 'keyin') { console.log(n.xatolar.length ? `xatolar: ${n.xatolar.join(' | ')}` : 'xatolar yo‘q'); return; }
  // Qabul mezonlari (avtomatik tekshiriladiganlari)
  let hammasi = true;
  const ok = (shart, matn) => { console.log(`${shart ? 'OK  ' : 'XATO'} ${matn}`); if (!shart) hammasi = false; };
  const st = Object.values(n.stansiyalar);
  ok(st.every((o) => o.buffer[0] === 1334 && o.buffer[1] === 750), 'drawing buffer 1334×750 (iPhone 7 fizik piksel, pr 2)');
  ok(st.every((o) => o.antialias && o.samples > 0), 'MSAA yoqilgan (antialias, SAMPLES > 0)');
  ok(st.every((o) => o.soya && !o.soyaAuto), 'soya bor va statik (har kadr / har ko‘z uchun qayta chizilmaydi)');
  ok(st.every((o) => o.calls < 150), `draw call < 150 (${st.map((o) => o.calls).join(', ')})`);
  ok(st.every((o) => o.near >= 0.04 && o.far <= 15), 'near/far chuqurlik aniqligi uchun torroq');
  ok(n.xatolar.length === 0, `konsol xatolari yo‘q (${n.xatolar.slice(0, 2).join(' | ')})`);
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
