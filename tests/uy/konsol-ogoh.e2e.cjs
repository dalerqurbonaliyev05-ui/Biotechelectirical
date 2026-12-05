// QA-040: zal (markaz) ochilganda konsolda «noma’lum stansiya «eshik:lab-N»» ogohlantirishlari bo‘lmasligi kerak.
//   NODE_PATH=$(npm root -g) node tests/uy/konsol-ogoh.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const ctx = await b.newContext({ ...TELEFON, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
  const pg = await ctx.newPage();
  const ogoh = [], xato = [];
  pg.on('console', (m) => { if (m.type() === 'warning') ogoh.push(m.text()); });
  pg.on('pageerror', (e) => xato.push(String(e)));
  let kod = 0;
  try {
    await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&sw=0`);
    await pg.waitForFunction(() => window.__uy?.loader.joriy?.id && !window.__uy.loader.band, null, { timeout: 30000 });
    await pg.waitForTimeout(1500);
    const eshik = ogoh.filter((t) => /noma’lum stansiya «eshik:/.test(t));
    const yaxshi = eshik.length === 0;
    console.log(`${yaxshi ? 'OK  ' : 'XATO'} zal: «eshik:» stansiya ogohlantirishlari ${eshik.length} ta (0 bo‘lishi kerak); jami ogohlantirish ${ogoh.length}`);
    if (!yaxshi) { console.log('   ', eshik[0].slice(0, 160)); kod = 1; }
    console.log(`${xato.length ? 'XATO' : 'OK  '} sahifa xatosi: ${xato.length}`);
    if (xato.length) kod = 1;
  } catch (e) { console.log('XATO istisno:', e.message); kod = 1; }
  await b.close(); s.close();
  console.log(kod ? '\n1 ta xato' : '\nHAMMASI O‘TDI');
  process.exit(kod);
})();
