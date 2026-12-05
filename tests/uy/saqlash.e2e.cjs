// QA-002/QA-003 brauzerda: xotira to‘lsa (QuotaExceededError) — bir marta xabar + banner, progress to‘xtamaydi, joy bo‘shagach
// avtomatik qayta saqlanadi. localStorage taqiqlangan bo‘lsa — birinchi ekranda ogohlantirish.
//   NODE_PATH=$(npm root -g) node tests/uy/saqlash.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const xatolar = [];
  try {
    // 1) Xotira to‘ladi → bir marta xabar → progress davom etadi → joy bo‘shadi → qayta saqlandi
    const ctx = await b.newContext({ ...TELEFON, serviceWorkers: 'block' });
    await ctx.addInitScript(() => {
      try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ }
      window.__quota = false;
      const eski = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (window.__quota && String(k).startsWith('uy:progress')) throw new DOMException('full', 'QuotaExceededError');
        return eski.call(this, k, v);
      };
      window.__toastlar = [];
      new MutationObserver(() => { const e = document.getElementById('uy-toast'); if (e && !e.hidden && e.textContent) window.__toastlar.push(e.textContent); }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
    });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => xatolar.push(String(e)));
    await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&sw=0`);
    await pg.waitForFunction(() => window.__uy?.loader.joriy && !window.__uy.loader.band, null, { timeout: 30000 });
    ok(await pg.evaluate(() => document.getElementById('uy-saqlash').hidden), 'boshida ogohlantirish yo‘q (xotira sog‘lom)');
    await pg.evaluate(() => { window.__quota = true; window.__uy.progress.xonaTugadi('lab-15', { ball: 90, vaqt: 30, xato: 0 }); });
    await pg.waitForTimeout(300);
    const ogoh = await pg.evaluate(() => { const e = document.getElementById('uy-saqlash'); return { kor: !e.hidden && e.offsetParent !== null, matn: e.textContent }; });
    ok(ogoh.kor && /to‘lgan/.test(ogoh.matn), `xotira to‘lganda banner ko‘rinadi: «${ogoh.matn.slice(0, 60)}…»`);
    await pg.evaluate(() => { window.__uy.progress.xonaTugadi('lab-16', { ball: 70, vaqt: 20, xato: 1 }); window.__uy.progress.faoliyatQosh(5); });
    await pg.waitForTimeout(300);
    const toast1 = await pg.evaluate(() => [...new Set(window.__toastlar.filter((x) => /to‘lgan/.test(x)))].length);
    ok(toast1 === 1, `xabar (toast) bir marta chiqdi (${toast1}), takroriy yozuvlarda qayta chiqmadi`);
    ok(await pg.evaluate(() => Object.keys(window.__uy.progress.get().xonalar).join() === 'lab-15,lab-16'), 'progress to‘xtamadi: ikkala xona xotirada');
    ok(await pg.evaluate(() => !localStorage.getItem('uy:progress:v1') || !JSON.parse(localStorage.getItem('uy:progress:v1')).xonalar['lab-15']), 'diskka hali tushmagan');
    await pg.evaluate(() => { window.__quota = false; }); // foydalanuvchi joy bo‘shatdi
    const tiklandi = await pg.waitForFunction(() => document.getElementById('uy-saqlash').hidden, null, { timeout: 15000 }).then(() => true, () => false);
    ok(tiklandi, '≤ 10 s ichida avtomatik qayta urinish: banner yashirildi');
    ok(await pg.evaluate(() => { const x = JSON.parse(localStorage.getItem('uy:progress:v1') || 'null'); return !!x?.xonalar['lab-15']?.tugadi && !!x.xonalar['lab-16']?.tugadi; }), 'to‘planib qolgan progress diskka yozildi (lab-15, lab-16)');
    ok(await pg.evaluate(() => window.__toastlar.some((x) => /yana saqlanmoqda/.test(x))), '«Progress yana saqlanmoqda» xabari chiqdi');
    await ctx.close();

    // 2) localStorage umuman taqiqlangan (Safari private) → birinchi ekranda ogohlantirish, sahifa ishlaydi
    const c2 = await b.newContext({ ...TELEFON, serviceWorkers: 'block' });
    await c2.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }); });
    const p2 = await c2.newPage();
    p2.on('pageerror', (e) => xatolar.push(String(e)));
    await p2.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&sw=0`);
    ok(await p2.waitForFunction(() => window.__uy?.loader.joriy && !window.__uy.loader.band, null, { timeout: 30000 }).then(() => true, () => false), 'localStorage taqiqlangan: sahifa ochildi');
    const o2 = await p2.evaluate(() => { const e = document.getElementById('uy-saqlash'); return { kor: !e.hidden && e.offsetParent !== null, matn: e.textContent }; });
    ok(o2.kor && /shu seans davomida/.test(o2.matn), `birinchi ekranda ogohlantirish: «${o2.matn.slice(0, 70)}…»`);
    await p2.evaluate(() => window.__uy.progress.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 }));
    ok(await p2.evaluate(() => window.__uy.progress.get().xonalar['lab-1'].tugadi === true), 'shu seansda progress ishlaydi');
    await c2.close();
  } catch (e) { ok(false, `istisno: ${e.message}`); }
  ok(xatolar.length === 0, `sahifa xatosi yo‘q${xatolar.length ? ': ' + xatolar[0] : ''}`);
  await b.close(); s.close();
  let y = 0;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) y++; }
  console.log(y ? `\n${y} ta xato` : '\nHAMMASI O‘TDI');
  process.exit(y ? 1 : 0);
})();
