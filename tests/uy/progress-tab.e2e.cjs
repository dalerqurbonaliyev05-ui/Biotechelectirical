// QA-001 brauzerda: bitta kontekstda ikki tab. A xonani tugatadi → B ning progressi «storage» hodisasi bilan yangilanadi
// (B hech narsa yozmasdan); A «Qaytadan boshlash» → B ham bo‘shaydi; B ning keyingi yozuvi progressni tiriltirmaydi.
//   NODE_PATH=$(npm root -g) node tests/uy/progress-tab.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const ctx = await b.newContext({ ...TELEFON, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const xatolar = [];
  const ochish = async () => {
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => xatolar.push(String(e)));
    await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&sw=0`);
    await pg.waitForFunction(() => window.__uy?.loader.joriy && !window.__uy.loader.band, null, { timeout: 30000 });
    return pg;
  };
  const tugagan = (pg) => pg.evaluate(() => Object.entries(window.__uy.progress.get().xonalar).filter(([, v]) => v.tugadi).map(([k]) => k));
  const kut = (pg, fn, arg) => pg.waitForFunction(fn, arg, { timeout: 4000 }).then(() => true, () => false);
  try {
    const A = await ochish(), B = await ochish();
    await A.evaluate(() => window.__uy.progress.xonaTugadi('lab-15', { ball: 90, vaqt: 30, xato: 0 }));
    ok(await kut(B, () => !!window.__uy.progress.get().xonalar['lab-15']?.tugadi), 'A xonani tugatdi → B ning progressi «storage» hodisasi bilan yangilandi (B yozmadi)');
    ok(await kut(B, () => /^1\/21 xona/.test(document.getElementById('uy-progress').textContent)), 'B ning yuqori paneli ham yangilandi: 1/21 xona');
    // B o‘z xonasini tugatadi — ikkalasi saqlanadi
    await B.evaluate(() => window.__uy.progress.xonaTugadi('lab-16', { ball: 70, vaqt: 20, xato: 1 }));
    ok(await kut(A, () => window.__uy.progress.get().xonalar['lab-16']?.tugadi === true), 'B xonasi A ga yetdi');
    ok((await tugagan(A)).join() === 'lab-15,lab-16' && (await tugagan(B)).join() === 'lab-15,lab-16', 'ikkala tabda ikkala xona saqlangan');
    // A «Qaytadan boshlash» — B ham bo‘shaydi
    await A.evaluate(() => window.__uy.progress.reset());
    ok(await kut(B, () => Object.keys(window.__uy.progress.get().xonalar).length === 0), 'A reset → B ham bo‘sh');
    await B.waitForTimeout(300);
    ok(await B.evaluate(() => /^0\/21 xona/.test(document.getElementById('uy-progress').textContent)), 'B ning yuqori paneli: 0/21 xona');
    await B.evaluate(() => window.__uy.progress.faoliyatQosh(5));
    ok((await tugagan(A)).length === 0 && (await A.evaluate(() => !JSON.parse(localStorage.getItem('uy:progress:v1') || '{"xonalar":{}}').xonalar['lab-15'])), 'B ning keyingi yozuvi progressni tiriltirmadi');
  } catch (e) { ok(false, `istisno: ${e.message}`); }
  ok(xatolar.length === 0, `sahifa xatosi yo‘q${xatolar.length ? ': ' + xatolar[0] : ''}`);
  await b.close(); s.close();
  let y = 0;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) y++; }
  console.log(y ? `\n${y} ta xato` : '\nHAMMASI O‘TDI');
  process.exit(y ? 1 : 0);
})();
