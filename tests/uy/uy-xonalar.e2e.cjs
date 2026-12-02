// Barcha sxema xonalari VR da (iPhone 7 landshaft emulyatsiyasi, «past»): xona ochiladi → VR → barcha stansiyalar (draw call,
// tasodifiy tanlov yo‘q) → nazar bilan bitta sim → to‘g‘ri javob + Tekshirish → «Xona tugadi» menyusi → konsolda xato yo‘q.
//   NODE_PATH=$(npm root -g) node tests/uy/uy-xonalar.e2e.cjs [--json=fayl] [xona-id ...]
const fs = require('fs');
const path = require('path');
const pw = require('playwright');
const { server, TELEFON, GL, ILDIZ } = require('./_server.cjs');

const arg = process.argv.slice(2);
const JSONF = (arg.find((a) => a.startsWith('--json=')) || '').split('=')[1] || '';
const UY = JSON.parse(fs.readFileSync(path.join(ILDIZ, 'uy/house.json'), 'utf8'));
const XONALAR = arg.filter((a) => !a.startsWith('--')).length ? arg.filter((a) => !a.startsWith('--')) : UY.rooms.filter((r) => r.type === 'scheme').map((r) => r.id);
const CHEGARA_KOZ = 300;
// Barcha xonalar ochiq bo‘lsin: progress — oldingi xonalar tugatilgan (har xona o‘z ochilish sharti bilan)
const PROGRESS = JSON.stringify({ v: 1, oxirgi: null, xonalar: Object.fromEntries(UY.rooms.filter((r) => r.type === 'scheme').map((r) => [r.id, { tugadi: true, ball: 100, engYaxshiBall: 100, engYaxshiVaqt: 60, xato: 0, urinish: 1 }])) });

async function xonaSina(b, port, id) {
  const ctx = await b.newContext(TELEFON);
  await ctx.addInitScript((p) => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); localStorage.setItem('uy:progress:v1', p); } catch (e) { /* e’tiborsiz */ } }, PROGRESS);
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  const n = { id, xatolar };
  try {
    await pg.goto(`http://localhost:${port}/uy/?xona=${id}&quality=past&debug=1&yoriqsiz=1&vr_fps=0`);
    await pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 });
    await pg.click('#b-vr'); await pg.click('.vr-kir');
    await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 8000 });
    await pg.waitForTimeout(1300);
    await pg.evaluate(() => {
      const lab = window.__lab, asl = lab.klemmaBosish.bind(lab);
      window.__bosishlar = [];
      lab.klemmaBosish = (f) => { window.__bosishlar.push(f); return asl(f); };
    });
    n.stansiyalar = [];
    const joylar = await pg.evaluate(() => window.__vr.joylar.filter((j) => j.id !== '__amallar' && j.id !== '__chiqish').map((j) => j.id));
    for (const j of joylar) {
      await pg.evaluate((i) => window.__vr.joygaOt(i), j);
      await pg.waitForTimeout(1500);
      n.stansiyalar.push(await pg.evaluate(async (i) => {
        const r = window.__v3d.renderer, k = () => new Promise((o) => requestAnimationFrame(() => o()));
        r.info.autoReset = false; await k(); r.info.reset(); await k();
        const o = { id: i || 'UMUMIY', calls: r.info.render.calls }; r.info.autoReset = true; return o;
      }, j));
    }
    n.tasodif = await pg.evaluate(() => ({ tanlangan: window.__lab.tanlangan, bosishlar: window.__bosishlar.slice() }));
    // Bitta to‘g‘ri sim — nazar bilan
    n.sim = await pg.evaluate(() => { const s = window.__lab.sxema.togri_ulanishlar[0].nuqtalar; return { a: s[0], b: s[1] }; });
    for (const k of ['a', 'b']) {
      const full = n.sim[k];
      const st = await pg.evaluate((f) => {
        const v = window.__vr, el = f.split('.')[0], ids = v.joylar.map((j) => j.id);
        const z = (window.__v3d.shitZonalar || []).find((x) => x.elementlar.includes(el));
        return ids.includes(el) ? el : z && ids.includes(z.id) ? z.id : ids.includes('__shit') ? '__shit' : '';
      }, full);
      await pg.evaluate((i) => window.__vr.joygaOt(i), st);
      await pg.waitForTimeout(1600);
      await pg.evaluate(() => { const v = window.__vr; v.pitch = v.stPitch + 0.6; v.pauza = 0; });
      await pg.waitForTimeout(400);
      await pg.evaluate((f) => { const v3 = window.__v3d, cam = v3.camera, kk = v3.kl.get(f); const p = kk.hit.getWorldPosition(cam.position.clone()).sub(cam.position); window.__vr.yaw = Math.atan2(-p.x, -p.z); window.__vr.pitch = Math.atan2(p.y, Math.hypot(p.x, p.z)); window.__vr.pauza = 0; }, full);
      if (k === 'a') await pg.waitForFunction((f) => window.__lab.tanlangan === f, full, { timeout: 12000 }).catch(() => {});
      else await pg.waitForFunction(() => window.__lab.simlar.length > 0, null, { timeout: 12000 }).catch(() => {});
    }
    n.sim.ok = await pg.evaluate(([a, c]) => window.__lab.simlar.some((s) => (s.a === a && s.b === c) || (s.a === c && s.b === a)), [n.sim.a, n.sim.b]);
    // Xona tugadi
    await pg.evaluate(() => { window.__lab.javobniKorsat(); window.__vr.menyuBajar('tekshir'); });
    await pg.waitForFunction(() => /zalga/.test(window.__vr.menyu?.items.map((i) => i.k).join() || ''), null, { timeout: 5000 }).catch(() => {});
    n.tugadi = await pg.evaluate(() => window.__vr.menyu?.items.map((i) => i.k).join() || '');
  } catch (e) {
    n.istisno = String(e).split('\n')[0];
  } finally { await ctx.close(); }
  return n;
}

(async () => {
  const s = await server();
  const b = await pw.chromium.launch({ args: GL });
  const natijalar = [];
  let hammasi = true;
  for (const id of XONALAR) {
    const n = await xonaSina(b, s.address().port, id);
    natijalar.push(n);
    const max = Math.max(0, ...(n.stansiyalar || []).map((x) => x.calls));
    n.maxCalls = max;
    const tasodif = n.tasodif && (n.tasodif.tanlangan || n.tasodif.bosishlar.length);
    const ok = !n.istisno && !tasodif && n.sim?.ok && /zalga/.test(n.tugadi || '') && max <= 2 * CHEGARA_KOZ && n.xatolar.length === 0;
    if (!ok) hammasi = false;
    console.log(`${ok ? 'OK  ' : 'XATO'} ${id.padEnd(14)} stansiya ${(n.stansiyalar || []).length} | calls max ${max} (2 ko‘z, ${max / 2}/ko‘z) | sim ${n.sim ? `${n.sim.a}→${n.sim.b} ${n.sim.ok ? 'ulandi' : 'ULANMADI'}` : '-'} | tugadi [${n.tugadi || '-'}]${tasodif ? ` | TASODIFIY ${JSON.stringify(n.tasodif)}` : ''}${n.istisno ? ` | ${n.istisno}` : ''}${n.xatolar.length ? ` | xato: ${n.xatolar.slice(0, 2).join(' | ')}` : ''}`);
  }
  await b.close(); s.close();
  if (JSONF) fs.writeFileSync(JSONF, JSON.stringify(natijalar, null, 2));
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
