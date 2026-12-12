// QA-053 brauzerda: imtihon taymeri faqat faol vaqtda ketadi — tab yashirinsa, sessiya pauzada va «Davom etish» bosilmaguncha to‘xtaydi.
//   NODE_PATH=$(npm root -g) node tests/uy/imtihon-taymer.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const ctx = await b.newContext({ ...TELEFON, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const q = () => pg.evaluate(() => window.__uy.loader.joriy.top.qolgan());
  const kut = (ms) => pg.waitForTimeout(ms);
  try {
    await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&sw=0&ochiq=1`);
    await pg.waitForFunction(() => window.__uy?.loader.joriy?.id === 'hall' && !window.__uy.loader.band, null, { timeout: 30000 });
    await pg.evaluate(() => window.__uy.sozlama.set('rejim', 'imtihon'));
    await pg.evaluate(() => window.__uy.loader.yukla('lab-1', 'x'));
    await pg.waitForFunction(() => window.__uy.loader.joriy?.id === 'lab-1' && !window.__uy.loader.band && window.__uy.loader.joriy.top, null, { timeout: 30000 });

    // 1) Oddiy: vaqt ketyapti
    const a0 = await q(); await kut(1500); const a1 = await q();
    ok(a0 - a1 > 1.2 && a0 - a1 < 2.2, `faol vaqtda taymer ketadi: ${a0.toFixed(2)} → ${a1.toFixed(2)}`);

    // 2) Tab yashirindi (haqiqiy visibilitychange hodisasi) — vaqt ketmaydi
    await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const h0 = await q(); await kut(2500); const h1 = await q();
    ok(Math.abs(h0 - h1) < 0.05, `tab yashirin: 2.5 s da ayirma ${(h0 - h1).toFixed(3)} s (0 bo‘lishi kerak)`);
    await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    const v0 = await q(); await kut(1500); const v1 = await q();
    ok(v0 - v1 > 1.2, `tab qaytdi: taymer yana ketadi (${(v0 - v1).toFixed(2)} s)`);

    // 3) Sessiya pauzasi: yashirin → qaytdi → «Davom etish» modali; bosilmaguncha vaqt ketmaydi
    await pg.evaluate(() => {
      const ss = window.__uy.sessiya; ss.faol = true; ss.seans = { boshlandi: Date.now(), tugatilgan: [] };
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      ss.visibility();
    });
    const s0 = await q(); await kut(2000); const s1 = await q();
    ok(Math.abs(s0 - s1) < 0.05 && await pg.evaluate(() => window.__uy.sessiya.pauzada), `sessiya pauzada: vaqt ketmadi (${(s0 - s1).toFixed(3)} s)`);
    await pg.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      window.__uy.sessiya.visibility();
    });
    ok(await pg.evaluate(() => window.__uy.loader.joriy.modal.ochiq), '«Davom etish» modali ochildi');
    const d0 = await q(); await kut(2000); const d1 = await q();
    ok(Math.abs(d0 - d1) < 0.05, `«Davom etish» bosilmaguncha vaqt ketmaydi (${(d0 - d1).toFixed(3)} s)`);
    await pg.evaluate(() => window.__uy.loader.joriy.modal.bosildi('modal', 'davom'));
    const e0 = await q(); await kut(1500); const e1 = await q();
    ok(e0 - e1 > 1.2, `«Davom etish» bosildi: vaqt yana ketadi (${(e0 - e1).toFixed(2)} s)`);
    ok(await pg.evaluate(() => !window.__uy.loader.joriy.modal.ochiq), 'modal yopildi');
    await pg.evaluate(() => { window.__uy.sessiya.faol = false; window.__uy.sessiya.pauzada = false; });

    // 4) Tizim soati o‘zgarsa — taymerga ta’sir qilmaydi
    await pg.evaluate(() => { const eski = Date.now; Date.now = () => eski() + 7200000; });
    const c0 = await q(); await kut(1500); const c1 = await q();
    ok(c0 - c1 > 1.2 && c0 - c1 < 2.2, `tizim soati +2 soat siljidi — taymer o‘zgarmadi (${(c0 - c1).toFixed(2)} s / 1.5 s)`);
  } catch (e) { ok(false, `istisno: ${e.message}`); }
  ok(xatolar.length === 0, `sahifa xatosi yo‘q${xatolar.length ? ': ' + xatolar[0] : ''}`);
  await b.close(); s.close();
  let y = 0;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) y++; }
  console.log(y ? `\n${y} ta xato` : '\nHAMMASI O‘TDI');
  process.exit(y ? 1 : 0);
})();
