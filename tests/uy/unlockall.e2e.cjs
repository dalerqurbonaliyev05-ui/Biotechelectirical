// Test rejimi (house.json unlockAll) brauzerda: nishon, to‘g‘ridan-to‘g‘ri xonaga kirish (toza progress), «soon» eshik ochilmaydi,
// xona tugagach zalga qaytish va progress ikki marta sanalmasligi, ?ochiq=0 — ketma-ket ochilish qaytadi.
//   NODE_PATH=$(npm root -g) node tests/uy/unlockall.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const xatolar = [];
  const sahifa = async (qs) => {
    const ctx = await b.newContext(TELEFON);
    await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => xatolar.push(String(e)));
    pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
    await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1${qs}`);
    return pg;
  };
  const tayyor = (pg, id) => pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 }).then(() => true).catch(() => false);
  try {
    // 1) Toza progress, unlockAll (house.json) — nishon ko‘rinadi, uzoq xonaga to‘g‘ridan-to‘g‘ri kirish mumkin
    let pg = await sahifa('&xona=lab-15');
    ok(await tayyor(pg, 'lab-15'), 'toza progress: ?xona=lab-15 (15-xona) to‘g‘ridan-to‘g‘ri ochildi');
    const nishon = await pg.evaluate(() => { const e = document.getElementById('uy-test'); return { yashirin: e.hidden, matn: e.textContent.trim(), kor: e.offsetParent !== null }; });
    ok(!nishon.yashirin && nishon.kor && nishon.matn === 'Test rejimi: hamma xona ochiq', `2D nishon ko‘rinadi: «${nishon.matn}»`);
    ok(await pg.evaluate(() => Object.keys(window.__uy.progress.get().xonalar).length === 0), 'kirish progress yaratmadi (hali hech narsa tugatilmagan)');
    const eshikHolat = await pg.evaluate(() => window.__v3d.eshiklar.map((e) => e.d.holat));
    ok(!eshikHolat.includes('yopiq'), `15-xonadagi eshiklarda qulf yo‘q: ${eshikHolat.join(',')}`);

    // 2) Xonani tugatish → «Xona tugadi» dialogi → zalga qaytish; progress 1 marta sanaladi
    await pg.evaluate(() => window.__lab.javobniKorsat());
    await pg.click('#b-tekshir');
    await pg.waitForSelector('#dlg-tugadi[open]', { timeout: 5000 }).catch(() => {});
    ok(await pg.evaluate(() => document.getElementById('dlg-tugadi').open), '«Xona tugadi» dialogi ochildi');
    const keyingi = await pg.evaluate(() => document.getElementById('b-keyingi').dataset.to);
    ok(keyingi === 'lab-16', `«Keyingi xona» ketma-ketlikka bog‘liq emas: ${keyingi}`);
    await pg.click('#b-tzalga');
    ok(await tayyor(pg, 'hall'), 'zalga qaytildi');
    const p1 = await pg.evaluate(() => window.__uy.progress.get());
    const tugagan = Object.entries(p1.xonalar).filter(([, v]) => v.tugadi).map(([k]) => k);
    ok(tugagan.length === 1 && tugagan[0] === 'lab-15' && p1.xonalar['lab-15'].urinish === 1, `progress: faqat lab-15 tugadi, urinish ${p1.xonalar['lab-15']?.urinish} (ikki marta sanalmadi)`);
    ok(await pg.evaluate(() => /^1\/21 xona/.test(document.getElementById('uy-progress').textContent)), 'yuqori panel progressi yangilandi: 1/21 xona');

    // 3) «Tez orada» eshigi ochilmaydi
    await pg.evaluate(() => window.__v3d.eshikBosildi('soon-quyosh'));
    await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => window.__uy.loader.joriy?.id === 'hall' && !window.__uy.loader.band), '«soon» eshik ochilmadi (zalda qoldi)');

    // 4) Sahifa yangilanadi — progress saqlangan, tugatilgan xona hamon bitta
    await pg.reload();
    ok(await pg.waitForFunction(() => window.__uy?.loader.joriy && !window.__uy.loader.band, null, { timeout: 30000 }).then(() => true, () => false), 'sahifa yangilandi, xona yuklandi');
    const p2 = await pg.evaluate(() => window.__uy.progress.get());
    ok(Object.values(p2.xonalar).filter((v) => v.tugadi).length === 1, 'yangilangandan keyin ham 1 ta tugagan xona');
    await pg.context().close();

    // 5) ?ochiq=0 — ketma-ket ochilish qaytadi: yopiq xonaga kirib bo‘lmaydi, nishon yo‘q
    pg = await sahifa('&ochiq=0&xona=lab-15');
    ok(await tayyor(pg, 'hall'), '?ochiq=0 + ?xona=lab-15: yopiq xonaga emas, zalga tushdi');
    ok(await pg.evaluate(() => document.getElementById('uy-test').hidden), '?ochiq=0: nishon yashirin');
    await pg.evaluate(() => window.__v3d.eshikBosildi('lab-15'));
    await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => window.__uy.loader.joriy?.id === 'hall'), '?ochiq=0: yopiq xonaga eshik bosilganda kirilmadi');
    await pg.evaluate(() => window.__v3d.eshikBosildi('lab-1'));
    ok(await tayyor(pg, 'lab-1'), '?ochiq=0: birinchi xona ochiq');
    ok(await pg.evaluate(() => window.__v3d.eshiklar.find((e) => e.to === 'lab-2')?.d.holat === 'yopiq'), '?ochiq=0: lab-1 dagi lab-2 eshigi yopiq (qulf)');
    ok(await pg.evaluate(() => localStorage.getItem('uy:progress:v1') === null || !/ochiq/.test(localStorage.getItem('uy:progress:v1'))), '?ochiq parametri saqlanmaydi');
    await pg.context().close();

    // 6) ?ochiq=1 (house.json da false bo‘lganda ham) — shu parametr ishlaydi: bu yerda house.json true, shuning uchun nishon bor
    pg = await sahifa('&ochiq=1');
    ok(await pg.waitForFunction(() => window.__uy?.loader.joriy && !window.__uy.loader.band, null, { timeout: 30000 }).then(() => true, () => false)
      && await pg.evaluate(() => !document.getElementById('uy-test').hidden), '?ochiq=1: nishon ko‘rinadi');
    await pg.context().close();
  } catch (e) { ok(false, `istisno: ${e.message}`); }
  ok(xatolar.length === 0, `konsolda xato yo‘q${xatolar.length ? ': ' + xatolar.slice(0, 3).join(' | ') : ''}`);
  await b.close(); s.close();
  let yiqildi = 0;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) yiqildi++; }
  console.log(yiqildi ? `\n${yiqildi} ta xato` : '\nHAMMASI O‘TDI');
  process.exit(yiqildi ? 1 : 0);
})();
