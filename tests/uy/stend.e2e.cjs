// Stend (egasi talabi: «hamma qurilmalar bitta doskada»): har avto sxema xonasida shitdan tashqaridagi qurilmalar (lampa, kalit,
// rozetka, motor…) shit yonidagi stendda — jahon qutilari stend ichida, bir-biri bilan kesishmaydi, shimol devorida (z < 0.35);
// VR da menyudan qurilma tanlansa kamera unga yaqinlashadi (≤ 0.9 m) va u ko‘rish markazida bo‘ladi. Konsolda xato yo‘q.
//   NODE_PATH=$(npm root -g) node tests/uy/stend.e2e.cjs [xona-id ...]
const fs = require('fs');
const path = require('path');
const pw = require('playwright');
const { server, TELEFON, GL, ILDIZ } = require('./_server.cjs');

const arg = process.argv.slice(2);
const UY = JSON.parse(fs.readFileSync(path.join(ILDIZ, 'uy/house.json'), 'utf8'));
const XONALAR = arg.length ? arg : UY.rooms.filter((r) => r.type === 'scheme').map((r) => r.id);

(async () => {
  const s = await server(); const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  let xatoSoni = 0;
  for (const id of XONALAR) {
    const ctx = await b.newContext({ ...TELEFON, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ } });
    const pg = await ctx.newPage();
    const xatolar = [];
    pg.on('pageerror', (e) => xatolar.push(String(e)));
    pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
    const muammo = [];
    let qator = '';
    try {
      await pg.goto(`http://localhost:${port}/uy/?xona=${id}&quality=past&yoriqsiz=1&vr_fps=0&unlockall=1`);
      await pg.waitForFunction((x) => window.__uy?.loader.joriy?.id === x && !window.__uy.loader.band, id, { timeout: 30000 });
      const g = await pg.evaluate(() => {
        const v = window.__v3d;
        if (!v.avto) return null;
        const st = v.avto.uyStend, els = [];
        for (const [eid, m] of v.modellar) {
          const j = v.avto.joy.get(eid);
          if (j.tur === 'shit') continue;
          m.obj.updateMatrixWorld(true);
          const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], p = m.obj.position.clone();
          m.obj.traverse((o) => {
            if (!o.isMesh || !o.geometry || o.layers.mask === 2) return;
            o.geometry.computeBoundingBox();
            const bb = o.geometry.boundingBox;
            for (const cx of [bb.min.x, bb.max.x]) for (const cy of [bb.min.y, bb.max.y]) for (const cz of [bb.min.z, bb.max.z]) {
              p.set(cx, cy, cz); o.localToWorld(p);
              for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p.getComponent(i)); mx[i] = Math.max(mx[i], p.getComponent(i)); }
            }
          });
          els.push({ id: eid, tur: j.tur, model: j.model, mn, mx });
        }
        return { st, els };
      });
      if (!g) { qator = 'avto emas (qo‘lda sozlangan sahna3d) — o‘tkazildi'; continue; }
      const { st, els } = g;
      if (els.length && !st) muammo.push('stend yo‘q');
      for (const e of els) {
        if (e.tur !== 'devor' || !e.model) muammo.push(`${e.id}: tur ${e.tur}, model ${e.model}`);
        if (st && (e.mn[0] < st.x0 - 0.005 || e.mx[0] > st.x1 + 0.005 || e.mn[1] < st.y0 - 0.005 || e.mx[1] > st.y1 + 0.005)) muammo.push(`${e.id} stenddan tashqarida`);
        if (e.mx[2] > 0.35) muammo.push(`${e.id} devordan uzoq (z ${e.mx[2].toFixed(2)})`);
      }
      for (let i = 0; i < els.length; i++) for (let k = i + 1; k < els.length; k++) {
        const a = els[i], c = els[k];
        if (a.mn[0] < c.mx[0] && c.mn[0] < a.mx[0] && a.mn[1] < c.mx[1] && c.mn[1] < a.mx[1]) muammo.push(`${a.id}×${c.id} kesishadi`);
      }
      // VR: menyudan qurilma tanlansa — kamera yaqinlashadi, qurilma ko‘rish markazida
      await pg.click('#b-vr'); await pg.click('.vr-kir');
      await pg.waitForFunction(() => window.__vr.faol, null, { timeout: 8000 });
      await pg.waitForTimeout(800);
      const fokus = [];
      for (const e of els) {
        const bor = await pg.evaluate((i) => window.__vr.joylar.some((j) => j.id === i), e.id);
        if (!bor) { muammo.push(`${e.id} VR menyusida yo‘q`); continue; }
        await pg.waitForFunction(() => !window.__vr.otish, null, { timeout: 8000 }); // oldingi o‘tish tugasin (aks holda joygaOt e’tiborsiz)
        await pg.evaluate((i) => window.__vr.joygaOt(i), e.id);
        // kamera to‘xtaguncha (glide) kutiladi: 250 ms oralig‘ida siljish < 1 mm, kamida 0.8 s, ko‘pi bilan 8 s
        await pg.evaluate(async () => {
          const c = window.__v3d.camera, t0 = performance.now(), oldin = c.position.clone();
          for (;;) {
            await new Promise((o) => setTimeout(o, 250));
            const d = c.position.distanceTo(oldin); oldin.copy(c.position);
            if ((d < 1e-3 && performance.now() - t0 > 800) || performance.now() - t0 > 8000) return;
          }
        });
        const r = await pg.evaluate((i) => {
          const v = window.__v3d, c = v.camera, q = v.ishchiQutilar.get(i);
          const m = q.getCenter(c.position.clone());
          const d = c.getWorldPosition(m.clone()).distanceTo(m);
          c.updateMatrixWorld(); const n = m.clone().project(c);
          return { d, nx: n.x, ny: n.y, en: Math.max(q.max.x - q.min.x, q.max.y - q.min.y) };
        }, e.id);
        fokus.push(`${e.id} ${r.d.toFixed(2)}m`);
        // yaqinlik: ishchi hudud (klemmalar qutisi) linzaga sig‘adigan masofa — kichik qurilma ≤ 0.9 m, uzun lyuminestsent (0.7 m) ≤ 1.5 m
        if (!(r.d <= (r.en > 0.4 ? 1.5 : 0.9))) muammo.push(`${e.id}: kamera uzoq (${r.d.toFixed(2)} m, hudud eni ${r.en.toFixed(2)} m)`);
        if (!(Math.abs(r.nx) < 0.5 && Math.abs(r.ny) < 0.5)) muammo.push(`${e.id}: ko‘rish markazida emas (${r.nx.toFixed(2)}, ${r.ny.toFixed(2)})`);
      }
      qator = `stend ${els.length} qurilma | ${fokus.join(', ')}`;
    } catch (e) {
      muammo.push(String(e).split('\n')[0]);
    } finally {
      if (xatolar.length) muammo.push(`konsol: ${xatolar.slice(0, 2).join(' | ')}`);
      const ok = !muammo.length;
      if (!ok) xatoSoni++;
      console.log(`${ok ? 'OK  ' : 'XATO'} ${id.padEnd(7)} ${qator}${muammo.length ? ` | ${muammo.join('; ')}` : ''}`);
      await ctx.close();
    }
  }
  await b.close(); s.close();
  console.log(xatoSoni ? `XATO: ${xatoSoni} xona` : `OK: ${XONALAR.length} xona`);
  process.exit(xatoSoni ? 1 : 0);
})();
