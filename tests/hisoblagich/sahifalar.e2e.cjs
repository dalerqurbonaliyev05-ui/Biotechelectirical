// Brauzer sinovi (Playwright, Chromium): hisoblagich sahifalari haqiqiy Worker kodi bilan.
//   NODE_PATH=$(npm root -g) node tests/hisoblagich/sahifalar.e2e.cjs [--shots=papka]
// Tashqi tarmoq kerak emas: statik sayt shu skript ichidagi serverdan, /api/* esa Worker'ning o'ziga
// (hisoblagich-worker/src/index.js, D1 o'rnida node:sqlite) yo'naltiriladi. vercel.json dagi sarlavhalar
// (CSP ham) mahalliy serverda ham qo'llanadi — CSP sahifani buzmasligi shu yerda tekshiriladi.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const API = 'https://hisoblagich-api.sinov.workers.dev';
const SHOTS = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml' };

/* vercel.json "headers" — Vercel'dagi kabi (source -> RegExp). */
const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers ?? [];
const headerRules = VERCEL.map((r) => ({ re: new RegExp(`^${r.source.replace(/\(\.\*\)/g, '(.*)')}$`), headers: r.headers }));
const headersFor = (url) => Object.fromEntries(headerRules.filter((r) => r.re.test(url)).flatMap((r) => r.headers.map((h) => [h.key, h.value])));

function staticServer() {
  return http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(ROOT, url.endsWith('/') ? `${url}index.html` : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    if (url === '/hisoblagich/sozlama.js') {
      // Server manzili sinov uchun: haqiqiy fayl o'zgartirilmaydi.
      const text = fs.readFileSync(file, 'utf8')
        .replace(/^export const HM_API = '[^']*';/m, `export const HM_API = '${API}';`)
        .replace(/^export const HM_BOT = '[^']*';/m, "export const HM_BOT = 'sinov_bot';");
      res.writeHead(200, { 'content-type': TYPES['.js'], ...headersFor(url) });
      return res.end(text);
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', ...headersFor(url) });
    fs.createReadStream(file).pipe(res);
  });
}

async function main() {
  const { default: worker } = await import(path.join(ROOT, 'hisoblagich-worker/src/index.js'));
  const { createBase } = await import(path.join(ROOT, 'tests/hisoblagich/_baza.mjs'));
  const base = await createBase();
  const sheets = [];
  const server = staticServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const site = `http://127.0.0.1:${server.address().port}`;
  const env = {
    DB: base.d1, HM_ALLOWED_ORIGINS: site, HM_REGISTRATION: 'open', HM_ADMINS: 'daler',
    SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/sinov/exec', SHEETS_SECRET: 'sir',
    TELEGRAM_BOT_USERNAME: 'sinov_bot',
  };
  const overrides = {
    auth: base.auth, log: () => {},
    fetchFn: async (url, init) => { sheets.push(JSON.parse(init.body)); return Response.json({ ok: true }); },
  };
  const callWorker = (url, init = {}) => worker.fetch(new Request(url, {
    ...init, headers: { 'cf-connecting-ip': '198.51.100.4', ...init.headers },
  }), env, {}, overrides);

  // Admin hisobi oldindan (kabinet ro'yxati orqali).
  const reg = await callWorker(`${API}/api/hm`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'register', login: 'daler', password: 'parol-12345', name: 'Daler', phone: '901112233', consent: true }),
  });
  assert.equal(reg.status, 200, 'admin ro‘yxatdan o‘tmadi');

  const browser = await chromium.launch();
  const results = [];
  const check = async (name, fn) => {
    try { await fn(); results.push(`ok   ${name}`); } catch (e) { results.push(`FAIL ${name}: ${e.message}`); }
  };

  async function open(url, viewport = { width: 1280, height: 900 }) {
    const page = await browser.newPage({ viewport });
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
    if (!process.env.HM_FONTS) await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort()); // HM_FONTS=1 — skrinshotda haqiqiy shriftlar
    await page.route(`${API}/**`, async (route) => {
      const req = route.request();
      const response = await callWorker(req.url(), {
        method: req.method(), headers: req.headers(), body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer(),
      });
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) });
    });
    await page.goto(site + url);
    return page;
  }
  const realErrors = (page) => page.errors.filter((e) => !/fonts\.g|ERR_FAILED|net::/.test(e));
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };
  const noOverflow = async (page) => {
    const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(sw <= w + 1, `gorizontal siljish: ${sw} > ${w}`);
  };

  try {
    await check('do‘kon: mahsulotlar ko‘rinadi, buyurtma Sheets’ga va bazaga tushadi', async () => {
      const page = await open('/hisoblagich/dokon/');
      await page.waitForSelector('.dk-card');
      assert.equal(await page.locator('.dk-card').count(), 3);
      await page.locator('.dk-card .hm-btn-primary').first().click();
      const form = page.locator('#order-form');
      await form.locator('[name=name]').fill('Ali Valiyev');
      await form.locator('[name=phone]').fill('+998 90 123 45 67');
      await form.locator('[name=telegram]').fill('@ali_v');
      await form.locator('#order-send').click();
      await page.waitForSelector('#message:not([hidden])');
      assert.match(await page.textContent('#message'), /qabul qilindi/);
      assert.equal(sheets.length, 1);
      assert.equal(sheets[0].order.telefon, '+998901234567');
      assert.equal((await base.rows('SELECT * FROM hm_orders')).length, 1);
      await shot(page, 'dokon');
      assert.deepEqual(realErrors(page), []);
    });

    await check('do‘kon: telefon noto‘g‘ri bo‘lsa forma ichida xato', async () => {
      const page = await open('/hisoblagich/dokon/');
      await page.waitForSelector('.dk-card');
      await page.locator('.dk-card .hm-btn-primary').nth(1).click();
      await page.fill('#order-form [name=name]', 'Ali');
      await page.fill('#order-form [name=phone]', '123');
      await page.click('#order-send');
      await page.waitForSelector('#order-message:not([hidden])');
      assert.match(await page.textContent('#order-message'), /Telefon/);
      assert.ok(await page.locator('#order').evaluate((d) => d.open), 'forma ochiq qolishi kerak');
    });

    await check('admin: kirish, narxni o‘zgartirish, do‘konda yangilanadi (CSP bilan)', async () => {
      const page = await open('/hisoblagich/dokon/admin/');
      await page.fill('[name=login]', 'daler');
      await page.fill('[name=password]', 'parol-12345');
      await page.click('button[type=submit]');
      await page.waitForSelector('.dk-row');
      assert.ok((await page.textContent('#view')).includes('Ali Valiyev'), 'buyurtma jadvalda');
      await page.locator('.dk-row').first().getByText('Tahrirlash').click();
      await page.fill('[name=price]', '990000');
      await page.click('button[type=submit]');
      await page.waitForSelector('#message:not([hidden])');
      await shot(page, 'admin');
      assert.deepEqual(realErrors(page), []);
      const shop = await open('/hisoblagich/dokon/');
      await shop.waitForSelector('.dk-card');
      assert.match(await shop.locator('.dk-price').first().textContent(), /990\s000/);
    });

    await check('admin: oddiy foydalanuvchi panelni ocholmaydi', async () => {
      await callWorker(`${API}/api/hm`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'register', login: 'oddiy', password: 'parol-12345', name: 'O', phone: '901112244', consent: true }),
      });
      const page = await open('/hisoblagich/dokon/admin/');
      await page.fill('[name=login]', 'oddiy');
      await page.fill('[name=password]', 'parol-12345');
      await page.click('button[type=submit]');
      await page.waitForSelector('#message:not([hidden])');
      assert.match(await page.textContent('#message'), /admin/);
      assert.equal(await page.locator('.dk-row').count(), 0);
    });

    await check('kabinet: saytda ro‘yxatdan o‘tish (CSP bilan)', async () => {
      const page = await open('/hisoblagich/kabinet/');
      await page.waitForSelector('[name=consent]');
      const form = page.locator('form', { has: page.locator('[name=consent]') });
      await form.locator('[name=name]').fill('Sinov');
      await form.locator('[name=phone]').fill('+998901112255');
      await form.locator('[name=login]').fill('sinovchi');
      await form.locator('[name=password]').fill('parol-12345');
      await form.locator('[name=consent]').check();
      await form.locator('button[type=submit]').click();
      await page.waitForFunction(() => !document.querySelector('[name=consent]'));
      await shot(page, 'kabinet');
      assert.deepEqual(realErrors(page), []);
    });

    await check('simulyatsiya: korxonada fazalar nosozligi muhandis va navbatchiga yetadi', async () => {
      const page = await open('/hisoblagich/simulyatsiya/');
      await page.click('#scene-korxona');
      await page.selectOption('#speed', '15');
      await page.waitForFunction(() => [...document.querySelectorAll('#faults input')].some((i) => !i.disabled && i.closest('label').textContent.includes('Fazalar')));
      await page.locator('#faults label', { hasText: 'Fazalar' }).locator('input').check();
      await page.waitForSelector('.sm-msg.is-red', { timeout: 20000 });
      const phones = await page.locator('.sm-phone').allTextContents();
      assert.equal(phones.length, 2);
      assert.ok(phones.every((t) => t.includes('Fazalar nomutanosibligi')), 'ikkala telefonda qizil xabar');
      await shot(page, 'simulyatsiya');
      assert.deepEqual(realErrors(page), []);
    });

    const PAGES = ['/hisoblagich/', '/hisoblagich/qanday-ishlaydi/', '/hisoblagich/simulyatsiya/', '/hisoblagich/dokon/', '/hisoblagich/kabinet/', '/hisoblagich/dokon/admin/', '/hisoblagich/demo/'];
    for (const [w, h] of [[390, 844], [1366, 768]]) {
      for (const url of PAGES) {
        await check(`${w}×${h}: ${url} — xatosiz, gorizontal siljishsiz, panelda 3 bo‘lim va EnergyVibe`, async () => {
          const page = await open(url, { width: w, height: h });
          await page.waitForTimeout(800);
          await noOverflow(page);
          for (const href of ['/hisoblagich/dokon/', '/hisoblagich/qanday-ishlaydi/', '/hisoblagich/simulyatsiya/']) {
            assert.ok(await page.locator(`.hb-nav a[href="${href}"]`).isVisible(), `panelda ${href}`);
          }
          assert.ok(await page.locator('.hb-home[href="/"]').isVisible(), 'EnergyVibe havolasi');
          // Panel bir qatorda sig'adi: havolalar bir-birini yopmaydi.
          const boxes = await page.locator('.hb-nav a').evaluateAll((as) => as.map((a) => a.getBoundingClientRect()).map((r) => [r.left, r.right, r.top]));
          for (let i = 1; i < boxes.length; i += 1) assert.ok(boxes[i][0] >= boxes[i - 1][1] - 0.5 && boxes[i][2] === boxes[0][2], 'panel havolalari bir qatorda');
          if (url === '/hisoblagich/dokon/') {
            await page.waitForSelector('.dk-card img');
            const broken = await page.locator('.dk-photo img').evaluateAll((imgs) => imgs.filter((i) => !i.complete || i.naturalWidth === 0).length);
            assert.equal(broken, 0, 'mahsulot rasmlari yuklandi');
            assert.ok(!(await page.locator('.dk-specs').first().textContent()).includes('[object'), 'xarakteristika matni');
          }
          await shot(page, `${url.replace(/\//g, '_')}${w}`);
          assert.deepEqual(realErrors(page), []);
        });
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - failed}/${results.length} o‘tdi`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
