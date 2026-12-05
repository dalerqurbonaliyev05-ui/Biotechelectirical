// QA audit — brauzer sinovlari (Chromium, SwiftShader). Faqat TOPADI, hech narsani tuzatmaydi.
//   NODE_PATH=$(npm root -g) node tests/qa/e2e/qa-brauzer.e2e.cjs [senariy ...]
// Chiqish: natija/brauzer.json + jadval. Kamida bitta BUG bo‘lsa exit 1 (CI ga ulanmagan).
const fs = require('fs');
const path = require('path');
const pw = require('playwright');
const { server, TELEFON, GL } = require('../../uy/_server.cjs');

const NATIJA = [];
const yoz = (id, holat, tafsilot, dalil) => { NATIJA.push({ id, holat, tafsilot, dalil }); console.log(`${holat.padEnd(5)} ${id} — ${tafsilot}`); };
const tanlangan = process.argv.slice(2);
const kerak = (n) => !tanlangan.length || tanlangan.includes(n);

async function yangi(b, port, { vp, init, offline, sw } = {}) {
  const ctx = await b.newContext({ ...TELEFON, ...(vp ? { viewport: vp } : {}), serviceWorkers: sw ? 'allow' : 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* */ } });
  if (init) await ctx.addInitScript(init);
  if (offline) await ctx.setOffline(true);
  const pg = await ctx.newPage();
  const log = { xato: [], ogoh: [], sahifaXato: [], http: [] };
  pg.on('response', (r) => { if (r.status() >= 400) log.http.push(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, '')}`); });
  pg.on('pageerror', (e) => log.sahifaXato.push(String(e).slice(0, 160)));
  pg.on('console', (m) => { if (m.type() === 'error') log.xato.push(m.text().slice(0, 160)); else if (m.type() === 'warning') log.ogoh.push(m.text().slice(0, 600)); });
  return { ctx, pg, log };
}
const tayyor = (pg, id, ms = 40000) => pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: ms }).then(() => true).catch(() => false);
const url = (port, p) => `http://localhost:${port}${p}`;

(async () => {
  const s = await server(); const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const Q = '?quality=past';

  // ── E1: marshrutlar, konsol ──────────────────────────────────────────────
  if (kerak('E1')) for (const p of ['/uy/' + Q, '/uy/yurish-testi/' + Q, '/uy/markaz-testi/' + Q, '/']) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, p), { waitUntil: 'load' }).catch(() => null);
    await pg.waitForTimeout(p.startsWith('/uy') ? 5000 : 1500);
    const jami = log.xato.length + log.sahifaXato.length;
    yoz(`E1 ${p}`, jami ? 'BUG' : 'OK', `konsol xato ${log.xato.length}, sahifa xatosi ${log.sahifaXato.length}, ogohlantirish ${log.ogoh.length}`, { ...log });
    if (p === '/') {
      const karta = await pg.evaluate(() => [...document.querySelectorAll('a[href*="uy"]')].map((a) => a.getAttribute('href')));
      yoz('E1 bosh sahifa kartasi', karta.some((h) => /\/uy\/?$/.test(h)) ? 'OK' : 'INFO', `/uy havolalari: ${JSON.stringify(karta.slice(0, 4))}`);
    }
    await ctx.close();
  }

  // ── E2: buzuq house.json (doors = {}) ───────────────────────────────────
  if (kerak('E2')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.route('**/uy/house.json', async (r) => { const j = await (await r.fetch()).json(); j.rooms.find((x) => x.id === 'lab-2').doors = {}; r.fulfill({ json: j }); });
    await pg.goto(url(port, '/uy/' + Q)); await pg.waitForTimeout(3000);
    const xabar = await pg.evaluate(() => document.getElementById('uy-xabar')?.textContent?.trim() || '');
    const bor = await pg.evaluate(() => !!window.__uy);
    yoz('QA-011 brauzer: house.json doors={}', log.sahifaXato.length && !bor ? 'BUG' : 'OK', `uy-xabar=«${xabar}» (o‘zgarmagan «Yuklanmoqda…» = foydalanuvchiga xato ko‘rsatilmaydi), __uy=${bor}, sahifaXato=${JSON.stringify(log.sahifaXato)}`, log);
    await ctx.close();
  }

  // ── E3: house.json 500 / offline ────────────────────────────────────────
  if (kerak('E3')) {
    let { ctx, pg, log } = await yangi(b, port);
    await pg.route('**/uy/house.json', (r) => r.fulfill({ status: 500, body: 'x' }));
    await pg.goto(url(port, '/uy/' + Q)); await pg.waitForTimeout(2500);
    let xabar = await pg.evaluate(() => document.getElementById('uy-xabar')?.textContent?.trim() || '');
    yoz('E3a house.json 500', xabar ? 'OK' : 'BUG', `uy-xabar=«${xabar}»`, log); await ctx.close();
    ({ ctx, pg, log } = await yangi(b, port));
    await pg.route('**/uy/house.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{bad json' }));
    await pg.goto(url(port, '/uy/' + Q)); await pg.waitForTimeout(2500);
    xabar = await pg.evaluate(() => document.getElementById('uy-xabar')?.textContent?.trim() || '');
    yoz('E3b house.json buzuq JSON', xabar ? 'OK' : 'BUG', `uy-xabar=«${xabar}»`, log); await ctx.close();
    ({ ctx, pg, log } = await yangi(b, port, { sw: true }));
    await pg.goto(url(port, '/uy/' + Q)); await tayyor(pg, 'hall'); await pg.waitForTimeout(3000);
    await ctx.setOffline(true); await pg.reload().catch(() => null); await pg.waitForTimeout(3000);
    const sw = await pg.evaluate(() => navigator.serviceWorker?.controller ? 'bor' : 'yoq');
    yoz('E3c offline qayta yuklash (SW nazorat qilmaydi — brauzer xatosi kutiladi)', 'INFO', `SW controller: ${sw}; sahifa matni: «${(await pg.evaluate(() => document.body?.innerText || '')).slice(0, 60)}»`); await ctx.close();
  }

  // ── E4: sxema fayli yo‘q — xona ichidan boshqa xonaga o‘tishda yuklash xatosi ─────────────
  if (kerak('E4')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, '/uy/' + Q + '&yoriqsiz=1')); await tayyor(pg, 'hall');
    await pg.evaluate(() => window.__uy.loader.yukla('lab-1', 'x')); await tayyor(pg, 'lab-1');
    const nishon = await pg.evaluate(() => { const u = window.__uy; const r = u.uy.rooms.find((x) => x.scheme && !u.sxemalar.has(x.scheme) && x.id !== 'lab-1'); return r ? { id: r.id, scheme: r.scheme } : null; });
    await pg.route(`**/uy/schemes/${nishon.scheme}.json`, (r) => r.fulfill({ status: 404, body: '' }));
    const natija = await pg.evaluate(async (id) => {
      const l = window.__uy.loader; let xato = null;
      await l.yukla(id, 'x').catch((e) => { xato = String(e).slice(0, 100); }); // main.js eshikka() ham shunday ushlaydi
      return { xato, joriy: l.joriy?.id || null, band: l.band, canvasSoni: document.querySelectorAll('canvas').length, zalDisabled: document.getElementById('b-zal').disabled };
    }, nishon.id);
    await pg.screenshot({ path: path.join(__dirname, 'natija', 'qa-030-yuklash-xatosi.png') });
    await pg.click('#b-zal', { timeout: 3000 }).catch(() => null);
    const tiklandi = await tayyor(pg, 'hall', 15000);
    yoz('QA-030 xona yuklash xatosi: eski xona allaqachon yo‘qotilgan', natija.xato && !natija.joriy && !tiklandi ? 'BUG' : natija.xato && !natija.joriy ? 'PAST' : 'OK',
      `yukla('${nishon.id}') xato=«${natija.xato}» → joriy=${natija.joriy}, canvas=${natija.canvasSoni}, «Zal» tugmasi disabled=${natija.zalDisabled}; «Zal» bosilgach zal tiklandi=${tiklandi}. (main.js eshikka() faqat toast ko‘rsatadi; foydalanuvchi «Zal» ni bosguncha bo‘sh ekranda qoladi; «Zal» ishlaydi — o‘lik holat EMAS)`, { natija, tiklandi, log });
    await ctx.close();
  }

  // ── E5: WebGL kontekst yo‘qolishi + tiklanishi ──────────────────────────
  if (kerak('E5')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, '/uy/' + Q)); await tayyor(pg, 'hall'); await pg.waitForTimeout(1000);
    const r = await pg.evaluate(async () => {
      const gl = window.__v3d.renderer.getContext(), ext = gl.getExtension('WEBGL_lose_context'); if (!ext) return { yoq: true };
      const kadr0 = window.__v3d.renderer.info.render.frame;
      ext.loseContext(); await new Promise((o) => setTimeout(o, 600));
      const xabarBor = !!document.querySelector('.v3d-kontekst');
      ext.restoreContext(); await new Promise((o) => setTimeout(o, 1500));
      const k1 = window.__v3d.renderer.info.render.frame; await new Promise((o) => setTimeout(o, 800));
      const k2 = window.__v3d.renderer.info.render.frame;
      return { xabarBor, xabarHaliBor: !!document.querySelector('.v3d-kontekst'), chizish: k2 > k1, kadr0, k1, k2, kontekstYoq: window.__v3d.kontekstYoq };
    });
    if (r.yoq) yoz('QA-031 kontekst tiklanishi', 'INFO', 'WEBGL_lose_context mavjud emas');
    else yoz('QA-031 webglcontextrestored: kontekst qaytgach sahifa tiklanadimi', !r.chizish || r.xabarHaliBor ? 'BUG' : 'OK', `yo‘qolganda xabar=${r.xabarBor}; tiklangandan keyin xabar=${r.xabarHaliBor}, chizish davom etadi=${r.chizish}, kontekstYoq=${r.kontekstYoq}`, r);
    await ctx.close();
  }

  // ── E6: localStorage taqiqlangan (global nomga murojaat SecurityError) ───────
  if (kerak('E6')) {
    const { ctx, pg, log } = await yangi(b, port, { init: () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }); } });
    await pg.goto(url(port, '/uy/' + Q)); const ok = await tayyor(pg, 'hall', 20000);
    const xabar = await pg.evaluate(() => document.getElementById('uy-xabar')?.textContent?.trim() || '');
    // tuzatishdan keyin: birinchi ekranda «progress saqlanmaydi» ogohlantirishi ko‘rinishi kerak
    const ogoh = await pg.evaluate(() => { const e = document.getElementById('uy-saqlash'); return e && !e.hidden && e.offsetParent !== null ? e.textContent.trim() : ''; });
    yoz('QA-003 brauzer: localStorage taqiqlangan', ok && /shu seans/.test(ogoh) ? 'OK' : 'BUG', `zal ochildi=${ok}, uy-xabar=«${xabar}», ogohlantirish=«${ogoh.slice(0, 70)}», sahifaXato=${JSON.stringify(log.sahifaXato)}`, log);
    await ctx.close();
  }

  // ── E7: ikki tab — progress ustiga yozish ───────────────────────────────
  if (kerak('E7')) {
    const { ctx, pg: A } = await yangi(b, port);
    await A.goto(url(port, '/uy/' + Q)); await tayyor(A, 'hall');
    const B = await ctx.newPage(); await B.goto(url(port, '/uy/' + Q)); await tayyor(B, 'hall');
    await A.evaluate(() => window.__uy.progress.xonaTugadi('lab-1', { ball: 90, vaqt: 30, xato: 0 }));
    await B.waitForTimeout(5500); // B ning 5 s autosave / faoliyat yozuvi
    const saqlangan = await B.evaluate(() => JSON.parse(localStorage.getItem('uy:progress:v1') || '{}').xonalar?.['lab-1']?.tugadi === true);
    yoz('QA-001 brauzer: ikki tab (A xonani tugatdi, B 5 s dan keyin yozdi)', saqlangan ? 'OK' : 'BUG', `lab-1 saqlanganda qoldi=${saqlangan}`);
    await ctx.close();
  }

  // ── E8: xotira/tween o‘sishi — 12 o‘tish ───────────────────────────────
  if (kerak('E8')) {
    const { ctx, pg, log } = await yangi(b, port);
    let navigatsiya = 0; pg.on('framenavigated', (f) => { if (f === pg.mainFrame()) navigatsiya++; });
    await pg.goto(url(port, '/uy/' + Q)); await tayyor(pg, 'hall'); navigatsiya = 0;
    const ketma = ['lab-1', 'hall', 'lab-2', 'hall', 'lab-3', 'hall', 'lab-1', 'hall', 'lab-2', 'hall', 'lab-3', 'hall'];
    const grafik = [];
    const olchov = (id) => pg.evaluate(() => { const r = window.__v3d.renderer.info; return { geom: r.memory.geometries, tex: r.memory.textures, prog: r.programs?.length ?? null, tween: window.__uy.tweenlarSoni?.() ?? null, heap: performance.memory?.usedJSHeapSize ?? null, yaratildi: window.__uy.loader.hisob.yaratildi, tozalandi: window.__uy.loader.hisob.tozalandi }; });
    grafik.push({ id: 'hall(0)', ...(await olchov()) });
    for (const id of ketma) {
      const t0 = Date.now();
      await pg.evaluate((x) => window.__uy.loader.yukla(x, 'x'), id).catch((e) => log.sahifaXato.push(String(e)));
      await tayyor(pg, id, 40000); await pg.waitForTimeout(600);
      grafik.push({ id, ms: Date.now() - t0, ...(await olchov()) });
    }
    const hallar = grafik.filter((g) => g.id.startsWith('hall'));
    const g0 = hallar[1], gN = hallar[hallar.length - 1];
    const osdi = gN.geom > g0.geom + 5 || gN.tex > g0.tex + 5 || (gN.tween ?? 0) > (g0.tween ?? 0) + 2;
    yoz('E8 xotira: 12 o‘tish (hall→xona→hall…)', osdi ? 'BUG' : 'OK', `zal geom ${g0.geom}→${gN.geom}, tex ${g0.tex}→${gN.tex}, tween ${g0.tween}→${gN.tween}, yaratildi/tozalandi ${gN.yaratildi}/${gN.tozalandi}, heap ${(g0.heap / 1e6).toFixed(1)}→${(gN.heap / 1e6).toFixed(1)} MB, 12 o‘tishda sahifa navigatsiyasi ${navigatsiya} marta (kutilgan 0 — bitta uzluksiz sahifa)`, { grafik, log, navigatsiya });
    if (navigatsiya) yoz('E8b bitta navigatsiya', 'BUG', `framenavigated ${navigatsiya}`);
    fs.writeFileSync(path.join(__dirname, 'natija', 'xotira-grafik.json'), JSON.stringify(grafik, null, 1));
    await ctx.close();
  }

  // ── E9: tez eshik/qaytish (poyga) ───────────────────────────────────────
  if (kerak('E9')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, '/uy/' + Q)); await tayyor(pg, 'hall');
    const r = await pg.evaluate(async () => {
      const l = window.__uy.loader; const natija = [];
      const p1 = l.yukla('lab-1', 'x'); const p2 = l.yukla('lab-2', 'x'); const p3 = l.yukla('hall', 'x');
      natija.push(await p1.catch((e) => 'xato ' + e), await p2.catch((e) => 'xato ' + e), await p3.catch((e) => 'xato ' + e));
      await new Promise((o) => setTimeout(o, 800));
      return { natija, joriy: l.joriy?.id || null, band: l.band };
    });
    yoz('E9 poyga: yukla×3 ketma-ket (band bo‘lsa e’tiborsiz)', r.joriy === 'lab-1' && !r.band ? 'INFO' : 'BUG', `natija=${JSON.stringify(r.natija)}, joriy=${r.joriy}, band=${r.band} — 2-3-bosishlar JIM yo‘qoladi (foydalanuvchi qaysi eshikni bosgani eslab qolinmaydi)`, { r, log });
    await ctx.close();
  }

  // ── E10: viewportlar ───────────────────────────────────────────────────
  if (kerak('E10')) for (const [w, h] of [[667, 375], [844, 390], [926, 428], [915, 412], [1000, 412], [1334, 750]]) {
    const { ctx, pg, log } = await yangi(b, port, { vp: { width: w, height: h } });
    await pg.goto(url(port, '/uy/' + Q + '&yoriqsiz=1')); const ok = await tayyor(pg, 'hall');
    const o = await pg.evaluate(() => ({ cw: document.querySelector('canvas')?.getBoundingClientRect().width, ch: document.querySelector('canvas')?.getBoundingClientRect().height, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
    const sig = o.sw <= o.iw + 1; // gorizontal skroll yo‘q; vertikal skroll 2D sahifada normal (ma’lumot uchun)
    yoz(`E10 viewport ${w}×${h}`, ok && sig ? 'OK' : 'BUG', `zal=${ok}, canvas ${Math.round(o.cw)}×${Math.round(o.ch)}, scroll ${o.sw}×${o.sh} (oyna ${o.iw}×${o.ih}; vertikal ortiqcha ${Math.max(0, o.sh - o.ih)} px), xato ${log.xato.length + log.sahifaXato.length}`, { o, log });
    await ctx.close();
  }

  // ── E11: tez-tez resize/orientation ──────────────────────────────────
  if (kerak('E11')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, '/uy/' + Q + '&yoriqsiz=1')); await tayyor(pg, 'hall');
    const bosh = await pg.evaluate(() => Math.round(document.querySelector('canvas').getBoundingClientRect().width));
    for (const [w, h] of [[375, 667], [667, 375], [320, 480], [926, 428], [667, 260], [667, 375]]) { await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(250); }
    const o = await pg.evaluate(() => ({ cw: document.querySelector('canvas')?.getBoundingClientRect().width, iw: innerWidth, kadr: window.__v3d.renderer.info.render.frame }));
    await pg.waitForTimeout(500);
    const k2 = await pg.evaluate(() => window.__v3d.renderer.info.render.frame);
    yoz('E11 tez resize/orientation (6 marta)', Math.abs(o.cw - bosh) <= 2 && k2 > o.kadr && !log.sahifaXato.length ? 'OK' : 'BUG', `canvas ${Math.round(o.cw)} (boshida ${bosh}), chizish davom=${k2 > o.kadr}, sahifaXato=${log.sahifaXato.length}`, log);
    await ctx.close();
  }

  // ── E12: VR klaviatura pulti (kompyuterda): modifikator, tiqilgan tugma, Esc ──────────────
  if (kerak('E12')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, '/uy/' + Q + '&yoriqsiz=1&vr_fps=0')); await tayyor(pg, 'hall');
    await pg.click('#b-vr'); await pg.click('.vr-kir'); await pg.waitForFunction(() => window.__vr?.faol, null, { timeout: 15000 });
    const r = await pg.evaluate(async () => {
      const kd = (code, extra = {}) => { const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...extra }); document.dispatchEvent(e); return e.defaultPrevented; };
      const ku = (code) => document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, cancelable: true }));
      const out = {};
      out.ctrlS = kd('KeyS', { ctrlKey: true }); ku('KeyS');
      out.ctrlD = kd('KeyD', { ctrlKey: true }); ku('KeyD');
      out.metaL = kd('KeyL', { metaKey: true }); ku('KeyL');
      out.arrow = kd('ArrowUp'); // brauzer scroll — VR da kerak emas
      // tiqilgan tugma: W bosildi, oyna fokusdan chiqdi (keyup yo‘q)
      kd('KeyW'); window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((o) => setTimeout(o, 300));
      out.tiqilgan = window.__vr.bosilgan.has('KeyW');
      ku('KeyW');
      // Esc: darhol chiqadimi (tasdiqsiz)?
      kd('Escape'); await new Promise((o) => setTimeout(o, 800));
      out.escdanKeyinVrFaol = window.__vr.faol; out.escdanKeyinSessiya = window.__uy.sessiya.faol;
      out.modal = !!document.querySelector('dialog[open]');
      return out;
    });
    yoz('QA-050 VR pulti: Ctrl/Cmd+S/D/L brauzer yorliqlarini bloklaydi', r.ctrlS || r.ctrlD || r.metaL ? 'BUG' : 'OK', `defaultPrevented: Ctrl+S=${r.ctrlS}, Ctrl+D=${r.ctrlD}, Cmd+L=${r.metaL}`, r);
    yoz('QA-051 VR pulti: oyna fokusni yo‘qotganda bosilgan tugma «tiqilib» qoladi', r.tiqilgan ? 'BUG' : 'OK', `blur/visibilitychange dan keyin bosilgan.has(KeyW)=${r.tiqilgan} (yurish davom etadi)`, r);
    yoz('QA-052 VR pulti: Esc tasdiqsiz chiqaradi (Android «orqaga» esa tasdiq so‘raydi)', !r.escdanKeyinVrFaol && !r.modal ? 'INFO' : 'OK', `Esc dan keyin vr.faol=${r.escdanKeyinVrFaol}, sessiya.faol=${r.escdanKeyinSessiya}, tasdiq oynasi=${r.modal}`, r);
    yoz('E12 ArrowUp preventDefault', 'INFO', `ArrowUp defaultPrevented=${r.arrow} (VR da klaviatura skrolli kerak emas — QURILMADA tekshirish shart emas)`, r);
    await ctx.close();
  }

  // ── E13: imtihon taymeri — sessiya pauzasida to‘xtaydimi ───────────────────────
  if (kerak('E13')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, '/uy/' + Q + '&yoriqsiz=1')); await tayyor(pg, 'hall');
    await pg.evaluate(() => window.__uy.sozlama.set('rejim', 'imtihon'));
    await pg.evaluate(() => window.__uy.loader.yukla('lab-1', 'x')); await tayyor(pg, 'lab-1');
    const r = await pg.evaluate(async () => {
      const j = window.__uy.loader.joriy; const top = j.top;
      if (!top || top.qolgan() == null) return { yoq: true, rejim: window.__uy.sozlama.get().rejim, top: !!top };
      window.__uy.sessiya.faol = true; window.__uy.sessiya.seans = { boshlandi: Date.now(), tugatilgan: [] };
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      window.__uy.sessiya.visibility(); // vrBoshla() da ulanadigan visibilitychange tinglovchisi bilan bir xil yo‘l
      const q0 = top.qolgan(); await new Promise((o) => setTimeout(o, 3000)); const q1 = top.qolgan();
      const pauzada = window.__uy.sessiya.pauzada;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); window.__uy.sessiya.pauzada = false;
      window.__uy.sessiya.faol = false;
      return { q0, q1, pauzada, ayirma: q0 - q1 };
    });
    if (r.yoq) yoz('QA-053 imtihon taymeri', 'INFO', `taymer yaratilmadi (${JSON.stringify(r)})`);
    else yoz('QA-053 imtihon taymeri: sessiya pauzada ham ketadi', r.pauzada && r.ayirma > 2.5 ? 'BUG' : 'OK', `pauzada=${r.pauzada}; 3 s pauzada qolgan vaqt ${r.q0.toFixed(1)}→${r.q1.toFixed(1)} s (ayirma ${r.ayirma.toFixed(1)})`, r);
    await ctx.close();
  }

  // ── E14: VR dan SessionManager'ni chetlab chiqish (Esc / to‘liq ekrandan chiqish) ───────────
  if (kerak('E14')) {
    const { ctx, pg, log } = await yangi(b, port);
    await pg.goto(url(port, '/uy/' + Q + '&yoriqsiz=1&vr=1&vr_fps=0')); await tayyor(pg, 'hall');
    await pg.waitForFunction(() => window.__uy?.sessiya?.faol && window.__vr?.faol, null, { timeout: 20000 }).catch(() => null);
    const bosh = await pg.evaluate(() => ({ sessiya: window.__uy.sessiya.faol, vr: window.__vr.faol }));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(700);
    const t1 = await pg.evaluate(() => ({ sessiya: window.__uy.sessiya.faol, vr: window.__vr.faol, natija: !document.getElementById('uy-natija').hidden, saqlangan: JSON.parse(localStorage.getItem('uy:progress:v1') || '{}').sessiya?.tugadi }));
    await pg.waitForTimeout(5500); // yana bitta autosave tiki
    const t2 = await pg.evaluate(() => ({ saqlangan: JSON.parse(localStorage.getItem('uy:progress:v1') || '{}').sessiya, davomMumkin: !!window.__uy.sessiya.davomMumkin() }));
    const yiqildi = bosh.sessiya && bosh.vr && !t1.vr && t1.sessiya;
    yoz('QA-054 Esc bilan VR dan chiqilganda SessionManager seansi tugamaydi', yiqildi ? 'BUG' : bosh.sessiya ? 'OK' : 'INFO',
      `boshida sessiya=${bosh.sessiya}, vr=${bosh.vr}; Esc dan keyin vr=${t1.vr}, sessiya.faol=${t1.sessiya}, natijalar ko‘rinadi=${t1.natija}; 5 s dan keyin saqlangan.tugadi=${t2.saqlangan?.tugadi}, «Davom ettirish» taklifi=${t2.davomMumkin}`, { bosh, t1, t2, log });
    await ctx.close();
  }

  fs.writeFileSync(path.join(__dirname, 'natija', tanlangan.length ? 'brauzer-qismiy.json' : 'brauzer.json'), JSON.stringify(NATIJA, null, 1));
  const bug = NATIJA.filter((x) => x.holat === 'BUG').length;
  console.log(`\nJAMI ${NATIJA.length}: BUG ${bug}, OK ${NATIJA.filter((x) => x.holat === 'OK').length}, INFO ${NATIJA.filter((x) => x.holat === 'INFO').length}`);
  await b.close(); s.close();
  process.exit(bug ? 1 : 0);
})().catch((e) => { console.error('QA e2e o‘zi yiqildi:', e); process.exit(2); });
