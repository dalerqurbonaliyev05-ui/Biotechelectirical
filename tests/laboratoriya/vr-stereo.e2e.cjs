// VR stereo geometriyasi (Shinecon SC-G12, iPhone 7 667×375 @2): A/B/C/D rejimlari va qabul mezonlari.
//   NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-stereo.e2e.cjs [skrinshot-papka]
// (Playwright kerak; `node --test` to‘plamiga kirmaydi.) Chromium (SwiftShader — dasturiy GPU, FPS ma’nosiz).
// Tekshiriladi: A eski xulqni aynan qaytaradi; C/D da principal point (kamera «oldinga» proyeksiyasi) = nishon = linza o‘qi;
// raycast shu nuqtadan (bosh kamerasi NDC 0,0); D da 4 stansiyada eng yaqin obyekt disparitet ≤ 1.5%; hech bir UI elementi
// o‘rta chiziqni kesmaydi / yarim chetida qirqilmaydi; FPS < 30 da buzilish avtomatik o‘chadi (markaz siljishi saqlanadi).
// Haqiqiy qo‘shilish (fusion) faqat qutida, ko‘z bilan tekshiriladi.
const http = require('http');
const fs = require('fs');
const path = require('path');
const pw = require('playwright');

const ILDIZ = path.resolve(__dirname, '../..');
const RASM = process.argv[2] || null;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';
const REJIM = {
  A: 'vr_center=half&vr_stereo=1&vr_k1=0&vr_mask=0&vr_dark=0',
  B: 'vr_center=half&vr_stereo=0&vr_k1=0&vr_mask=0&vr_dark=0',
  C: 'vr_center=lens&vr_stereo=0&vr_k1=0&vr_mask=0&vr_dark=0',
  D: 'vr_center=lens&vr_stereo=auto&vr_k1=0.34&vr_mask=1&vr_dark=1&vr_fps=0',
};
const STANSIYALAR = ['Q1', 'X1', 'SA1', 'HL1'];

function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (/^\/laboratoriya\/[a-z0-9-]+\/?$/.test(p) && !/^\/laboratoriya\/(simulyator|vendor|schemes|docs|engine|tools|ikonka)\/?$/.test(p)) p = '/laboratoriya/mashq.html';
      if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(ILDIZ, p), (e, d) => {
        if (e) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(d);
      });
    }).listen(0, () => ok(s));
  });
}

async function och(b, port, q) {
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  await pg.route('**/fonts.g*', (r) => r.abort());
  await pg.goto(`http://localhost:${port}/laboratoriya/yoritish-01?rejim=vr&debug=1&pr=2&${q}`);
  await pg.waitForFunction(() => window.__vr && !window.__vr.kirish.hidden, null, { timeout: 30000 });
  await pg.click('.vr-kir');
  await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 8000 });
  await pg.waitForTimeout(1500);
  return { ctx, pg, xatolar };
}

/** Holat: nishon, principal point (oldinga proyeksiya), raycast yo‘nalishi, yo‘l, disparitet, UI kesishmalari. */
const holat = (pg) => pg.evaluate(() => {
  const v = window.__vr, v3 = window.__v3d, cam = v3.camera;
  const q = document.querySelector('.vr-qatlam').getBoundingClientRect();
  const W = q.width, mid = q.left + W / 2;
  const rc = (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2 - q.left, y: b.top + b.height / 2 - q.top, l: b.left, r: b.right, w: b.width }; };
  const g = v.g || v.geom();
  const buz = v.buzilishYoqmi();
  const pp = v.eski ? null : [0, 1].map((i) => { const p = v.linza.oldingaEkranda(cam, i, g, buz); return p && { x: g.vp[i][0] + p.x, y: p.y }; });
  // raycast: bosh kamerasidan NDC (0, 0) — kameraning «oldinga» yo‘nalishi
  const ray = v3._ray || (v3.tanlaNdc(0, 0), v3._ray);
  ray.setFromCamera({ x: 0, y: 0 }, cam);
  const old = cam.getWorldDirection(cam.position.clone());
  const rayDot = ray.ray.direction.dot(old);
  // UI: ko‘rinadigan elementlar o‘rta chiziqni kesmasin, yarim chetida qirqilmasin
  const tanlov = '.vr-nishon, .vr-halqa.on, .vr-xabar, .vr-belgi, .vr-menyu, .vr-mt, .vr-dbg, .vr-fov-tugmalar, .v3d-dbg';
  const kesish = [];
  for (const e of document.querySelectorAll(tanlov)) {
    const st = getComputedStyle(e);
    if (st.display === 'none' || st.visibility === 'hidden' || e.closest('[hidden]')) continue;
    const b = e.getBoundingClientRect();
    if (!b.width || (e.classList.contains('vr-xabar') && !e.textContent)) continue;
    if (b.left < mid - 0.5 && b.right > mid + 0.5) kesish.push(`${e.className}: o‘rta chiziq (${b.left.toFixed(0)}–${b.right.toFixed(0)})`);
    if (b.left < q.left - 0.5 || b.right > q.right + 0.5) kesish.push(`${e.className}: ekrandan chiqdi`);
  }
  return {
    eski: v.eski, yol: v.yolKadr?.yol || 'stereo', eyeSep: v.stereo.eyeSep, s: v.sKadr, zMin: v.zMin, disp: v.disparitetFoizi(g),
    nishon: [...v.nishonlar].map(rc), inlineNishon: v.nishonlar[0].style.left, pp, ndcShift: g.ndcShift, fov: cam.fov,
    rayDot, kesish, bg: `#${v3.scene.background.getHexString()}`, exp: v3.renderer.toneMappingExposure, kamera: cam.position.toArray(),
    avtoOchiq: v.buzilishAvtoOchiq,
  };
});

async function sina(b, port) {
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  // --- A: eski xulq aynan
  {
    const { ctx, pg, xatolar } = await och(b, port, REJIM.A);
    await pg.evaluate(() => window.__vr.joygaOt('Q1')); await pg.waitForTimeout(1200);
    const h = await holat(pg);
    ok(h.eski && h.yol === 'stereo' && Math.abs(h.eyeSep - 0.0645) < 1e-9 && h.fov === 75, `A: THREE.StereoCamera, kameralar orasi = to‘liq IPD (${h.eyeSep}), FOV 75`);
    ok(h.inlineNishon === '' && Math.abs(h.nishon[0].x - 667 * 0.25) < 1.5 && Math.abs(h.nishon[1].x - 667 * 0.75) < 1.5, `A: nishon yarim markazlarida (25%/75%: ${h.nishon.map((n) => n.x.toFixed(1))})`);
    ok(h.bg === '#dfe3e8' && h.exp === 0.9, `A: fon va ekspozitsiya o‘zgarmagan (${h.bg}, ${h.exp})`);
    ok(Math.abs(h.kamera[2] - 0.699) < 0.01, `A: stansiya masofasi eski (z ${h.kamera[2].toFixed(3)})`);
    ok(h.kesish.length === 0, `A: UI o‘rta chiziqni kesmaydi (${h.kesish.slice(0, 2).join('; ') || 'ok'})`);
    console.log(`     A disparitet (SHIT, eski): ${h.disp.toFixed(2)}% (Zmin ${h.zMin.toFixed(2)} m)`);
    if (RASM) await pg.screenshot({ path: path.join(RASM, 'A.png') });
    ok(xatolar.length === 0, `A: xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  // --- B: stereo 0
  {
    const { ctx, pg } = await och(b, port, REJIM.B);
    const h = await holat(pg);
    ok(h.eski && h.eyeSep === 0 && h.disp === 0, 'B: ikkala ko‘zga bir xil rasm (eyeSep 0, disparitet 0)');
    if (RASM) await pg.screenshot({ path: path.join(RASM, 'B.png') });
    await ctx.close();
  }
  // --- C va D: principal point = nishon = linza o‘qi; raycast
  for (const k of ['C', 'D']) {
    const { ctx, pg, xatolar } = await och(b, port, REJIM[k]);
    const disp = [];
    for (const id of STANSIYALAR) {
      await pg.evaluate((i) => window.__vr.joygaOt(i), id);
      await pg.waitForTimeout(2200); // s_auto yumshoq yaqinlashadi (τ 0.3 s)
      const h = await holat(pg);
      disp.push([id, h.disp, h.zMin, h.s]);
      if (id === 'Q1') {
        const kut = 333 / 2 * (1 + h.ndcShift);
        ok(!h.eski && Math.abs(h.ndcShift + 0.240) < 0.001, `${k}: ndcShift ${h.ndcShift.toFixed(3)} (iPhone 7, IPD 64.5)`);
        ok(h.pp && [0, 1].every((i) => Math.abs(h.pp[i].x - h.nishon[i].x) < 1 && Math.abs(h.pp[i].y - h.nishon[i].y) < 1),
          `${k}: principal point (oldinga proyeksiya) = nishon (${h.pp?.map((p) => p.x.toFixed(1))} / ${h.nishon.map((n) => n.x.toFixed(1))})`);
        ok(Math.abs(h.nishon[0].x - kut) < 1 && Math.abs(h.nishon[1].x - (667 - 333 + 333 / 2 * (1 - h.ndcShift))) < 1, `${k}: nishon linza o‘qida (chap ${h.nishon[0].x.toFixed(1)} ≈ ${kut.toFixed(1)})`);
        ok(h.rayDot > 0.99999, `${k}: raycast bosh kamerasi «oldinga» yo‘nalishi bo‘ylab (dot ${h.rayDot.toFixed(6)})`);
        ok(h.yol === (k === 'C' ? 'togri' : 'rt'), `${k}: chizish yo‘li ${h.yol}`);
        if (k === 'D') ok(h.bg === '#0b0b10' && h.exp === 0.6, `D: qorong‘i fon va ekspozitsiya (${h.bg}, ${h.exp})`);
        ok(h.kesish.length === 0, `${k}: UI o‘rta chiziqni kesmaydi va qirqilmaydi (${h.kesish.slice(0, 2).join('; ') || 'ok'})`);
        if (RASM) await pg.screenshot({ path: path.join(RASM, `${k}.png`) });
      }
    }
    if (k === 'D') {
      ok(disp.every(([, d]) => d <= 1.5 + 0.02), `D: eng yaqin obyekt disparitet ≤ 1.5% (${disp.map(([i, d, z, s]) => `${i} ${d.toFixed(2)}% Z ${z.toFixed(2)} s ${s.toFixed(2)}`).join('; ')})`);
      ok(disp.every(([, , z]) => z >= 0.95), `D: stansiyalarda eng yaqin obyekt ≥ ~1 m (${disp.map(([i, , z]) => `${i} ${z.toFixed(2)}`).join(', ')})`);
    }
    ok(xatolar.length === 0, `${k}: xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  // --- D rejimida mavjud funksiyalar: tegib tanlash, nazar (dwell) bilan teleport, pastga qarab menyu, ✕ belgisi → tasdiq, Esc, uyg‘oq tutish
  {
    const { ctx, pg, xatolar } = await och(b, port, REJIM.D);
    const qarat = (yaw, pitch) => pg.evaluate(([y, p]) => { window.__vr.yaw = y; window.__vr.pitch = p; window.__vr.pauza = 0; }, [yaw, pitch]);
    const belgi = (id) => pg.evaluate((i) => { const j = window.__vr.joylar.find((x) => x.id === i); return [j.yaw, j.pitch]; }, id);
    ok(await pg.evaluate(() => window.__vr.sensor === 'yoq' && window.__vr.uygoq?.faol === true), 'D: sensorsiz boshqaruv (surish) va ekran uyg‘oq tutilmoqda');
    // nazar bilan teleport: KALIT belgisiga ~1.2 s qarab turish
    await qarat(...await belgi('SA1'));
    await pg.waitForFunction(() => window.__vr.joriyJoy === 'SA1', null, { timeout: 8000 }).catch(() => {});
    ok(await pg.evaluate(() => window.__vr.joriyJoy === 'SA1'), 'D: nazar (dwell) bilan KALIT stansiyasiga o‘tdi');
    // tegib tanlash: nishonni klemmaga qaratib, ekranga tegish
    await pg.evaluate(() => {
      const v3 = window.__v3d, cam = v3.camera, k = [...v3.kl.entries()].find(([f]) => f.startsWith('SA1.'));
      const p = k[1].hit.getWorldPosition(cam.position.clone()).sub(cam.position);
      window.__vr.yaw = Math.atan2(-p.x, -p.z); window.__vr.pitch = Math.atan2(p.y, Math.hypot(p.x, p.z)); window.__sa1 = k[0];
    });
    await pg.waitForTimeout(600);
    const nish = await pg.evaluate(() => { const b = document.querySelector('.vr-nishon.chap').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await pg.mouse.click(nish[0], nish[1]);
    await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => window.__lab.tanlangan === window.__sa1), `D: tegish — nishon ostidagi klemma tanlandi (${await pg.evaluate(() => window.__lab.tanlangan)})`);
    await pg.evaluate(() => window.__lab.bosh?.());
    // pastga qarab menyu
    await qarat(await pg.evaluate(() => window.__vr.boshYaw), -45 * Math.PI / 180);
    await pg.waitForFunction(() => !!window.__vr.menyu, null, { timeout: 8000 }).catch(() => {});
    ok(await pg.evaluate(() => !!window.__vr.menyu), 'D: pastga qarab turish — menyu ochildi');
    await qarat(await pg.evaluate(() => window.__vr.boshYaw), 0);
    await pg.waitForFunction(() => !window.__vr.menyu, null, { timeout: 8000 }).catch(() => {});
    // ✕ belgisi (o‘rta chiziqdagi «×» o‘rniga) → chiqish tasdig‘i
    await qarat(...await belgi('__chiqish'));
    await pg.waitForFunction(() => window.__vr.menyu?.items.some((i) => i.k === 'chiqish_ha'), null, { timeout: 8000 }).catch(() => {});
    ok(await pg.evaluate(() => JSON.stringify(window.__vr.menyu?.items.map((i) => i.k)) === '["chiqish_ha","bekor"]'), 'D: ✕ belgisiga qarab turish — chiqish tasdig‘i menyusi');
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => !window.__vr.faol && window.__vr.uygoq?.faol === false && window.__v3d.scene.background.getHexString() === 'dfe3e8'),
      'D: Esc — VR dan chiqdi, uyg‘oq tutish o‘chdi, fon/ekspozitsiya tiklandi');
    ok(xatolar.length === 0, `D funksiyalar: xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  // --- FPS < 30: buzilish avtomatik o‘chadi, markaz siljishi saqlanadi (SwiftShader sekin — tabiiy sinov)
  {
    const { ctx, pg } = await och(b, port, 'vr_center=lens&vr_stereo=auto&vr_k1=0.34&vr_mask=1&vr_dark=1');
    const oldin = await holat(pg);
    await pg.waitForFunction(() => window.__vr.buzilishAvtoOchiq, null, { timeout: 20000 }).catch(() => {});
    await pg.waitForTimeout(600);
    const h = await holat(pg);
    ok(oldin.yol === 'rt' && h.avtoOchiq && h.yol === 'togri', `FPS < 30: buzilish o‘chdi (${oldin.yol} → ${h.yol})`);
    ok(h.pp && Math.abs(h.pp[0].x - h.nishon[0].x) < 1 && Math.abs(h.ndcShift + 0.240) < 0.001, 'FPS < 30 dan keyin ham principal point linza o‘qida');
    const maska = await pg.evaluate(() => [...document.querySelectorAll('.vr-maska')].every((m) => !m.hidden));
    ok(maska, 'FPS < 30 dan keyin qora doira (CSS maska) saqlandi');
    await ctx.close();
  }
  return nat;
}

(async () => {
  if (RASM) fs.mkdirSync(RASM, { recursive: true });
  const s = await server();
  const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let hammasi = true;
  console.log(`## chromium (${b.version()})`);
  for (const [sh, m] of await sina(b, s.address().port)) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) hammasi = false; }
  await b.close();
  s.close();
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
