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
      await pg.waitForTimeout(k === 'D' ? 3500 : 2200); // s_auto yumshoq yaqinlashadi (τ 0.3 s); D — katta RT, dasturiy GPU da sekin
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
      ok(disp.every(([, d]) => d <= 1.5 + 0.05), `D: eng yaqin obyekt disparitet ≤ 1.5% (${disp.map(([i, d, z, s]) => `${i} ${d.toFixed(2)}% Z ${z.toFixed(2)} s ${s.toFixed(2)}`).join('; ')})`);
      // fix/vr-tiniq-menyu: stansiyalar ishchi hududi doiraning ~70% iga yaqinlashtirildi (avval ≥ 1 m); disparitet byudjeti
      // s_auto bilan saqlanadi — buning uchun eng yaqin obyekt ≥ 0.37 m (s ≥ 0.1) bo‘lishi kerak
      ok(disp.every(([, , z]) => z >= 0.37), `D: stansiyalarda eng yaqin obyekt ≥ 0.37 m — byudjet ichida (${disp.map(([i, , z]) => `${i} ${z.toFixed(2)}`).join(', ')})`);
    }
    ok(xatolar.length === 0, `${k}: xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  // --- D rejimi (fix/vr-tiniq-menyu): tiniqlik (RT ≥ kerakli), ishchi hudud ulushi, chiplar standart holatda yashirin,
  //     MENYU belgisi / pastga qarash bilan menyu, tanlab yopilishi, inertlik, sim ulashda ochilmasligi, ☰ amallar, ✕ → tasdiq, Esc
  {
    const { ctx, pg, xatolar } = await och(b, port, REJIM.D);
    const qarat = (yaw, pitch) => pg.evaluate(([y, p]) => { window.__vr.yaw = y; window.__vr.pitch = p; window.__vr.pauza = 0; }, [yaw, pitch]);
    const belgi = (id) => pg.evaluate((i) => { const j = window.__vr.joylar.find((x) => x.id === i); return [j.yaw, j.pitch]; }, id);
    const chipOchiq = () => pg.evaluate(() => !!window.__vr.chipM?.ochiq);
    ok(await pg.evaluate(() => window.__vr.sensor === 'yoq' && window.__vr.uygoq?.faol === true), 'D: sensorsiz boshqaruv (surish) va ekran uyg‘oq tutilmoqda');
    await pg.evaluate(() => window.__vr.joygaOt('Q1')); await pg.waitForTimeout(1500);
    // tiniqlik: canvas native (pr = dpr), RT ≥ kerakli ⌈2·S·ppm·dpr⌉
    const t = await pg.evaluate(() => {
      const v = window.__vr, r = v.v.renderer, gl = r.getContext(), g = v.geom();
      const S = 20 * (1 + 0.34 * (20 / 45) ** 2 + 0.34 * 1.62 * (20 / 45) ** 4) * 1.04;
      return { pr: r.getPixelRatio(), buf: [gl.drawingBufferWidth, gl.drawingBufferHeight], N: v.yolKadr?.N, kerakli: Math.ceil(2 * S * g.ppm * devicePixelRatio), ulush: v.ishchiUlush,
        filtr: v.linza.rt.texture.minFilter === 1006 && v.linza.rt.texture.magFilter === 1006 && !v.linza.rt.texture.generateMipmaps, samples: v.linza.rt.samples };
    });
    ok(t.pr === 2 && t.buf[0] === 1334 && t.N / t.kerakli >= 1, `D: canvas native (pr ${t.pr}, ${t.buf.join('×')}), RT ${t.N} / kerakli ${t.kerakli} = ${(t.N / t.kerakli).toFixed(2)} ≥ 1.0`);
    ok(t.filtr && t.samples === 4, 'D: buzilish pass\'i — LINEAR, mipmap yo‘q; RT MSAA 4× (WebGL2)');
    ok(t.ulush >= 0.65 && t.ulush <= 0.75, `D: SHIT ishchi hududi doira diametrining ${(t.ulush * 100).toFixed(0)}% i (65–75%)`);
    // standart holat: chiplar va ✕ yashirin, faqat MENYU belgisi; HUD ishchi hudud ramkasi bilan kesishmaydi
    const hud = await pg.evaluate(() => {
      const v = window.__vr, kor = (d) => d.style.display !== 'none' && d.offsetWidth > 0;
      const chip = v.joylar.some((j) => j.dom.some(kor));
      const m = v.marker.dom[0], mr = m.getBoundingClientRect(), kz = v.kozlar[0].getBoundingClientRect();
      const g = v.g, ish = v.ishchiRamka(g, v.buzilishYoqmi())[0];
      const x0 = mr.left - kz.left, x1 = mr.right - kz.left, y0 = mr.top - kz.top, y1 = mr.bottom - kz.top;
      const kes = ish && x1 > ish.x0 && x0 < ish.x1 && y1 > ish.y0 && y0 < ish.y1;
      const pastda = ((y0 + y1) / 2 - g.cy) / (g.R * g.ppm);
      return { chip, marker: kor(m) && m.textContent, kes, pastda };
    });
    ok(!hud.chip && hud.marker === 'MENYU' && !hud.kes && hud.pastda >= 0.75, `D: standart holatda chiplar/✕ yo‘q, faqat «MENYU» (${hud.pastda.toFixed(2)}R pastda), ishchi hudud bilan kesishmaydi`);
    // MENYU belgisiga 0.8 s qarash — chiplar ochiladi (qarash pastidagi yoyda), 0.5 s inert
    await qarat(await pg.evaluate(() => window.__vr.gYaw), await pg.evaluate(() => window.__vr.markerPitch));
    await pg.waitForFunction(() => window.__vr.chipM?.ochiq, null, { timeout: 6000 }).catch(() => {});
    const och1 = await pg.evaluate(() => ({ ochiq: window.__vr.chipM.ochiq, past: (window.__vr.chipM.pitch - window.__vr.stPitch) * 180 / Math.PI }));
    ok(och1.ochiq && och1.past <= -30, `D: MENYU belgisiga qarash — chiplar ochildi, yoy stansiyadan ${och1.past.toFixed(0)}° pastda`);
    // inertlik: ochilgan zahoti nishon ostidagi chip 0.5 s davomida to‘lmaydi
    await pg.evaluate(() => { const v = window.__vr, j = v.joylar.find((x) => x.id === 'X1'); v.chipM.t0 = performance.now(); v.yaw = j.yaw; v.pitch = j.pitch; v.pauza = 0; });
    await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => window.__vr.dwell.t === 0), 'D: yangi ochilgan menyu 0.5 s inert (dwell boshlanmaydi)');
    // nazar bilan teleport — tanlangach menyu darhol yopiladi
    await qarat(...await belgi('SA1'));
    await pg.waitForFunction(() => window.__vr.joriyJoy === 'SA1', null, { timeout: 8000 }).catch(() => {});
    ok(await pg.evaluate(() => window.__vr.joriyJoy === 'SA1' && !window.__vr.chipM.ochiq), 'D: KALIT chipi tanlandi — teleport, menyu yopildi');
    // tegib tanlash (sim ulash boshlanadi) — sim qo‘lda bo‘lsa menyu ochilmaydi, belgi «✕» (bekor qilish)
    await pg.evaluate(() => {
      const v3 = window.__v3d, cam = v3.camera, k = [...v3.kl.entries()].find(([f]) => f.startsWith('SA1.'));
      const p = k[1].hit.getWorldPosition(cam.position.clone()).sub(cam.position);
      window.__vr.yaw = Math.atan2(-p.x, -p.z); window.__vr.pitch = Math.atan2(p.y, Math.hypot(p.x, p.z)); window.__sa1 = k[0];
    });
    await pg.waitForTimeout(700);
    const nish = await pg.evaluate(() => { const r = document.querySelector('.vr-nishon.chap').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await pg.mouse.click(nish[0], nish[1]);
    await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => window.__lab.tanlangan === window.__sa1), `D: tegish — klemma tanlandi (${await pg.evaluate(() => window.__lab.tanlangan)})`);
    await pg.evaluate(() => { window.__vr.menyuQurol = true; });
    await qarat(await pg.evaluate(() => window.__vr.gYaw), -45 * Math.PI / 180);
    await pg.waitForTimeout(1500);
    const simda = await pg.evaluate(() => ({ ochiq: window.__vr.chipM.ochiq, belgi: window.__vr.marker.dom[0].textContent }));
    ok(!simda.ochiq && simda.belgi === '✕', `D: sim ulash paytida menyu ochilmadi, belgi «${simda.belgi}» (bekor qilish)`);
    await qarat(await pg.evaluate(() => window.__vr.gYaw), await pg.evaluate(() => window.__vr.markerPitch));
    await pg.waitForFunction(() => !window.__lab.tanlangan, null, { timeout: 6000 }).catch(() => {});
    ok(await pg.evaluate(() => !window.__lab.tanlangan), 'D: «✕» belgisiga 0.8 s qarash — sim ulash bekor qilindi');
    // pastga qarash (≤ −30°, 0.6 s) — menyu; ☰ — amallar paneli
    await qarat(await pg.evaluate(() => window.__vr.gYaw), 0);
    await pg.waitForTimeout(400);
    await qarat(await pg.evaluate(() => window.__vr.gYaw), -40 * Math.PI / 180);
    await pg.waitForFunction(() => window.__vr.chipM?.ochiq, null, { timeout: 6000 }).catch(() => {});
    ok(await chipOchiq(), 'D: pastga qarash (≤ −30°, 0.6 s) — chiplar menyusi ochildi');
    await pg.waitForTimeout(550);
    await qarat(...await belgi('__amallar'));
    await pg.waitForFunction(() => !!window.__vr.menyu, null, { timeout: 8000 }).catch(() => {});
    ok(await pg.evaluate(() => window.__vr.menyu?.items.map((i) => i.k).join() === 'topshiriq,maslahat,tekshir,markaz,qayta,chiqish' && !window.__vr.chipM.ochiq), 'D: ☰ chipi — amallar menyusi (Topshiriq, Tekshirish…), chiplar yopildi');
    await pg.evaluate(() => window.__vr.menyuYop());
    // ✕ chipi → chiqish tasdig‘i
    await qarat(await pg.evaluate(() => window.__vr.gYaw), 0);
    await pg.waitForTimeout(400);
    await pg.evaluate(() => { window.__vr.menyuQurol = true; });
    await qarat(await pg.evaluate(() => window.__vr.gYaw), -40 * Math.PI / 180);
    await pg.waitForFunction(() => window.__vr.chipM?.ochiq, null, { timeout: 6000 }).catch(() => {});
    await pg.waitForTimeout(550);
    await qarat(...await belgi('__chiqish'));
    await pg.waitForFunction(() => window.__vr.menyu?.items.some((i) => i.k === 'chiqish_ha'), null, { timeout: 8000 }).catch(() => {});
    ok(await pg.evaluate(() => JSON.stringify(window.__vr.menyu?.items.map((i) => i.k)) === '["chiqish_ha","bekor"]'), 'D: ✕ chipi — chiqish tasdig‘i menyusi');
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => !window.__vr.faol && window.__vr.uygoq?.faol === false && window.__v3d.scene.background.getHexString() === 'dfe3e8' && window.__v3d.renderer.getPixelRatio() === 2 && window.__v3d.moslash === null),
      'D: Esc — VR dan chiqdi; uyg‘oq tutish, fon/ekspozitsiya va 3D pixelRatio tiklandi');
    ok(await pg.evaluate(() => document.querySelector('#rejim [data-rejim="3d"]').getAttribute('aria-pressed') === 'true' && !document.getElementById('stage-3d').hidden && window.__vr.kirish.hidden),
      'D: VR dan chiqish — 3D rejimga qaytdi (simlar/holat o‘sha Lab da)');
    ok(xatolar.length === 0, `D funksiyalar: xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  // --- Umumiy runtime: jahon paneli (qadamlar, vaqt, ball, xato), C maslahati 3 pog‘ona, stansiyalar sxemadan
  {
    const { ctx, pg, xatolar } = await och(b, port, REJIM.D);
    await pg.evaluate(() => window.__vr.joygaOt('Q1')); await pg.waitForTimeout(1500);
    ok(await pg.evaluate(() => window.__vr.joylar.map((j) => j.nom).join() === 'Umumiy,Shit,Quti,Kalit,Lampa,☰,✕'), `stansiyalar sxemadan (vr-konfig): ${await pg.evaluate(() => window.__vr.joylar.map((j) => j.nom).join(', '))}`);
    // panel: ishchi hududning chap chetidan tashqarida; unga qaralganda IKKALA ko‘zda ko‘rinadi; stansiyaga qaralganda ishchi
    // hudud bilan kesishmaydi (ko‘rinsa — ikkala ko‘zda, ramkadan tashqarida)
    await pg.waitForTimeout(700);
    const p0 = await pg.evaluate(() => { const v = window.__vr; return { off: (v.panelYaw - v.boshYaw) * 180 / Math.PI, chap: v.ishchiChap * 180 / Math.PI }; });
    await pg.evaluate(() => { const v = window.__vr; v.yaw = v.panelYaw + 8 * Math.PI / 180; v.pitch = v.stPitch; }); // panel o‘rtasiga
    await pg.waitForTimeout(900);
    const pn = await pg.evaluate(() => { const ds = window.__vr.panel.dom; return { kor: ds.map((d) => d.style.display !== 'none' && d.offsetWidth > 0 && d.style.visibility !== 'hidden'), matn: ds[0].textContent }; });
    ok(p0.off >= p0.chap + 2 - 0.01 && pn.kor.every(Boolean) && /0\/\d+/.test(pn.matn) && /Ball 100/.test(pn.matn),
      `jahon paneli ishchi hududdan tashqarida (${p0.off.toFixed(0)}° > ${p0.chap.toFixed(0)}°), ikkala ko‘zda: «${pn.matn.replace(/\s+/g, ' ').slice(0, 80)}»`);
    // C: 1 — yo‘nalish, 2 — klemmalar belgilanadi, 3 — javob tasdig‘i; ball kamayadi
    const c = [];
    for (let i = 0; i < 3; i++) {
      await pg.keyboard.press('KeyT'); await pg.waitForTimeout(150);
      c.push(await pg.evaluate(() => ({ x: document.querySelector('.vr-xabar').textContent, bel: window.__lab.belgilangan.klemmalar.size, ball: window.__lab.ballHisob(), menyu: window.__vr.menyu?.items.map((it) => it.k).join() || '' })));
    }
    ok(/1/.test(c[0].x) && c[0].ball === 90, `C 1-bosish: yo‘nalish, ball 90 («${c[0].x.slice(0, 60)}»)`);
    ok(c[1].bel === 2 && c[1].ball === 80, `C 2-bosish: 2 klemma belgilandi, ball 80 («${c[1].x.slice(0, 60)}»)`);
    ok(c[2].menyu === 'javob_ha,bekor', 'C 3-bosish: to‘g‘ri javob — tasdiq menyusi');
    await pg.evaluate(() => window.__vr.menyuBajar('javob_ha'));
    ok(await pg.evaluate(() => window.__lab.ball.javob === true && window.__lab.simlar.length > 0), 'C 3: javob ko‘rsatildi (−50)');
    await pg.keyboard.press('KeyT'); await pg.waitForTimeout(150);
    ok(/ulangan/.test(await pg.evaluate(() => document.querySelector('.vr-xabar').textContent)), 'C: hammasi ulangan — «quvvat bering va tekshiring»');
    // VR ichida 2D tanlansa — 2D da qoladi (chiqqanda 3D ga qaytarib yubormaydi)
    await pg.evaluate(() => document.querySelector('#rejim [data-rejim="2d"]').click());
    await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => !window.__vr.faol && document.querySelector('#rejim [data-rejim="2d"]').getAttribute('aria-pressed') === 'true' && !document.getElementById('stage-2d').hidden),
      'VR ichida 2D tanlandi — VR yopildi, sahifa 2D da (3D ga qaytib ketmadi)');
    ok(xatolar.length === 0, `runtime: xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  // --- Yostiq (standart) va doira (?vr_shape=circle): piksellar bo‘yicha — yarim ekranni to‘ldirish, burchaklar qora
  for (const shakl of ['pillow', 'circle']) {
    const { ctx, pg, xatolar } = await och(b, port, `${REJIM.D}&vr_stereo=0${shakl === 'circle' ? '&vr_shape=circle' : ''}`);
    await pg.evaluate(() => window.__vr.joygaOt('Q1')); await pg.waitForTimeout(1500);
    const px = await pg.evaluate(() => {
      const v = window.__vr, r = v.v.renderer, gl = r.getContext(), g = v.geom(), pr = r.getPixelRatio();
      v.chiz(); // shu zahoti o‘qiladi (preserveDrawingBuffer siz ham bufer hali tozalanmagan)
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, buf = new Uint8Array(4);
      const qora = (xCss, yCss) => { gl.readPixels(Math.round(xCss * pr), Math.round(H - yCss * pr), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); return buf[0] + buf[1] + buf[2] < 12; };
      const ox = g.vp[0][0] + g.ox[0];
      let rang = 0; const n = 200;
      for (let k = 0; k < n; k++) if (!qora(ox, ((k + 0.5) / n) * g.vh)) rang++;
      const dbg = v.dbgEl?.textContent || '';
      return { vert: rang / n, burchak: [qora(3, 3), qora(g.hw - 3, 3), qora(3, g.vh - 3), qora(g.hw - 3, g.vh - 3)], markaz: !qora(ox, g.cy),
        doiraTashqi: qora(ox, g.cy - g.R * g.ppm * 1.15), shakl: g.shape, rt: [v.yolKadr.RW, v.yolKadr.RH], dbg: /Vv [\d.]+ Vo [\d.]+ Vi [\d.]+\s+Sy [\d.]+ So [\d.]+ Si [\d.]+/.test(dbg) && /FPS/.test(dbg) && /RT \d+×\d+/.test(dbg) };
    });
    if (shakl === 'pillow') {
      ok(px.shakl === 'pillow' && px.vert >= 0.9 && px.burchak.every(Boolean) && px.markaz, `yostiq: vertikal ${(px.vert * 100).toFixed(0)}% to‘ldiradi (≥ 90%), 4 burchak qora, RT ${px.rt.join('×')}`);
      ok(!px.doiraTashqi, 'yostiq: R = 20 mm doiradan tashqari ham ko‘rinadi (doira maskasi yo‘q)');
      ok(px.dbg, '?debug=1: Vv, Vo, Vi, Sy, So, Si, RT o‘lchami va FPS ko‘rinadi');
    } else {
      ok(px.shakl === 'circle' && px.doiraTashqi && px.markaz && px.vert < 0.75 && px.rt[0] === px.rt[1], `?vr_shape=circle: eski doira (R dan tashqari qora, vertikal ${(px.vert * 100).toFixed(0)}%, kvadrat RT ${px.rt.join('×')})`);
    }
    if (RASM) await pg.screenshot({ path: path.join(RASM, `shakl-${shakl}.png`) });
    ok(xatolar.length === 0, `${shakl}: xato yo‘q (${xatolar.slice(0, 1)})`);
    await ctx.close();
  }
  // --- FPS < 30: buzilish avtomatik o‘chadi, markaz siljishi saqlanadi (SwiftShader sekin — tabiiy sinov)
  {
    const { ctx, pg } = await och(b, port, 'vr_center=lens&vr_stereo=auto&vr_k1=0.34&vr_mask=1&vr_dark=1');
    const oldin = await holat(pg);
    await pg.waitForFunction(() => window.__vr.buzilishAvtoOchiq, null, { timeout: 20000 }).catch(() => {});
    await pg.waitForTimeout(600);
    const h = await holat(pg);
    const jurnal = await pg.evaluate(() => ({ res: window.__vr.vrRes, j: window.__vr.resJurnal }));
    ok(jurnal.res === 0.75 && jurnal.j.length >= 2, `FPS < 30: avval vr_res pasaydi (0.85 qadam, eng kami 0.75): ${jurnal.j.join('; ')}`);
    ok(oldin.yol === 'rt' && h.avtoOchiq && h.yol === 'togri', `FPS < 30 (vr_res 0.75 da ham): buzilish o‘chdi (${oldin.yol} → ${h.yol})`);
    ok(h.pp && Math.abs(h.pp[0].x - h.nishon[0].x) < 1 && Math.abs(h.ndcShift + 0.240) < 0.001, 'FPS < 30 dan keyin ham principal point linza o‘qida');
    // yostiq (standart): doira maskasi yo‘q; FPS bosqichlari — vr_res → fill 0.9 → buzilish o‘chadi
    const maska = await pg.evaluate(() => [...document.querySelectorAll('.vr-maska')].every((m) => m.hidden));
    ok(maska && jurnal.j.some((x) => /fill 0\.95→0\.90/.test(x)) || (await pg.evaluate(() => window.__vr.fill)) === 0.9,
      `FPS < 30: yostiqda doira maskasi yo‘q, bosqichlar vr_res → fill 0.9 → buzilish (fill ${await pg.evaluate(() => window.__vr.fill)})`);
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
