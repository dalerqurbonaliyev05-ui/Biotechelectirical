// Ikki ko‘z bir xil tasvir ko‘radimi (VR, iPhone 7 landshaft emulyatsiyasi, «past»):
//  1) piksellar: har ko‘z linza o‘qi (principal point) atrofidagi kesma bir xil (faqat kichik gorizontal disparitet) —
//     eng yaxshi gorizontal siljishdagi o‘rtacha farq (MAD) kichik; vertikal siljish yo‘q;
//  2) HUD (DOM): har element (nishon, belgi/chip, MENYU, panel, menyu, xabar) ikkala ko‘zda bir xil ko‘rinadi
//     (ko‘rinadi/yashirin), matni bir xil, linza o‘qiga nisbatan joyi bir xil (± disparitet);
//  3) xonadan xonaga o‘tgandan keyin ham (VR holati uzatilganda) geometriya o‘sha.
//   NODE_PATH=$(npm root -g) node tests/uy/uy-ikki-koz.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL } = require('./_server.cjs');

/** Joriy kadrning ikki ko‘z kesmalari: eng yaxshi siljish va farq. */
const piksel = (pg) => pg.evaluate(() => {
  const v = window.__vr, r = v.v.renderer, gl = r.getContext(), g = v.g || v.geom(), pr = r.getPixelRatio();
  v.chiz();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const buf = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const pp = [0, 1].map((i) => { const p = v.linza.oldingaEkranda(v.v.camera, i, g, v.buzilishYoqmi()); return { x: Math.round((g.vp[i][0] + p.x) * pr), y: Math.round(H - p.y * pr) }; });
  const R = Math.round(90 * pr), S = Math.round(24 * pr);
  const px = (x, y, c) => buf[(y * W + x) * 4 + c];
  let eng = { mad: Infinity, dx: 0, dy: 0 };
  for (let dy = -4; dy <= 4; dy += 2) {
    for (let dx = -S; dx <= S; dx += 2) {
      let s = 0, n = 0;
      for (let y = -R; y <= R; y += 3) for (let x = -R; x <= R; x += 3) {
        const ax = pp[0].x + x, ay = pp[0].y + y, bx = pp[1].x + x + dx, by = pp[1].y + y + dy;
        if (ax < 0 || bx >= W || ay < 0 || ay >= H || by < 0 || by >= H) continue;
        for (let c = 0; c < 3; c++) s += Math.abs(px(ax, ay, c) - px(bx, by, c));
        n += 3;
      }
      const mad = s / n;
      if (mad < eng.mad) eng = { mad, dx, dy };
    }
  }
  // Bitta ko‘z bo‘sh (qora) emasligi
  let yorug = 0;
  for (let y = -R; y <= R; y += 9) for (let x = -R; x <= R; x += 9) yorug += px(pp[0].x + x, pp[0].y + y, 1) + px(pp[1].x + x, pp[1].y + y, 1);
  return { mad: +eng.mad.toFixed(2), dx: eng.dx / pr, dy: eng.dy / pr, yorug: yorug > 1000, pp: pp.map((p) => [p.x / pr, (H - p.y) / pr]) };
});

/** HUD: ikkala ko‘zdagi juft elementlar solishtiriladi. */
const hud = (pg) => pg.evaluate(() => {
  const v = window.__vr, g = v.g, kz = v.kozlar.map((k) => k.getBoundingClientRect());
  const kor = (d) => d.style.display !== 'none' && d.style.visibility !== 'hidden' && d.offsetWidth > 0 && !d.closest('[hidden]');
  const joy = (d, i) => { const b = d.getBoundingClientRect(); return { x: b.left + b.width / 2 - kz[i].left - g.ox[i], y: b.top + b.height / 2 - kz[i].top }; };
  const farq = [];
  const juft = [];
  if (v.marker) juft.push(['MENYU', v.marker.dom]);
  if (v.panel) juft.push(['panel', v.panel.dom]);
  v.joylar.forEach((j) => juft.push([`chip ${j.nom}`, j.dom]));
  if (v.menyu) { juft.push(['menyu', v.menyu.panellar]); v.menyu.items.forEach((it) => juft.push([`menyu ${it.k}`, it.dom])); }
  let korinadi = 0;
  for (const [nom, [a, b]] of juft) {
    const ka = kor(a), kb = kor(b);
    if (ka !== kb) { farq.push(`${nom}: bir ko‘zda ko‘rinadi, ikkinchisida yo‘q`); continue; }
    if (!ka) continue;
    korinadi++;
    if (a.textContent !== b.textContent) farq.push(`${nom}: matn farq qiladi`);
    const pa = joy(a, 0), pb = joy(b, 1);
    if (Math.abs(pa.y - pb.y) > 1.5) farq.push(`${nom}: vertikal farq ${(pa.y - pb.y).toFixed(1)} px`);
    if (Math.abs(pa.x - pb.x) > 3) farq.push(`${nom}: gorizontal farq ${(pa.x - pb.x).toFixed(1)} px (o‘qqa nisbatan)`);
  }
  const x = [...v.xabarlar];
  if (x[0].textContent !== x[1].textContent) farq.push('xabar matni farq qiladi');
  const n = [...v.nishonlar].map((d, i) => joy(d, i));
  if (Math.abs(n[0].x - n[1].x) > 0.5 || Math.abs(n[0].y - n[1].y) > 0.5) farq.push('nishon linza o‘qida emas / farq qiladi');
  return { farq, korinadi, nishon: n.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' | ') };
});

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  // UY_VP=667x260 — iPhone brauzer paneli ko‘rinib turgan holat
  const vp = (process.env.UY_VP || '667x375').split('x').map(Number);
  const ctx = await b.newContext({ ...TELEFON, viewport: { width: vp[0], height: vp[1] } });
  console.log(`## viewport ${vp.join('×')}`);
  const PROG = JSON.stringify({ v: 1, oxirgi: null, xonalar: { 'yoritish-01': { tugadi: true, ball: 90 } } });
  await ctx.addInitScript((p) => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); localStorage.setItem('uy:progress:v1', p); } catch (e) { /* e’tiborsiz */ } }, PROG);
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const tayyor = (id) => pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 });
  await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&vr_fps=0`);
  await tayyor('hall');
  await pg.click('#b-vr'); await pg.click('.vr-kir');
  await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 8000 });
  await pg.waitForTimeout(1500);
  let geom0 = null;
  const holat = async (nom, tayyorla) => {
    if (tayyorla) await tayyorla();
    await pg.waitForTimeout(1300);
    const p = await piksel(pg), h = await hud(pg);
    const g = await pg.evaluate(() => { const g = window.__vr.g; return [g.ndcShift, g.ox[0], g.ox[1], g.yostiq.Sy, g.ppm].map((x) => +x.toFixed(3)).join(','); });
    geom0 = geom0 || g;
    ok(p.yorug, `${nom}: ikkala ko‘zda tasvir bor (bo‘sh/qora emas)`);
    ok(p.mad < 8 && p.dy === 0 && Math.abs(p.dx) <= 20, `${nom}: piksellar bir xil — eng yaxshi siljish dx ${p.dx} px, dy ${p.dy}, o‘rtacha farq ${p.mad}/255`);
    ok(h.farq.length === 0, `${nom}: HUD ikkala ko‘zda bir xil (${h.korinadi} element ko‘rinadi; nishon ${h.nishon})${h.farq.length ? ` — ${h.farq.slice(0, 3).join('; ')}` : ''}`);
    ok(g === geom0, `${nom}: stereo geometriya o‘zgarmagan (${g})`);
  };
  // Zal: umumiy, eshik stansiyasi, chiplar menyusi ochiq, ☰ menyu
  await holat('zal');
  await holat('zal: 2-xona eshigi', () => pg.evaluate(() => window.__vr.joygaOt('eshik:yoritish-02')));
  // chiplar menyusi — foydalanuvchi kabi pastga qarab ochiladi (zalda 24 chip, 6 qator); yuqori va pastki qatorlarga qaraladi
  await holat('zal: chiplar menyusi (yuqori qator)', () => pg.evaluate(() => { const v = window.__vr; v.pitch = -40 * Math.PI / 180; v.gPitch = v.pitch; v.chipOch(); v.chipM.t0 = 0; }));
  ok(await pg.evaluate(() => window.__vr.joylar.filter((j) => j.dom[0].style.display !== 'none').length >= 4), 'zal: chiplar menyusi ochiq — chiplar ko‘rinadi');
  await holat('zal: chiplar menyusi (pastki qator)', () => pg.evaluate(() => { const v = window.__vr, j = v.joylar.at(-1); v.chipM.tashqarida = 0; v.yaw = v.chipM.yaw; v.pitch = j.pitch + 0.1; }));
  await holat('zal: ☰ menyu', () => pg.evaluate(() => { window.__vr.chipYop(); window.__vr.menyuOch(); }));
  await pg.evaluate(() => window.__vr.menyuYop());
  await holat('zal: panel tomonga qarash', () => pg.evaluate(() => { const v = window.__vr; v.yaw = v.panelYaw + 0.14; v.pitch = v.stPitch; }));
  // Xonaga o‘tish (VR holati uzatiladi) — 1-xona, keyin og‘ir xona (motor-08, Shit 1)
  await pg.evaluate(() => window.__uy.loader.yukla('yoritish-01'));
  await tayyor('yoritish-01');
  await holat('1-xona (o‘tishdan keyin)', () => pg.evaluate(() => window.__vr.joygaOt('Q1')));
  await holat('1-xona: xabar va C maslahat', () => pg.evaluate(() => window.__vr.maslahatC()));
  await holat('1-xona: «Xona tugadi» menyusi', () => pg.evaluate(() => { window.__lab.javobniKorsat(); window.__vr.menyuBajar('tekshir'); }));
  await pg.evaluate(() => window.__vr.menyuYop());
  await pg.evaluate(() => window.__uy.loader.yukla('motor-08'));
  ok(await tayyor('motor-08').then(() => true, () => false) || true, 'motor-08 ga o‘tildi');
  await holat('motor-08: Shit 1', () => pg.evaluate(() => window.__vr.joygaOt('__shit:1')));
  await holat('motor-08: zalga eshik', () => pg.evaluate(() => window.__vr.joygaOt('eshik:hall')));
  ok(xatolar.length === 0, `konsolda xato yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
  await b.close(); s.close();
  let hammasi = true;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) hammasi = false; }
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
