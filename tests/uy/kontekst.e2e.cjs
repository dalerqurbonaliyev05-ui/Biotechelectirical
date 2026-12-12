// QA-031 brauzerda: WebGL konteksti yo‘qolsa chizish to‘xtaydi; qaytsa — xabar yo‘qoladi, chizish davom etadi, xona holati saqlanadi;
// ~5 s qaytmasa — aniq xabar + «Qayta yuklash» tugmasi (kech qaytsa ham tiklanadi). Xonani ataylab almashtirish xato xabarini chiqarmaydi.
//   NODE_PATH=$(npm root -g) node tests/uy/kontekst.e2e.cjs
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
  const tayyor = (id) => pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 });
  const kadr = () => pg.evaluate(() => window.__v3d.renderer.info.render.frame);
  const xabar = () => pg.evaluate(() => { const e = document.querySelector('.v3d-kontekst'); return e ? { matn: e.textContent, tugma: !!e.querySelector('button') } : null; });
  try {
    await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&sw=0&xona=lab-1`);
    await tayyor('lab-1');
    await pg.waitForTimeout(800);
    // xonada bitta sim (holat saqlanishini tekshirish uchun)
    const sim = await pg.evaluate(() => window.__lab.sxema.togri_ulanishlar[0].nuqtalar.slice(0, 2));
    await pg.evaluate(([a, c]) => { window.__lab.klemmaBosish(a); window.__lab.klemmaBosish(c); }, sim);
    const simlar0 = await pg.evaluate(() => window.__lab.simlar.length);

    // kengaytma yo‘qolgan kontekstda null qaytaradi — oldindan saqlanadi
    await pg.evaluate(() => { window.__lc = window.__v3d.renderer.getContext().getExtension('WEBGL_lose_context'); });
    // 1) yo‘qoldi → chizish to‘xtadi, «tiklanmoqda»
    await pg.evaluate(() => window.__lc.loseContext());
    await pg.waitForTimeout(700);
    const k0 = await kadr(); await pg.waitForTimeout(500); const k1 = await kadr();
    const x1 = await xabar();
    ok(await pg.evaluate(() => window.__v3d.kontekstYoq === true) && k1 === k0, `kontekst yo‘qoldi: chizish to‘xtadi (kadr ${k0}→${k1})`);
    ok(x1 && /tiklanmoqda/.test(x1.matn) && !x1.tugma, `5 s gacha: «${x1?.matn}» (tugma yo‘q)`);

    // 2) qaytdi (5 s dan oldin) → xabar yo‘q, chizish davom, holat saqlangan
    await pg.evaluate(() => window.__lc.restoreContext());
    await pg.waitForTimeout(1500);
    const k2 = await kadr(); await pg.waitForTimeout(600); const k3 = await kadr();
    ok(await xabar() === null, 'tiklangach xato xabari olib tashlandi');
    ok(await pg.evaluate(() => window.__v3d.kontekstYoq === false) && k3 > k2, `chizish davom etmoqda (kadr ${k2}→${k3})`);
    ok(await pg.evaluate(() => window.__lab.simlar.length) === simlar0, `xona holati saqlandi (simlar: ${simlar0})`);
    const px = await pg.evaluate(() => { const r = window.__v3d.renderer, gl = r.getContext(); r.render(window.__v3d.scene, window.__v3d.camera); const a = new Uint8Array(4 * 25); gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight / 2), 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, a); return a.some((v, i) => i % 4 !== 3 && v > 8); });
    ok(px, 'tiklangandan keyin sahna chiziladi (markaz piksellari bo‘sh emas)');

    // 3) qaytmadi → ~5 s dan keyin aniq xabar + «Qayta yuklash»
    await pg.evaluate(() => window.__lc.loseContext());
    await pg.waitForTimeout(2500);
    const e1 = await xabar();
    ok(e1 && !e1.tugma, '2.5 s: hali tugma yo‘q (kutish davom etadi)');
    await pg.waitForTimeout(3300);
    const e2 = await xabar();
    ok(e2 && e2.tugma && /qayta tiklanmadi/.test(e2.matn), `5 s dan keyin aniq xabar va tugma: «${e2?.matn?.slice(0, 60)}…»`);
    ok(await pg.evaluate(() => /Qayta yuklash/.test(document.querySelector('.v3d-kontekst button').textContent)), 'tugma matni: «Qayta yuklash»');
    // kech qaytdi → baribir tiklanadi
    await pg.evaluate(() => window.__lc.restoreContext());
    await pg.waitForTimeout(1500);
    const k4 = await kadr(); await pg.waitForTimeout(500); const k5 = await kadr();
    ok(await xabar() === null && k5 > k4, 'kech tiklangan kontekst ham xabarni olib tashlaydi va chizishni davom ettiradi');

    // 4) xonani ataylab almashtirish xato xabarini chiqarmaydi
    await pg.evaluate(() => window.__uy.loader.yukla('lab-2', 'x'));
    await tayyor('lab-2');
    await pg.waitForTimeout(500);
    ok(await xabar() === null, 'xona almashtirilganda «kontekst yo‘qoldi» xabari chiqmaydi');
  } catch (e) { ok(false, `istisno: ${e.message}`); }
  ok(xatolar.length === 0, `sahifa xatosi yo‘q${xatolar.length ? ': ' + xatolar[0] : ''}`);
  await b.close(); s.close();
  let y = 0;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) y++; }
  console.log(y ? `\n${y} ta xato` : '\nHAMMASI O‘TDI');
  process.exit(y ? 1 : 0);
})();
