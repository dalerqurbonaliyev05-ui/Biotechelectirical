// Asosiy oqim (iPhone 7 landshaft emulyatsiyasi, deviceorientation skript bilan):
// /uy/ ochiladi → markaz → VR → old ekrandagi 1-xona kartasiga nazar (dwell) → 1-xona (VR saqlanadi) → nazar bilan bitta sim →
// to‘g‘ri javob + «Tekshirish» → «Xona tugadi» (VR menyusi) → «Keyingi xona» → 2-xona ochildi; progress sahifa yangilanganda
// saqlanadi; konsolda xato yo‘q; ?debug=1 ko‘rsatkichlari.
// Ketma-ket ochilish tekshiriladi — test rejimi (house.json unlockAll) vaqtincha o‘chiriladi: ?ochiq=0 (unlockAll: tests/uy/unlockall.e2e.cjs)
//   NODE_PATH=$(npm root -g) node tests/uy/uy-oqim.e2e.cjs
const pw = require('playwright');
const { server, TELEFON, GL, sensor } = require('./_server.cjs');

(async () => {
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const ctx = await b.newContext(TELEFON);
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const tayyor = (id) => pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 }).then(() => true).catch(() => false);
  const calls = () => pg.evaluate(async () => {
    const r = window.__v3d.renderer, k = () => new Promise((o) => requestAnimationFrame(() => o()));
    r.info.autoReset = false; await k(); r.info.reset(); await k();
    const c = { calls: r.info.render.calls, tri: r.info.render.triangles }; r.info.autoReset = true; return c;
  });
  // sensor: giroskop ma’lumoti keladi (VR «sensor bor» holatida), keyin qarash yaw/pitch bilan boshqariladi
  const sensorlar = () => pg.evaluate(() => { window.__sensorT = setInterval(() => { const e = new Event('deviceorientation'); Object.assign(e, { alpha: 0, beta: 0, gamma: -90 }); window.dispatchEvent(e); }, 100); });
  const qaraBurchak = (fn) => pg.evaluate(fn);

  await pg.goto(`http://localhost:${port}/uy/?quality=past&debug=1&yoriqsiz=1&vr_fps=0&ochiq=0`);
  ok(await tayyor('hall'), '/uy/ ochildi — zal');
  const dbg = await pg.evaluate(() => document.querySelector('.v3d-dbg')?.innerText || '');
  ok(/FPS/.test(dbg) && /calls \d+/.test(dbg) && /tri /.test(dbg), `?debug=1: FPS, draw call, uchburchak ko‘rinadi («${dbg.split('\n')[1]}»)`);
  // VR ga kirish (tugmada — iPhone'da sensor ruxsati shu yerda so‘raladi)
  await pg.click('#b-vr');
  await pg.click('.vr-kir');
  await pg.waitForFunction(() => window.__vr?.faol, null, { timeout: 8000 });
  await sensor(pg, 0); await sensorlar();
  await pg.waitForTimeout(1500);
  const zal = await calls();
  ok(zal.calls / 2 <= 150, `markaz VR (past): ${zal.calls} draw call jami = ${zal.calls / 2}/ko‘z ≤ 150`);
  ok(await pg.evaluate(() => window.__vr.sensor === 'bor'), 'deviceorientation: sensor bor');
  // v3: markazda eshik yo‘q — old ekrandagi 1-xona kartasiga nazar (mock: yaw/pitch karta markaziga)
  await pg.evaluate(() => { clearInterval(window.__sensorT); window.__vr.sensor = 'yoq'; });
  await qaraBurchak(() => {
    const u = window.__uy.loader.joriy, v = window.__vr, cam = window.__v3d.camera, p = u.panellar.ol('old'), sp = p.spec, w = sp.vidjetlar.find((x) => x.id === 'karta:lab-1');
    const lx = w.x + w.w / 2 - sp.w / 2, pt = new cam.position.constructor(sp.R * Math.sin(lx / sp.R), sp.h / 2 - w.y - w.h / 2, sp.R - sp.R * Math.cos(lx / sp.R));
    p.mesh.localToWorld(pt); const d = pt.sub(cam.position); v.yaw = Math.atan2(-d.x, -d.z); v.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); v.pauza = 0;
  });
  ok(await tayyor('lab-1'), 'kartaga nazar (1.2 s) — 1-xonaga o‘tildi');
  await pg.waitForTimeout(1500);
  ok(await pg.evaluate(() => window.__vr.faol && document.body.classList.contains('vr-faol')), 'xonada VR davom etmoqda (qayta kirish so‘ralmadi)');
  const x1 = await calls();
  ok(x1.calls / 2 <= 300, `1-xona VR (past): ${x1.calls} jami = ${x1.calls / 2}/ko‘z ≤ 300`);
  ok(await pg.evaluate(() => { const v = window.__vr; return !!v.linza && v.g?.shape === 'pillow' && v.joylar.some((j) => j.id === 'eshik:hall') && !!v.panel; }), 'VR sifati: linza/yostiq, eshik chiplari, topshiriq paneli');
  // Bitta sim — nazar bilan (A, keyin B)
  const sim = await pg.evaluate(() => window.__lab.sxema.togri_ulanishlar[0].nuqtalar.slice(0, 2));
  for (const [i, full] of sim.entries()) {
    const st = await pg.evaluate((f) => { const el = f.split('.')[0]; return window.__vr.joylar.some((j) => j.id === el) ? el : ''; }, full);
    await pg.evaluate((x) => window.__vr.joygaOt(x), st);
    await pg.waitForTimeout(1500);
    await qaraBurchak(() => { const v = window.__vr; v.pitch = v.stPitch + 0.6; v.pauza = 0; });
    await pg.waitForTimeout(400);
    await pg.evaluate((f) => { const v3 = window.__v3d, cam = v3.camera, k = v3.kl.get(f); const p = k.hit.getWorldPosition(cam.position.clone()).sub(cam.position); window.__vr.yaw = Math.atan2(-p.x, -p.z); window.__vr.pitch = Math.atan2(p.y, Math.hypot(p.x, p.z)); window.__vr.pauza = 0; }, full);
    if (i === 0) await pg.waitForFunction((f) => window.__lab.tanlangan === f, full, { timeout: 12000 }).catch(() => {});
    else await pg.waitForFunction(() => window.__lab.simlar.length > 0, null, { timeout: 12000 }).catch(() => {});
  }
  ok(await pg.evaluate(([a, c]) => window.__lab.simlar.some((s) => (s.a === a && s.b === c) || (s.a === c && s.b === a)), sim), `nazar bilan sim ulandi: ${sim.join(' → ')}`);
  // Qolgan to‘g‘ri javob (sinov tezligi uchun) va VR menyusidagi «Tekshirish»
  await pg.evaluate(() => { window.__lab.javobniKorsat(); window.__vr.menyuBajar('tekshir'); });
  await pg.waitForFunction(() => window.__vr.menyu?.items.map((i) => i.k).join() === 'keyingi,zalga,qol', null, { timeout: 5000 }).catch(() => {});
  ok(await pg.evaluate(() => window.__vr.menyu?.items.map((i) => i.k).join() === 'keyingi,zalga,qol'), '«Xona tugadi» — VR menyusi: Keyingi xona / Zalga / Qolish');
  const p1 = await pg.evaluate(() => window.__uy.progress.get());
  ok(p1.xonalar['lab-1']?.tugadi && p1.xonalar['lab-1'].ball > 0, `progress: 1-xona tugadi (ball ${p1.xonalar['lab-1']?.ball}, vaqt ${p1.xonalar['lab-1']?.engYaxshiVaqt} s)`);
  ok(await pg.evaluate(() => window.__v3d.eshiklar.find((e) => e.to === 'lab-2')?.d.holat === 'ochiq'), '1-xonadagi 2-xona eshigi ochildi');
  await pg.evaluate(() => window.__vr.menyuBajar('keyingi'));
  ok(await tayyor('lab-2'), '«Keyingi xona» — 2-xona ochildi va yuklandi (VR da)');
  ok(await pg.evaluate(() => window.__vr.faol), '2-xonada VR davom etmoqda');
  // Sahifa yangilanadi — progress saqlangan, zalda 1-xona ✓, 2-xona ochiq, 3-xona yopiq
  await pg.reload();
  ok(await tayyor('lab-2'), 'sahifa yangilandi — oxirgi xonadan (2-xona) davom etadi');
  await pg.evaluate(() => window.__uy.progress.oxirgiXona('hall'));
  await pg.goto(`http://localhost:${port}/uy/?quality=past&yoriqsiz=1&ochiq=0`);
  await tayyor('hall');
  const holat = await pg.evaluate(() => Object.fromEntries(window.__uy.loader.joriy.markaz.malumot().kartalar.slice(0, 3).map((k) => [k.id, k.holat])));
  ok(holat['lab-1'] === 'tugadi' && holat['lab-2'] === 'open' && holat['lab-3'] === 'yopiq', `yangilangandan keyin markaz kartalari: ${JSON.stringify(holat)}`);
  ok(/1\/21/.test(await pg.evaluate(() => document.getElementById('uy-progress').textContent)), 'umumiy progress 1/21');
  // «Qaytadan boshlash» — tasdiq bilan: «Yo‘q» — o‘zgarmaydi, «Ha» — progress tozalanadi, zal
  await pg.click('#b-qayta-bosh');
  await pg.click('#dlg-qayta button[value="yoq"]');
  await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => window.__uy.progress.get().xonalar['lab-1']?.tugadi === true), '«Qaytadan boshlash» → «Yo‘q»: progress saqlanib qoldi');
  await pg.click('#b-qayta-bosh');
  await pg.click('#dlg-qayta button[value="ha"]');
  await tayyor('hall');
  await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => Object.keys(window.__uy.progress.get().xonalar).length === 0 && Object.keys(JSON.parse(localStorage.getItem('uy:progress:v1') || '{"xonalar":{}}').xonalar).length === 0 && window.__uy.loader.joriy.markaz.malumot().kartalar[1].holat === 'yopiq'),
    '«Qaytadan boshlash» → «Ha»: progress tozalandi, 2-xona yana yopiq');
  // Buzuq progress — sahifa yiqilmaydi, tiklanadi
  await pg.evaluate(() => localStorage.setItem('uy:progress:v1', '{buzuq'));
  await pg.reload();
  ok(await tayyor('hall') && await pg.evaluate(() => window.__uy.progress.tiklandi === true), 'buzuq progress qiymati — sahifa ochildi, progress xavfsiz tiklandi');
  ok(xatolar.length === 0, `konsolda xato yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
  await b.close(); s.close();
  let hammasi = true;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) hammasi = false; }
  console.log(`\nmarkaz ${zal.calls} / 1-xona ${x1.calls} draw call (VR, past, jami)`);
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
