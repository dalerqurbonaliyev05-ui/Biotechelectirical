// Sayqal: birinchi kirishda yo‘riqnoma (o‘tkazib yuboriladi, qayta chiqmaydi), ovoz yoqish/o‘chirish (saqlanadi),
// sifat darajalari (?quality=past|orta|yuqori), «past» da tekstura hajmi kichik, kompyuterda VR siz split-screen sinovi,
// iPhone 7 (iOS 15 UA, ?quality=past&debug=1): zal va 1-xona ishlaydi.
//   NODE_PATH=$(npm root -g) node tests/uy/uy-sayqal.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const url = `http://localhost:${s.address().port}/uy/`;
  const b = await pw.chromium.launch({ args: GL });
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const xatolar = [];
  const sahifa = async (opts = { viewport: { width: 1200, height: 760 } }) => {
    const ctx = await b.newContext(opts);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => xatolar.push(String(e)));
    pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
    await pg.route('**/fonts.g*', (r) => r.abort());
    return { ctx, pg };
  };
  const tayyor = (pg, id = 'hall') => pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 });

  // 1) Yo‘riqnoma va ovoz (kompyuter)
  {
    const { ctx, pg } = await sahifa();
    await pg.goto(`${url}?avtosifat=0`); await tayyor(pg);
    ok(await pg.isVisible('#uy-yoriq'), 'birinchi kirishda yo‘riqnoma ko‘rinadi');
    await pg.click('#b-yoriq-otkaz');
    ok(!(await pg.isVisible('#uy-yoriq')), '«O‘tkazib yuborish» — yopildi');
    const oldin = await pg.evaluate(() => document.getElementById('b-ovoz').getAttribute('aria-pressed'));
    await pg.click('#b-ovoz');
    await pg.reload(); await tayyor(pg);
    ok(!(await pg.isVisible('#uy-yoriq')), 'qayta kirishda yo‘riqnoma chiqmaydi');
    ok(oldin === 'true' && await pg.evaluate(() => document.getElementById('b-ovoz').getAttribute('aria-pressed')) === 'false', 'ovoz o‘chirildi va sahifa yangilanganda saqlandi');
    // 2) Kompyuterda VR siz ko‘rish: split-screen sinovi (sensor yo‘q — surish bilan qarash), Esc — 3D ga qaytish
    await pg.click('#b-vr');
    ok(await pg.isVisible('.vr-kir'), 'VR tugmasi — «VR ga kirish» oynasi');
    await pg.click('.vr-kir');
    await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 8000 });
    await pg.waitForTimeout(1600);
    const vr = await pg.evaluate(() => ({ sensor: window.__vr.sensor, kozlar: document.querySelectorAll('.vr-koz').length, yol: window.__vr.yolKadr?.yol }));
    ok(vr.sensor === 'yoq' && vr.kozlar === 2 && vr.yol, `kompyuterda split-screen (sensor ${vr.sensor}, yo‘l ${vr.yol})`);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => !window.__vr.faol && !document.body.classList.contains('vr-faol') && window.__vr.kirish.hidden), 'Esc — VR dan chiqdi, 3D ko‘rinish');
    await ctx.close();
  }
  // 2b) Til almashtirish — 3D yozuvlar (eshik, zal paneli) ham; kompyuterda «Xona tugadi» dialogi → «Keyingi xona»
  {
    const { ctx, pg } = await sahifa();
    await pg.goto(`${url}?yoriqsiz=1&avtosifat=0`); await tayyor(pg);
    await pg.click('.lang-btn[data-lang="ru"]');
    await pg.waitForTimeout(300);
    const ru = await pg.evaluate(() => ({ eshik: window.__v3d.eshiklar[0].d.matn, izoh: window.__v3d.eshiklar[1].d.izoh, panel: window.__v3d.panelUy && document.getElementById('uy-progress').textContent }));
    ok(ru.eshik === 'Комната 1' && /Сначала/.test(ru.izoh) && /комнат/.test(ru.panel), `til RU: eshik «${ru.eshik}», izoh «${ru.izoh}», panel «${ru.panel}»`);
    await pg.click('.lang-btn[data-lang="uz"]');
    await pg.evaluate(() => window.__v3d.eshikBosildi('yoritish-01'));
    await tayyor(pg, 'yoritish-01');
    await pg.evaluate(() => window.__lab.javobniKorsat());
    await pg.click('#b-tekshir');
    await pg.waitForSelector('#dlg-tugadi[open]', { timeout: 5000 }).catch(() => {});
    const d = await pg.evaluate(() => ({ ochiq: document.getElementById('dlg-tugadi').open, matn: document.getElementById('tugadi-matn').textContent, keyingi: !document.getElementById('b-keyingi').hidden }));
    ok(d.ochiq && /^Ball/.test(d.matn) && !/tugadi/.test(d.matn) && d.keyingi, `kompyuter: «Xona tugadi» dialogi («${d.matn.slice(0, 60)}»)`);
    await pg.click('#b-keyingi');
    ok(await tayyor(pg, 'yoritish-02').then(() => true, () => false), 'dialogdagi «Keyingi xona» — 2-xona');
    ok(!(await pg.evaluate(() => document.getElementById('dlg-tugadi').open)), 'dialog yopildi');
    await ctx.close();
  }
  // 3) Sifat darajalari va tekstura hajmi
  for (const q of ['past', 'orta', 'yuqori']) {
    const { ctx, pg } = await sahifa();
    await pg.goto(`${url}?quality=${q}&yoriqsiz=1`); await tayyor(pg);
    const r = await pg.evaluate(() => ({ nom: window.__v3d.sifat.nom, en: window.__v3d.eshiklar[0].c.width, panel: window.__v3d.panelUy.c.width }));
    ok(r.nom === q && r.en === (q === 'past' ? 192 : 256) && r.panel === (q === 'past' ? 512 : 1024), `?quality=${q}: daraja ${r.nom}, eshik teksturasi ${r.en} px, panel ${r.panel} px`);
    await ctx.close();
  }
  // 4) iPhone 7 (iOS 15 UA) ?quality=past&debug=1: zal va 1-xona
  {
    const { ctx, pg } = await sahifa(TELEFON);
    await pg.goto(`${url}?quality=past&debug=1&yoriqsiz=1`); await tayyor(pg);
    const z = await pg.evaluate(() => document.querySelector('.v3d-dbg')?.innerText.split('\n').slice(0, 2).join(' / '));
    await pg.evaluate(() => window.__v3d.eshikBosildi('yoritish-01'));
    await tayyor(pg, 'yoritish-01');
    await pg.waitForTimeout(1200);
    const x = await pg.evaluate(() => document.querySelector('.v3d-dbg')?.innerText.split('\n').slice(0, 2).join(' / '));
    ok(/calls/.test(z) && /calls/.test(x), `iPhone 7 emulyatsiyasi, past+debug: zal «${z}»; 1-xona «${x}»`);
    await ctx.close();
  }
  ok(xatolar.length === 0, `konsolda xato yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
  await b.close(); s.close();
  let hammasi = true;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) hammasi = false; }
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
