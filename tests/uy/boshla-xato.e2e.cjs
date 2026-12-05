// QA-063: boshlang‘ich yuklash xatosi (sxema 404) — ushlanmagan promise rad etilishi bo‘lmasligi va foydalanuvchiga aniq xabar chiqishi kerak.
//   NODE_PATH=$(npm root -g) node tests/uy/boshla-xato.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const ctx = await b.newContext({ ...TELEFON, serviceWorkers: 'block' });
  await ctx.route('**/uy/schemes/*.json', (r) => (/royxat/.test(r.request().url()) ? r.continue() : r.fulfill({ status: 404, body: 'yoq' })));
  const pg = await ctx.newPage();
  const xato = [];
  pg.on('pageerror', (e) => xato.push(String(e)));
  let kod = 0;
  try {
    await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&sw=0&xona=lab-1`);
    await pg.waitForTimeout(3000);
    const matn = await pg.evaluate(() => document.getElementById('uy-xabar')?.textContent || '');
    const a = xato.length === 0;
    console.log(`${a ? 'OK  ' : 'XATO'} ushlanmagan promise xatosi: ${xato.length} ta (0 bo‘lishi kerak) ${xato[0] ? '— ' + xato[0].slice(0, 100) : ''}`);
    const m = /yuklanmadi|не загрузился|failed to load/i.test(matn);
    console.log(`${m ? 'OK  ' : 'XATO'} foydalanuvchiga xabar: «${matn}»`);
    if (!a || !m) kod = 1;
  } catch (e) { console.log('XATO istisno:', e.message); kod = 1; }
  await b.close(); s.close();
  console.log(kod ? '\n1 ta xato' : '\nHAMMASI O‘TDI');
  process.exit(kod);
})();
