// Barcha katalog sxemalari VR da: smoke sinov va o‘lchov (audit / qabul).
//   NODE_PATH=$(npm root -g) node tests/laboratoriya/vr-sxemalar.e2e.cjs [--soxta] [--quality=past] [--json=fayl] [id ...]
// Har sxema uchun (iPhone 7 landshaft 667×375 @2, iOS 15 UA, deviceorientation yo‘q — surish bilan qarash):
//   sahifa VR rejimida ochiladi → VR ga kiriladi → barcha teleport stansiyalari aylanib chiqiladi (draw call, uchburchak,
//   ishchi hudud ulushi, disparitet) → nazar (dwell) bilan BITTA to‘g‘ri sim ulanadi → to‘liq to‘g‘ri javob tekshiruvdan
//   o‘tadi (2D/3D bilan bir xil Lab) → manba fazasi–nol simi qisqa tutashuv va uchqun beradi → konsolda xato yo‘q.
// --soxta: sxema JSON'iga "vr" rejimini sinov ichida qo‘shadi (audit — VR hali yoqilmagan sxemalar uchun).
// (Playwright kerak; `node --test` to‘plamiga kirmaydi.) SwiftShader — dasturiy GPU: FPS ma’nosiz, haqiqiy FPS faqat telefonda.
const http = require('http');
const fs = require('fs');
const path = require('path');
const pw = require('playwright');

const ILDIZ = path.resolve(__dirname, '../..');
const arg = process.argv.slice(2);
const SOXTA = arg.includes('--soxta');
const SIFAT = (arg.find((a) => a.startsWith('--quality=')) || '').split('=')[1] || '';
const JSONF = (arg.find((a) => a.startsWith('--json=')) || '').split('=')[1] || '';
const ROYXAT = JSON.parse(fs.readFileSync(path.join(ILDIZ, 'laboratoriya/schemes/royxat.json'))).sxemalar;
const IDLAR = arg.filter((a) => !a.startsWith('--'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.6 Mobile/15E148 Safari/604.1';
const CHEGARA_KOZ = 300; // draw call / ko‘z ("past" daraja)

function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (/^\/laboratoriya\/[a-z0-9-]+\/?$/.test(p) && !/^\/laboratoriya\/(simulyator|vendor|schemes|docs|engine|tools|ikonka)\/?$/.test(p)) p = '/laboratoriya/mashq.html';
      if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(ILDIZ, p), (e, d) => {
        if (e) { res.writeHead(404); res.end(); return; }
        if (SOXTA && /\/schemes\/[a-z0-9-]+\.json$/.test(p) && !p.endsWith('royxat.json')) {
          const s = JSON.parse(d);
          if (Array.isArray(s.rejimlar) && s.rejimlar.includes('3d') && !s.rejimlar.includes('vr')) s.rejimlar.push('vr');
          d = Buffer.from(JSON.stringify(s));
        }
        res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(d);
      });
    }).listen(0, () => ok(s));
  });
}

async function sxemaSina(b, port, id) {
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
  await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); localStorage.clear(); localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  await pg.route('**/fonts.g*', (r) => r.abort());
  const n = { id, xatolar };
  try {
    await pg.goto(`http://localhost:${port}/laboratoriya/${id}?rejim=vr&debug=1&pr=2&vr_fps=0${SIFAT ? `&quality=${SIFAT}` : ''}`);
    await pg.waitForFunction(() => window.__lab && ((window.__vr && !window.__vr.kirish.hidden) || (window.__lab.sxema.rejimlar || []).indexOf('vr') < 0 || document.querySelector('.stage-xabar:not([data-i18n="3d.yuklanmoqda"])')), null, { timeout: 30000 });
    n.vrBor = await pg.evaluate(() => !!window.__vr && !window.__vr.kirish.hidden);
    if (!n.vrBor) return n;
    await pg.click('.vr-kir');
    await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 8000 });
    await pg.waitForTimeout(1300);
    n.tier = await pg.evaluate(() => window.__v3d.sifat.nom);
    n.info = await pg.evaluate(() => {
      const lab = window.__lab, v = window.__vr;
      const kl = lab.els.reduce((a, e) => a + e.klemmalar.length, 0);
      const turlar = [...new Set(lab.els.map((e) => e.tur))];
      const bosiladi = lab.els.filter((e) => e.def.bosiladi || e.def.tugmalar || e.def.amal || e.def.bosish).map((e) => `${e.id}:${e.tur}`);
      return { el: lab.els.length, kl, turlar, bosiladi, joylar: v.joylar.map((j) => `${j.id || 'UMUMIY'}=${j.nom}`) };
    });
    // Diagnostika: klemma bosilishi qayerdan (qaysi stansiyada, qaysi yo‘l bilan) — tasodifiy tanlovni aniqlash uchun
    await pg.evaluate(() => {
      const lab = window.__lab, asl = lab.klemmaBosish.bind(lab);
      window.__bosishlar = [];
      lab.klemmaBosish = (f) => { const v = window.__vr; window.__bosishlar.push({ f, joy: v.joriyJoy, otish: v.otish, pauza: Math.round((v.pauza || 0) - performance.now()), iz: new Error().stack.split('\n').slice(2, 6).map((x) => x.trim().split(' ')[1]).join('<') }); return asl(f); };
    });
    // Stansiyalar
    n.stansiyalar = [];
    const joylar = await pg.evaluate(() => window.__vr.joylar.filter((j) => j.id !== '__amallar' && j.id !== '__chiqish').map((j) => j.id));
    for (const j of joylar) {
      await pg.evaluate((i) => window.__vr.joygaOt(i), j);
      await pg.waitForTimeout(1600);
      n.stansiyalar.push(await pg.evaluate(async (i) => {
        const v = window.__vr, r = v.v.renderer;
        const kadr = () => new Promise((ok) => requestAnimationFrame(() => ok()));
        r.info.autoReset = false; await kadr(); r.info.reset(); await kadr();
        const o = { id: i || 'UMUMIY', calls: r.info.render.calls, tri: r.info.render.triangles };
        r.info.autoReset = true;
        o.ulush = v.ishchiUlush; o.disp = v.disparitetFoizi(v.g || v.geom()); o.zMin = v.zMin;
        o.kam = window.__v3d.camera.position.toArray().map((x) => +x.toFixed(2));
        return o;
      }, j));
    }
    // Stansiyalarni aylanish davomida (nazar har birining markazida 1.6 s) hech narsa tasodifan tanlanmagan/ulanmagan bo‘lishi kerak
    n.tasodif = await pg.evaluate(() => ({ tanlangan: window.__lab.tanlangan, simlar: window.__lab.simlar.map((s) => `${s.a}-${s.b}`), bosishlar: window.__bosishlar.slice() }));
    // Bitta to‘g‘ri sim — nazar (dwell) bilan: A klemmasi stansiyasidan A ga, B stansiyasidan B ga
    n.sim = await pg.evaluate(() => {
      const lab = window.__lab, s = lab.sxema.togri_ulanishlar[0].nuqtalar;
      return { a: s[0], b: s[1] };
    });
    const stansiyaTop = (full) => pg.evaluate((f) => {
      const v = window.__vr, el = f.split('.')[0];
      const ids = v.joylar.map((j) => j.id);
      const z = (window.__v3d.shitZonalar || []).find((x) => x.elementlar.includes(el)); // katta shit — o‘sha zona
      return ids.includes(el) ? el : z && ids.includes(z.id) ? z.id : ids.includes('__shit') ? '__shit' : '';
    }, full);
    const qarat = (full) => pg.evaluate((f) => {
      const v3 = window.__v3d, cam = v3.camera, k = v3.kl.get(f);
      const p = k.hit.getWorldPosition(cam.position.clone()).sub(cam.position);
      window.__vr.yaw = Math.atan2(-p.x, -p.z); window.__vr.pitch = Math.atan2(p.y, Math.hypot(p.x, p.z)); window.__vr.pauza = 0;
      const L = p.length(), r = k.hit.getWorldScale(cam.position.clone()).x;
      return { L: +L.toFixed(2), burchak: +(Math.atan2(r, L) * 180 / Math.PI).toFixed(2) };
    }, full);
    for (const [k, kut] of [['a', (f) => window.__lab.tanlangan === f], ['b', null]]) {
      const full = n.sim[k];
      const st = await stansiyaTop(full);
      await pg.evaluate((i) => window.__vr.joygaOt(i), st);
      await pg.waitForTimeout(1600);
      n.sim[`${k}St`] = st || 'UMUMIY';
      // Teleportdan keyin nazar ostidagi birinchi maqsad ataylab qulflanadi (tasodifiy bosilmasin) — foydalanuvchi kabi
      // nazarni bir lahza chetga (tepaga) olib, keyin klemmaga qaratamiz
      await pg.evaluate(() => { const v = window.__vr; v.pitch = v.stPitch + 0.6; v.pauza = 0; });
      await pg.waitForTimeout(400);
      n.sim[`${k}Oldin`] = await pg.evaluate(() => window.__lab.tanlangan);
      n.sim[`${k}Q`] = await qarat(full);
      if (k === 'a') {
        await pg.waitForFunction((f) => window.__lab.tanlangan === f, full, { timeout: 12000 }).catch(() => {});
        n.sim.aOk = await pg.evaluate((f) => window.__lab.tanlangan === f, full);
        if (!n.sim.aOk) n.sim.aDiag = await pg.evaluate(() => { const v = window.__vr; return { maqsad: v.maqsad?.kalit || null, dwell: [v.dwell.kalit, v.dwell.qulf, +v.dwell.t.toFixed(2)], tanlangan: window.__lab.tanlangan, chip: !!v.chipM?.ochiq, menyu: !!v.menyu, pitch: +(v.gPitch * 57.3).toFixed(1), marker: +(v.markerPitch * 57.3).toFixed(1), xabar: document.querySelector('.vr-xabar').textContent }; });
      } else {
        await pg.waitForFunction(() => window.__lab.simlar.length > 0, null, { timeout: 12000 }).catch(() => {});
        n.sim.ok = await pg.evaluate(([a, b]) => window.__lab.simlar.some((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a)), [n.sim.a, n.sim.b]);
        if (!n.sim.ok) n.sim.bDiag = await pg.evaluate(() => { const v = window.__vr; return { maqsad: v.maqsad?.kalit || null, dwell: [v.dwell.kalit, v.dwell.qulf, +v.dwell.t.toFixed(2)], tanlangan: window.__lab.tanlangan, simlar: window.__lab.simlar.length, chip: !!v.chipM?.ochiq, pitch: +(v.gPitch * 57.3).toFixed(1), marker: +(v.markerPitch * 57.3).toFixed(1), xabar: document.querySelector('.vr-xabar').textContent }; });
      }
    }
    if (!n.sim.aOk) n.sim.ok = false;
    // To‘g‘ri ulash → natija 2D/3D bilan bir xil (o‘sha Lab/checker; VR menyusidagi «Tekshirish» matni bilan)
    n.togri = await pg.evaluate(() => {
      const lab = window.__lab;
      lab.qayta(); lab.javobniKorsat();
      if (!lab.quvvatBormi()) lab.quvvatAlmashtir();
      const r = lab.tekshir();
      return { togri: r.togri, vr: window.__vr.amallar.tekshir?.() || '', qisqa: !!lab.sim.qisqa };
    });
    // Noto‘g‘ri ulash → xato oqibati ko‘rinadi: manba fazasi va nol to‘g‘ridan-to‘g‘ri — qisqa tutashuv, uchqun, VR xabari
    n.qisqa = await pg.evaluate(() => {
      const lab = window.__lab, v3 = window.__v3d;
      lab.qayta();
      const e = lab.els.find((x) => x.def.manba);
      const m = typeof e.def.manba === 'function' ? e.def.manba(e.param) : e.def.manba;
      const f = Object.keys(m).find((k) => m[k] === 'L' || m[k] === 'A'), nol = Object.keys(m).find((k) => m[k] === 'N');
      const u0 = v3.uchqunlar.length;
      lab.simQosh(`${e.id}.${f}`, `${e.id}.${nol}`, 'qizil');
      return { qisqa: !!lab.sim.qisqa, uchqun: v3.uchqunlar.length > u0, xabar: document.querySelector('.vr-xabar').textContent };
    });
  } catch (e) {
    n.istisno = String(e).split('\n')[0];
  } finally {
    await ctx.close();
  }
  return n;
}

(async () => {
  const s = await server();
  const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const natijalar = [];
  let hammasi = true;
  for (const id of IDLAR.length ? IDLAR : ROYXAT) {
    const n = await sxemaSina(b, s.address().port, id);
    natijalar.push(n);
    const maxCalls = Math.max(0, ...(n.stansiyalar || []).map((x) => x.calls));
    const tasodif = n.tasodif && (n.tasodif.tanlangan || n.tasodif.bosishlar.length);
    const ok = n.vrBor && !n.istisno && !tasodif && n.sim?.ok && n.togri?.togri && !n.togri.qisqa && n.qisqa?.qisqa && n.qisqa.uchqun && n.xatolar.length === 0 && maxCalls <= 2 * CHEGARA_KOZ;
    if (!ok) hammasi = false;
    console.log(`${ok ? 'OK  ' : 'XATO'} ${id.padEnd(14)} vr ${n.vrBor ? 'bor' : 'YO‘Q'} | ${n.tier || '-'} | el ${n.info?.el ?? '-'} kl ${n.info?.kl ?? '-'} | stansiya ${(n.stansiyalar || []).length} | calls max ${maxCalls} (2 ko‘z) | sim ${n.sim ? `${n.sim.a}→${n.sim.b} ${n.sim.ok ? 'ulandi' : 'ULANMADI'} [${n.sim.aSt}/${n.sim.bSt}, ${n.sim.aQ?.burchak}°/${n.sim.bQ?.burchak}°]` : '-'} | to‘g‘ri ${n.togri?.togri ? 'ha' : 'YO‘Q'} | qisqa ${n.qisqa?.qisqa && n.qisqa.uchqun ? 'uchqun' : 'YO‘Q'}${tasodif ? ` | TASODIFIY TANLOV ${JSON.stringify(n.tasodif.bosishlar)}` : ''}${n.istisno ? ` | ${n.istisno}` : ''}${n.xatolar.length ? ` | xato: ${n.xatolar.slice(0, 2).join(' | ')}` : ''}`);
  }
  await b.close();
  s.close();
  if (JSONF) fs.writeFileSync(JSONF, JSON.stringify(natijalar, null, 2));
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
