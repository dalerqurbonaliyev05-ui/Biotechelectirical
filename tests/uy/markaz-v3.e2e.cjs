// V3: bitta uzluksiz VR sessiya (iPhone 7 landshaft emulyatsiyasi, «past», ruxsatlar mock):
// /uy → «VR uyga kirish» → sanoq → VR → markazlash → usta (3 qadam) → markaz (barcha panellar, bo‘limlar, gologramma,
// draw call ≤ 150/ko‘z) → mock-qarash bilan karta → lab-1 (VR saqlanadi) → S1→S2→S3 glide (±1 sm), S1–S5 skrinshotlari →
// xato tekshiruv (qizil) → sxema tugadi → markazga qaytish → natijalar paneli (haqiqiy) → «Chiqish» (2 s tasdiq) →
// seans natijasi → 2D natijalar. Sahifa BIR MARTA yuklanadi; konsolda xato yo‘q. PWA: manifest va /uy/ doirasidagi SW.
// Skrinshotlar: docs/screens/markaz/*.png (chap/o‘ng ko‘z alohida), docs/screens/xona-lab-1/S*.png.
//   NODE_PATH=$(npm root -g) node tests/uy/markaz-v3.e2e.cjs
const fs = require('fs');
const path = require('path');
const pw = require('playwright');
const { server, TELEFON, GL, ILDIZ } = require('./_server.cjs');

const EKRAN = path.join(ILDIZ, 'docs/screens/markaz');
const XONA = path.join(ILDIZ, 'docs/screens/xona-lab-1');

(async () => {
  fs.mkdirSync(EKRAN, { recursive: true }); fs.mkdirSync(XONA, { recursive: true });
  const s = await server();
  const port = s.address().port;
  const b = await pw.chromium.launch({ args: GL });
  const ctx = await b.newContext(TELEFON);
  await ctx.addInitScript(() => {
    try { localStorage.setItem('energyvibe-vr-yoriqnoma', '1'); } catch (e) { /* e’tiborsiz */ }
    window.__ruxsat = [];
    const g = (n, v) => async () => { window.__ruxsat.push(n); return v; };
    if (window.DeviceOrientationEvent) window.DeviceOrientationEvent.requestPermission = g('orientatsiya', 'granted');
    if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = g('harakat', 'granted');
    Element.prototype.requestFullscreen = g('fullscreen');
    try { Object.defineProperty(screen.orientation, 'lock', { value: g('qulf'), configurable: true }); } catch (e) { /* e’tiborsiz */ }
    try { Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__ruxsat.push('uygoq'); return { release: async () => {}, addEventListener() {} }; } }, configurable: true }); } catch (e) { /* e’tiborsiz */ }
  });
  const pg = await ctx.newPage();
  const xatolar = [];
  pg.on('pageerror', (e) => xatolar.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') xatolar.push(m.text()); });
  let yuklash = 0;
  pg.on('load', () => { yuklash++; });
  const nat = [];
  const ok = (sh, m) => nat.push([!!sh, m]);
  const j = (f, a) => pg.evaluate(f, a);
  const kut = (f, a, ms = 15000) => pg.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
  const vp = TELEFON.viewport;
  const surat = async (nom, papka = EKRAN, ikki = true) => {
    await pg.waitForTimeout(350);
    if (!ikki) { await pg.screenshot({ path: path.join(papka, `${nom}.png`) }); return; }
    await pg.screenshot({ path: path.join(papka, `${nom}-chap.png`), clip: { x: 0, y: 0, width: vp.width / 2, height: vp.height } });
    await pg.screenshot({ path: path.join(papka, `${nom}-ong.png`), clip: { x: vp.width / 2, y: 0, width: vp.width / 2, height: vp.height } });
  };
  /** Mock-qarash: panel vidjeti markaziga (egri panelda ham) nigoh. */
  const qara = (pid, wid) => j(([pid, wid]) => {
    const u = window.__uy.loader.joriy, v = window.__vr, cam = window.__v3d.camera;
    const p = u.panellar.ol(pid), sp = p.spec, w = sp.vidjetlar.find((x) => x.id === wid);
    const lx = w.x + w.w / 2 - sp.w / 2, ly = sp.h / 2 - w.y - w.h / 2;
    const X = sp.R ? sp.R * Math.sin(lx / sp.R) : lx, Z = sp.R ? sp.R - sp.R * Math.cos(lx / sp.R) : 0;
    const pt = new cam.position.constructor(X, ly, Z);
    p.mesh.localToWorld(pt);
    const d = pt.sub(cam.position);
    v.sensor = 'yoq'; v.yaw = Math.atan2(-d.x, -d.z); v.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); v.pauza = 0;
  }, [pid, wid]);
  const qaraNuqta = (f) => j((src) => {
    const v = window.__vr, cam = window.__v3d.camera;
    const pt = (0, eval)(src)(); // eslint-disable-line no-eval
    const d = pt.sub(cam.position);
    v.sensor = 'yoq'; v.yaw = Math.atan2(-d.x, -d.z); v.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); v.pauza = 0;
  }, f);
  const yonga = (yawGrad, pitchGrad) => j(([y, p]) => { const v = window.__vr; v.sensor = 'yoq'; v.yaw = y * Math.PI / 180; v.pitch = p * Math.PI / 180; v.pauza = performance.now() + 600000; }, [yawGrad, pitchGrad]);
  const calls = () => j(async () => {
    const r = window.__v3d.renderer, k = () => new Promise((o) => requestAnimationFrame(() => o()));
    r.info.autoReset = false; await k(); r.info.reset(); await k();
    const c = { calls: r.info.render.calls, tri: r.info.render.triangles }; r.info.autoReset = true; return c;
  });

  // 1) Kirish ekrani → bitta bosish → ruxsatlar → sanoq → VR
  await pg.goto(`http://localhost:${port}/uy/?quality=past&vr_fps=0&sw=0`);
  ok(await kut(() => window.__uy?.loader.joriy?.markaz && !window.__uy.loader.band), '/uy ochildi — markaz yuklandi (VR siz, orqada)');
  await j(() => { window.__belgi = 'bir-marta'; });
  ok(await pg.isVisible('#uy-kirish') && await pg.isVisible('#b-vr-kir'), 'kirish ekrani: «VR uyga kirish» katta tugmasi');
  await pg.screenshot({ path: path.join(EKRAN, '00-kirish.png') });
  await pg.click('#b-vr-kir');
  ok(await kut(() => !document.getElementById('uy-sanoq').hidden), '«Telefonni qutiga soling» — sanoq ekrani');
  await pg.screenshot({ path: path.join(EKRAN, '01-sanoq.png') });
  const ruxsat = await j(() => window.__ruxsat.slice());
  ok(['orientatsiya', 'harakat', 'fullscreen', 'qulf'].every((r) => ruxsat.includes(r)), `bitta bosishda ruxsatlar so‘raldi: ${ruxsat.join(', ')}`);
  ok(await kut(() => window.__uy.sessiya.faol && window.__vr.faol, null, 20000), 'sanoqdan keyin VR boshlandi (sessiya faol)');
  // 2) Markazlash → usta
  ok(await kut(() => window.__uy.loader.joriy.modal.ochiq), 'markazlash halqasi (VR ichidagi modal) ochildi');
  await yonga(0, 0); // dwell to‘xtatiladi (pauza) — halqa nigoh markazida turibdi, o‘zi bajarilib ketmasin
  await pg.waitForTimeout(4000); // lab «sensor yo‘q» xabari o‘tib ketsin
  await surat('02-markazlash');
  await qara('modal', 'halqa');
  ok(await kut(() => window.__uy.loader.joriy.modal.id === 'usta'), 'halqaga 1.2 s qarash — markazlandi; birinchi marta ustasi ochildi');
  await yonga(0, 0);
  await surat('03-usta-1');
  for (let q = 0; q < 3; q++) {
    if (q === 2) { await yonga(0, 0); await surat('04-usta-3'); }
    await qara('modal', 'keyingi');
    await kut(([q]) => (q < 2 ? window.__uy.loader.joriy.modal.panel.spec.vidjetlar[0].matn.startsWith(`${q + 2}/3`) : !window.__uy.loader.joriy.modal.ochiq), [q], 8000);
  }
  ok(await j(() => !window.__uy.loader.joriy.modal.ochiq && window.__uy.sozlama.get().ustaKorildi), 'usta 3 qadam (qarash bilan) — tugadi va saqlandi');
  // 3) Markaz panellari
  for (const [nom, y, p] of [['05-old-bosh', 0, 6], ['06-chap-menyu', 66, 0], ['07-ong-natijalar', -69, 0], ['08-orqa-chiqish', 180, 0], ['09-gologramma', -10, -24]]) { await yonga(y, p); await surat(nom); }
  const c0 = await calls();
  ok(c0.calls / 2 <= 150, `markaz VR (past): ${c0.calls} draw call jami = ${c0.calls / 2}/ko‘z ≤ 150, uchburchak ${c0.tri}`);
  const tekshiruv = await j(() => [...window.__uy.loader.joriy.panellar.m.values()].map((p) => [p.spec.id, p.c.width, p.c.height]));
  ok(tekshiruv.every(([, w, h]) => w <= 2048 && h <= 2048), `panel teksturalari ≤ 2048: ${tekshiruv.map((x) => x.join(':')).join(' ')}`);
  const ch0 = await j(() => window.__uy.loader.joriy.panellar.ol('old').chizildi);
  await pg.waitForTimeout(600);
  ok(await j((c) => window.__uy.loader.joriy.panellar.ol('old').chizildi === c, ch0), 'dirty flag: o‘zgarishsiz kadrlarda old ekran qayta chizilmaydi');
  for (const b of ['lab', 'xarita', 'nazariya', 'natija', 'sozlama', 'bosh']) {
    await qara('menyu', `bolim:${b}`);
    const o = await kut(([b]) => window.__uy.loader.joriy.markaz.bolim === b, [b], 8000);
    if (b !== 'bosh') { await yonga(0, 6); await surat(`10-old-${b}`); }
    ok(o, `chap menyu (qarash): «${b}» bo‘limi old ekranda`);
  }
  // gologramma: guruhga qarash → yoritiladi → «Xonaga kirish» paneli
  await qaraNuqta(`() => window.__uy.loader.joriy.markaz.holo.bloklar.get('montaj').b.getWorldPosition(new (window.__v3d.camera.position.constructor)())`);
  ok(await kut(() => window.__uy.loader.joriy.markaz.tanlangan === 'montaj'), 'gologramma: «Montaj xonasi» ga 1.2 s qarash — yoritildi');
  await yonga(-24, -18); await surat('11-gologramma-kirish');
  // 4) Karta → lab-1 (VR saqlanadi)
  await qara('old', 'karta:lab-1');
  ok(await kut(() => window.__uy.loader.joriy?.id === 'lab-1' && !window.__uy.loader.band, null, 20000), 'karta «Yoritish 2» ga qarash — lab-1 xonasiga o‘tildi');
  ok(await j(() => window.__vr.faol && window.__uy.sessiya.faol), 'xonada VR va sessiya davom etmoqda (qayta kirish yo‘q)');
  await pg.waitForTimeout(1200);
  const c1 = await calls();
  ok(c1.calls / 2 <= 300, `lab-1 VR (past): ${c1.calls / 2}/ko‘z ≤ 300`);
  // V2: S1→S2→S3 glide (qarash bilan, halqa yozuvi), ±1 sm; har stansiyada skrinshot
  const stansiya = async (id) => {
    await qaraNuqta(`() => { const b = window.__uy.loader.joriy.yur.belgilar.get('${id}').m; const p = b.position.clone(); p.y = 1.12; return p; }`);
    return kut(([id]) => window.__uy.loader.joriy.yur.joriy === id && !window.__uy.loader.joriy.yur.glide, [id], 10000);
  };
  const joy = () => j(() => { const c = window.__v3d.camera.position, L = window.__uy.loader.joriy.L, s = L.stansiyalar.find((x) => x.id === window.__uy.loader.joriy.yur.joriy); return { id: s.id, dx: Math.abs(c.x - (s.x - L.olcham.x / 2)), dy: Math.abs(c.y - L.koz), dz: Math.abs(c.z - s.z) }; });
  const xonaSurat = async (nom, y, p) => { await yonga(y, p); await surat(nom, XONA, false); };
  await xonaSurat('S1', 0, -5);
  for (const [id, yaw, pitch] of [['S2', 0, -5], ['S4', 90, -10], ['S2', 0, -5], ['S5', -90, -10], ['S2', 0, -5], ['S3', 0, -8]]) {
    const o = await stansiya(id);
    const q = await joy();
    if (['S2', 'S3', 'S4', 'S5'].includes(id)) ok(o && q.id === id && q.dx < 0.01 && q.dy < 0.01 && q.dz < 0.01, `glide → ${id}: rig stansiyada (Δ ${(Math.max(q.dx, q.dy, q.dz) * 1000).toFixed(1)} mm ≤ 10 mm)`);
    await xonaSurat(id, yaw, pitch);
  }
  // Vazifa paneli: xato tekshiruv (qizil) → to‘g‘ri javob → tugadi
  await qara('vazifa', 'tekshir');
  ok(await kut(() => window.__uy.loader.joriy.top.holat === 'xato'), 'simsiz «Tekshirish» (qarash) — Holat: Xato topildi (qizil)');
  await yonga(70, -5); await surat('12-xona-vazifa-xato');
  await j(() => window.__lab.javobniKorsat());
  await pg.waitForTimeout(1800);
  await qara('vazifa', 'tekshir');
  ok(await kut(() => window.__uy.progress.get().xonalar['lab-1']?.tugadi === true), 'to‘g‘ri yig‘ilgan sxema — «Tekshirish» (qarash): xona tugadi, progress saqlandi');
  await j(() => window.__vr.menyuYop?.());
  await yonga(70, -5); await surat('13-xona-vazifa-togri');
  // 5) Markazga qaytish — natijalar haqiqiy
  await j(() => window.__vr.menyuBajar('zalga'));
  ok(await kut(() => window.__uy.loader.joriy?.markaz && !window.__uy.loader.band, null, 20000), '«Markazga qaytish» — markaz (VR saqlanadi)');
  const n = await j(() => window.__uy.loader.joriy.panellar.ol('natija').spec.vidjetlar.find((v) => v.id === 'tugagan').qiymat);
  ok(n === '1/21', `«Mening natijalarim»: tugatilgan ${n} (haqiqiy, ProgressStore)`);
  await pg.waitForTimeout(800);
  await yonga(-69, 0); await surat('14-ong-natijalar-1');
  // 6) Chiqish: orqa → «Chiqasizmi?» (2 s) → seans natijasi → 2D
  await qara('orqa', 'chiqish');
  ok(await kut(() => window.__uy.loader.joriy.modal.ochiq && window.__uy.loader.joriy.modal.panel.spec.vidjetlar.some((v) => v.id === 'ha')), 'orqadagi «Chiqish» — «Chiqasizmi?» tasdig‘i');
  await yonga(180, 0); await surat('15-chiqish-tasdiq');
  const t0 = Date.now();
  await qara('modal', 'ha');
  ok(await kut(() => window.__uy.loader.joriy.modal.id === 'natija'), '«Ha, chiqish» — seans natijasi paneli (VR ichida)');
  const dt = (Date.now() - t0) / 1000;
  ok(dt >= 1.9, `«Ha, chiqish» dwell ≈ 2 s (${dt.toFixed(1)} s)`);
  await yonga(180, 0); await surat('16-seans-natijasi');
  const sn = await j(() => window.__uy.loader.joriy.modal.panel.spec.vidjetlar.find((v) => v.id === 'sxema').qiymat);
  ok(sn === 1, `seans natijasi: shu seansda tugatilgan sxemalar ${sn}`);
  await qara('modal', 'yop');
  ok(await kut(() => !window.__uy.sessiya.faol && !window.__vr.faol && !document.getElementById('uy-natija').hidden), 'VR dan chiqildi — 2D «Natijalar» sahifasi');
  await pg.screenshot({ path: path.join(EKRAN, '17-2d-natijalar.png') });
  ok(await j(() => window.__belgi === 'bir-marta') && yuklash === 1, `sahifa BIR MARTA yuklandi (load: ${yuklash}, holat saqlangan)`);
  ok(await j(() => window.__uy.progress.get().sessiya?.tugadi === true), 'sessiya holati saqlandi (tugadi — «Davom ettirish» taklif qilinmaydi)');
  ok(xatolar.length === 0, `konsolda xato yo‘q (${xatolar.slice(0, 2).join(' | ')})`);
  await ctx.close();

  // 7) PWA: manifest va service worker faqat /uy/ doirasida; «Davom ettirish» (sahifa tasodifan yopilsa)
  {
    const c2 = await b.newContext({ viewport: { width: 1000, height: 640 } });
    await c2.addInitScript(() => { try { localStorage.setItem('uy:progress:v1', JSON.stringify({ v: 1, xonalar: {}, oxirgi: null, sessiya: { xona: 'lab-1', vaqt: Date.now(), boshlandi: Date.now() - 60000, tugadi: false } })); } catch (e) { /* e’tiborsiz */ } });
    const p2 = await c2.newPage();
    await p2.goto(`http://localhost:${port}/uy/?quality=past`);
    await p2.waitForFunction(() => window.__uy?.loader.joriy && !window.__uy.loader.band, null, { timeout: 30000 });
    const m = await p2.evaluate(async () => { const r = await (await fetch(document.querySelector('link[rel=manifest]').href)).json(); return { scope: r.scope, display: r.display, orientation: r.orientation }; });
    ok(m.scope === './' && m.display === 'standalone' && m.orientation === 'landscape', `manifest: scope ${m.scope} (/uy/), ${m.display}, ${m.orientation}`);
    const sw = await p2.evaluate(async () => { const r = await navigator.serviceWorker.ready; return new URL(r.scope).pathname; }).catch((e) => String(e));
    ok(sw === '/uy/', `service worker doirasi: ${sw}`);
    ok(await p2.isVisible('#b-davom') && /Davom ettirish/.test(await p2.textContent('#b-davom')), `«Davom ettirish» taklifi: «${await p2.textContent('#b-davom')}»`);
    await c2.close();
  }
  await b.close(); s.close();
  let hammasi = true;
  for (const [sh, m] of nat) { console.log(`${sh ? 'OK  ' : 'XATO'} ${m}`); if (!sh) hammasi = false; }
  console.log(`\nskrinshotlar: ${path.relative(ILDIZ, EKRAN)}, ${path.relative(ILDIZ, XONA)}`);
  console.log(hammasi ? '\nHAMMASI O‘TDI' : '\nMUAMMO BOR');
  process.exitCode = hammasi ? 0 : 1;
})();
