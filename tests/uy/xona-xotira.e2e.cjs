// Xonalar orasida o‘tish: 10 marta zal ↔ 1-xona dan keyin xotira (JS heap), DOM, WebGL resurslari va draw call o‘smaydi;
// v2: glide va eshik nuri o‘rtasida xona almashsa — GSAP tween'lari qolmaydi.
//   NODE_PATH=$(npm root -g) node tests/uy/xona-xotira.e2e.cjs
// (Playwright, Chromium + SwiftShader; --expose-gc bilan har o‘lchovdan oldin GC.)
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

(async () => {
  const s = await server();
  const b = await pw.chromium.launch({ args: [...GL, '--js-flags=--expose-gc'] });
  const ctx = await b.newContext(TELEFON);
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  await pg.goto(`http://localhost:${s.address().port}/uy/?quality=past&yoriqsiz=1`);
  await pg.waitForFunction(() => window.__uy?.loader.joriy && !window.__uy.loader.band, null, { timeout: 30000 });
  const ot = async (id) => {
    await pg.evaluate((x) => window.__uy.loader.yukla(x), id);
    await pg.waitForFunction((x) => window.__uy.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 });
    await pg.waitForTimeout(250);
  };
  const olchov = () => pg.evaluate(async () => {
    window.gc?.(); await new Promise((r) => setTimeout(r, 100)); window.gc?.();
    const v = window.__v3d, r = v.renderer;
    const kadr = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    r.info.autoReset = false; await kadr(); r.info.reset(); await kadr();
    const o = { heap: performance.memory?.usedJSHeapSize || 0, dom: document.getElementsByTagName('*').length, canvas: document.querySelectorAll('canvas').length,
      geo: r.info.memory.geometries, tex: r.info.memory.textures, calls: r.info.render.calls, xona: window.__uy.loader.joriy.id, hisob: { ...window.__uy.loader.hisob } };
    r.info.autoReset = true;
    return o;
  });
  // Isitish: bir aylana (modul keshlari, shader'lar), keyin bazaviy o‘lchov
  await ot('lab-1'); await ot('hall');
  const a = await olchov();
  let tweenOldin = 0;
  for (let i = 0; i < 10; i++) {
    await ot('lab-1');
    // v2: glide (rig) va eshik nuri (cheksiz takror) boshlanadi — xona darhol almashtiriladi
    await pg.evaluate(() => { const j = window.__uy.loader.joriy; j.yur.bor('S2'); j.top.eshikNurla(['hall']); });
    await pg.waitForTimeout(100);
    if (i === 0) tweenOldin = await pg.evaluate(() => window.__uy.tweenlarSoni());
    await ot('hall');
  }
  const tweenKeyin = await pg.evaluate(() => window.__uy.tweenlarSoni());
  const z = await olchov();
  await b.close(); s.close();
  const MB = (x) => (x / 1048576).toFixed(1);
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  ok(z.hisob.yaratildi - a.hisob.yaratildi === 20 && z.hisob.tozalandi - a.hisob.tozalandi === 20, `20 ta o‘tish: yaratildi ${z.hisob.yaratildi}, tozalandi ${z.hisob.tozalandi} (bir vaqtda bitta xona)`);
  ok(z.canvas === 1 && a.canvas === 1, `canvas soni 1 (${a.canvas} → ${z.canvas})`);
  ok(z.geo === a.geo && z.tex === a.tex, `zal WebGL resurslari bir xil: geometriya ${a.geo} → ${z.geo}, tekstura ${a.tex} → ${z.tex}`);
  ok(z.calls === a.calls, `zal draw call bir xil: ${a.calls} → ${z.calls}`);
  ok(Math.abs(z.dom - a.dom) <= 5, `DOM elementlari: ${a.dom} → ${z.dom}`);
  ok(z.heap - a.heap < Math.max(6 * 1048576, a.heap * 0.15), `JS heap: ${MB(a.heap)} MB → ${MB(z.heap)} MB (o‘sish ${MB(z.heap - a.heap)} MB < max(6 MB, 15%))`);
  ok(tweenOldin > 0 && tweenKeyin === 0, `GSAP: xonada ${tweenOldin} ta faol tween (glide, vinyetka, eshik nuri) → zalga o‘tgach ${tweenKeyin}`);
  ok(xatolar.length === 0, `konsolda xato yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
  let hammasi = true;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) hammasi = false; }
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
