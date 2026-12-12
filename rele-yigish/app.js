/* РН-54/320 relesi: 3D yig‘ish trenajori — holat, kamera, o‘zaro ta’sir. three.js r128 (klassik skript). */
(function () {
  'use strict';
  var T = THREE, R = window.RELE;
  var $ = function (id) { return document.getElementById(id); };
  var V3 = T.Vector3;

  // ---------- ma’lumotlar ----------
  var ORDER = ['base', 'frame', 'coilL', 'coilR', 'clamp', 'armature', 'spring', 'lever', 'contacts', 'bridge', 'scale', 'board'];
  var TRAY_ORDER = ['coilR', 'scale', 'base', 'bridge', 'lever', 'board', 'frame', 'clamp', 'spring', 'contacts', 'coilL', 'armature'];
  var STEP_IDS = ORDER.concat(['wire', 'test']);
  var ANS = { base: 1, frame: 0, coilL: 1, coilR: 1, clamp: 1, armature: 0, spring: 1, lever: 0, contacts: 0, bridge: 1, scale: 0, board: 1, wire: 0 };
  var WIRES = [['T1', 'boardIn'], ['boardOut', 'coilL.a'], ['coilL.b', 'coilR.a'], ['coilR.b', 'T2'], ['kA', 'T3'], ['kB', 'T4']];
  var WIRE_COL = [0xd32f2f, 0xf9a825, 0x263238, 0x1976d2, 0x2e7d32, 0x7b1fa2];
  var TARGETS = [100, 140, 180, 220, 260, 300];
  var TOL = 6, KQ = 0.85;

  // ---------- til ----------
  var lang = 'uz';
  try { var sv = localStorage.getItem('energyvibe-lang'); if (sv === 'uz' || sv === 'ru' || sv === 'en') lang = sv; } catch (e) {}
  function L() { return R.I18N[lang]; }
  function U(k, v) {
    var s = L().ui[k]; if (s == null) s = R.I18N.uz.ui[k] || k;
    if (v) for (var x in v) s = s.split('{' + x + '}').join(v[x]);
    return s;
  }
  function PN(id) { return L().parts[id][0]; }
  function NN(id) { return L().nodes[id]; }

  // ---------- holat ----------
  var st = {
    placed: {}, done: {}, quiz: {}, quizOk: 0, mistakes: 0, hints: 0, t0: Date.now(),
    sel: null, wires: [], firstNode: null, target: TARGETS[Math.floor(Math.random() * TARGETS.length)],
    s: 100, volt: 0, closed: false, lastPick: null, lastDrop: null, testOk: false, finished: false
  };
  var busy = false, M, renderer, scene, cam, ghostMat, tool, rayc = new T.Raycaster();
  var quizPerm = {}, tweens = [], thumbs = {}, rings = [], markers = [], wireObjs = [], armP = 0, armTarget = 0, tNow = 0, flashUntil = 0, flashIds = [];

  // ---------- tween ----------
  function easeIO(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  var fast = false;
  function tween(d, fn, ease) {
    if (fast) d = 0.001;
    return new Promise(function (res) { tweens.push({ t: 0, d: d, fn: fn, ease: ease || easeIO, res: res }); });
  }
  function stepTweens(dt) {
    for (var i = tweens.length - 1; i >= 0; i--) {
      var w = tweens[i]; w.t += dt;
      var k = Math.min(1, w.t / w.d); w.fn(w.ease(k));
      if (k >= 1) { tweens.splice(i, 1); w.res(); }
    }
  }

  // ---------- xabar ----------
  var lastSay = null;
  function say(text, kind) {
    lastSay = [text, kind];
    $('status').textContent = text;
    $('dot').className = 'dot' + (kind ? ' ' + kind : '');
  }

  // ---------- kamera ----------
  var orb = { t: new V3(0.5, 4.2, 0.5), th: 0.5, ph: 1.0, r: 36 }, orbHome = null;
  function applyCam() {
    var s = Math.sin(orb.ph);
    cam.position.set(orb.t.x + orb.r * s * Math.sin(orb.th), orb.t.y + orb.r * Math.cos(orb.ph), orb.t.z + orb.r * s * Math.cos(orb.th));
    cam.lookAt(orb.t);
  }
  function homeR() { return cam.aspect < 1 ? 36 / Math.pow(cam.aspect, 0.75) : 36; }
  function focusOn(center, rad) {
    var from = { t: orb.t.clone(), r: orb.r }, to = { t: center.clone(), r: Math.max(14, rad) };
    return tween(0.7, function (k) {
      orb.t.lerpVectors(from.t, to.t, k); orb.r = from.r + (to.r - from.r) * k;
    });
  }
  function focusPart(p) {
    var bb = new T.Box3().setFromObject(p.group), c = new V3(), sz = new V3();
    bb.getCenter(c); bb.getSize(sz);
    var rad = Math.min(46, sz.length() * 1.5 + 12) * (cam.aspect < 1 ? Math.pow(1 / cam.aspect, 0.6) : 1);
    return focusOn(c, rad);
  }

  // ---------- yordamchi ----------
  function ndc(ev) {
    var r = renderer.domElement.getBoundingClientRect();
    return new T.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  }
  function pick(ev, objs) {
    rayc.setFromCamera(ndc(ev), cam);
    return rayc.intersectObjects(objs, false)[0] || null;
  }
  function walkOwn(p, fn) { // faqat shu detalning o‘z meshlari (vint va ichki detallarsiz)
    (function rec(o) {
      for (var i = 0; i < o.children.length; i++) {
        var c = o.children[i];
        if (c.userData.screw || (c.userData.partId && c.userData.partId !== p.id)) continue;
        if (c.isMesh) fn(c);
        rec(c);
      }
    })(p.group);
  }
  function project(v) {
    var q = v.clone().project(cam), r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height };
  }

  // ---------- ko‘rinish: arvoh ----------
  function ghostOn(p) {
    walkOwn(p, function (m) { if (!m.userData.picker && !m.userData._m) { m.userData._m = m.material; m.material = ghostMat; } });
    p.screws.forEach(function (s) { s.group.visible = false; });
    p.group.visible = true;
  }
  function ghostOff(p) {
    walkOwn(p, function (m) { if (m.userData._m) { m.material = m.userData._m; m.userData._m = null; } });
  }
  function ghostMeshes(p) { var a = []; walkOwn(p, function (m) { if (!m.userData.picker) a.push(m); }); return a; }

  // ---------- sahna ----------
  function makeEnv(rd) {
    var s = new T.Scene();
    s.add(new T.Mesh(new T.BoxGeometry(80, 50, 80), new T.MeshBasicMaterial({ color: 0x2c333a, side: T.BackSide })));
    function panel(w, h, x, y, z, rx, ry, k) {
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(0xffffff).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m);
    }
    panel(40, 40, 0, 24, 0, Math.PI / 2, 0, 1.6);
    panel(26, 16, 0, 8, 38, 0, 0, 0.9);
    panel(18, 14, -38, 10, 4, 0, Math.PI / 2, 0.7);
    panel(18, 14, 38, 10, -6, 0, Math.PI / 2, 0.5);
    var pm = new T.PMREMGenerator(rd), tex = pm.fromScene(s, 0.04).texture;
    pm.dispose();
    return tex;
  }
  function matTex() {
    var c = document.createElement('canvas'); c.width = c.height = 512;
    var g = c.getContext('2d');
    g.fillStyle = '#25302c'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(210,225,215,.16)'; g.lineWidth = 2;
    for (var i = 0; i <= 512; i += 256) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
    g.strokeStyle = 'rgba(210,225,215,.07)'; g.lineWidth = 1;
    for (var j = 0; j < 512; j += 51.2) { g.beginPath(); g.moveTo(j, 0); g.lineTo(j, 512); g.stroke(); g.beginPath(); g.moveTo(0, j); g.lineTo(512, j); g.stroke(); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(12, 12); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    return t;
  }
  function makeTool() {
    var g = new T.Group();
    var steel = new T.MeshStandardMaterial({ color: 0xc9ced3, metalness: 0.9, roughness: 0.25 });
    var grip = new T.MeshStandardMaterial({ color: 0xe65100, roughness: 0.5 });
    var dark = new T.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 });
    var sh = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 2.4, 12), steel); sh.position.y = 1.2; g.add(sh);
    var tip = new T.Mesh(new T.BoxGeometry(0.34, 0.12, 0.05), steel); tip.position.y = 0.04; g.add(tip);
    var hd = new T.Mesh(new T.CylinderGeometry(0.42, 0.36, 2.4, 20), grip); hd.position.y = 3.6; g.add(hd);
    [3.0, 3.6, 4.2].forEach(function (y) { var r = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.12, 20), dark); r.position.y = y; g.add(r); });
    g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    g.visible = false;
    return g;
  }

  // ---------- qismlar: halqa, belgi ----------
  function addRings() {
    var geo = new T.RingGeometry(0.62, 0.84, 28);
    Object.keys(M.parts).forEach(function (id) {
      M.parts[id].screws.forEach(function (s) {
        var m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.95, side: T.DoubleSide, depthTest: false }));
        m.rotation.x = -Math.PI / 2; m.position.y = s.kind === 'nut' ? 0.7 : 0.4; m.renderOrder = 20; m.visible = false;
        s.group.add(m); s.ring = m; rings.push(s);
      });
    });
  }
  function addMarkers() {
    var geo = new T.SphereGeometry(0.34, 14, 10);
    Object.keys(M.nodes).forEach(function (id) {
      var n = M.nodes[id];
      var m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffa000, transparent: true, opacity: 0.95 }));
      // to‘silgan qismi xira ko‘rinadi (detal orqasida qolsa ham joyi bilinadi, lekin "ustida" turgandek ko‘rinmaydi)
      var gh = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffa000, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false }));
      gh.renderOrder = 24; m.add(gh); m.userData.ghost = gh;
      m.position.copy(n.pos); m.renderOrder = 25; m.visible = false; m.userData.node = id;
      scene.add(m); n.marker = m; markers.push(m);
    });
  }
  function setMarkers(on) { markers.forEach(function (m) { m.visible = on; }); paintMarkers(); }
  function paintMarkers() {
    markers.forEach(function (m) {
      var id = m.userData.node, used = st.wires.some(function (w) { return w.a === id || w.b === id; });
      var c = st.firstNode === id ? 0x00e676 : used ? 0x607d8b : 0xffa000;
      m.material.color.setHex(c); m.userData.ghost.material.color.setHex(c);
    });
  }

  // ---------- sim ----------
  function wirePath(a, b) {
    var A = M.nodes[a].pos, B = M.nodes[b].pos;
    // kontakt simlari: chap yon bo‘ylab pastga, klemma bloki oldidan o‘ngga (old tomonni kesib o‘tmaydi)
    if (/^k/.test(a) || /^k/.test(b)) {
      var K = /^k/.test(a) ? A : B, Tm = K === A ? B : A, ln = K.x < -5 ? 0 : 0.32;
      var pts = [K.clone(), new V3(K.x, K.y + 0.8, K.z),
        new V3(-6.75 - ln, K.y + 0.3, K.z + 0.3), new V3(-6.85 - ln, 6, -1.2 + ln),
        new V3(-6.85 - ln, 2.6 + ln, 2.0), new V3(-6.2, 2.0 + ln, 5.35 + ln),
        new V3(Tm.x - 1.0, 1.95 + ln, 5.35 + ln), new V3(Tm.x, 1.95, 4.55), Tm.clone()];
      return K === A ? pts : pts.reverse();
    }
    var s1 = A.clone().add(new V3(0, 0.9, 0.35)), s2 = B.clone().add(new V3(0, 0.9, 0.35));
    var back = A.z < 0.5 || B.z < 0.5;
    var top = Math.max(A.y, B.y);
    var m = new V3((A.x + B.x) / 2, back ? Math.max(top + 1.6, 11.2) : top + 0.9, back ? 3.9 : 3.5 + (Math.abs(A.x - B.x) > 4 ? 0.4 : 0));
    if (!back && A.y < 3 && B.y > 5) { m.y = (A.y + B.y) / 2; m.z = 4.3; s2 = B.clone().add(new V3(0, 0.9, 0.55)); }
    return [A.clone(), s1, m, s2, B.clone()];
  }
  function buildWire(a, b, idx) {
    var pts = wirePath(a, b), curve = pts.length > 5 ? new T.CatmullRomCurve3(pts, false, 'centripetal') : new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    var geo = new T.TubeGeometry(curve, pts.length > 5 ? 120 : 48, 0.12, 8, false);
    var mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color: WIRE_COL[idx % WIRE_COL.length], roughness: 0.55 }));
    mesh.castShadow = true; mesh.userData.wire = true;
    var tot = geo.index.count; geo.setDrawRange(0, 0);
    scene.add(mesh);
    var w = { a: a, b: b, idx: idx, mesh: mesh };
    tween(0.7, function (k) { geo.setDrawRange(0, Math.floor(tot * k / 6) * 6); }).then(function () { geo.setDrawRange(0, tot); });
    return w;
  }

  // ---------- taxta (tray) ----------
  function trayRender() {
    var tr = $('tray'); tr.innerHTML = '';
    var left = TRAY_ORDER.filter(function (id) { return !st.placed[id]; });
    if (!left.length) { var e = document.createElement('div'); e.className = 'tray-empty'; e.textContent = U('tray_empty'); tr.appendChild(e); return; }
    left.forEach(function (id) {
      var b = document.createElement('button');
      b.className = 'part' + (st.sel === id ? ' sel' : '') + (flashIds.indexOf(id) >= 0 && tNow < flashUntil ? ' glow' : '');
      b.setAttribute('data-id', id); b.type = 'button';
      var im = document.createElement('img'); im.alt = ''; if (thumbs[id]) im.src = thumbs[id];
      var nm = document.createElement('span'); nm.textContent = PN(id);
      b.appendChild(im); b.appendChild(nm);
      b.addEventListener('click', function () { selectPart(id); });
      tr.appendChild(b);
    });
  }
  function selectPart(id) {
    if (busy || st.finished) return;
    if (st.sel) { var po = M.parts[st.sel]; if (!st.placed[po.id]) { ghostOff(po); po.group.visible = false; } }
    st.sel = id;
    var p = M.parts[id];
    var miss = p.needs.filter(function (n) { return !st.done[n]; });
    if (miss.length) {
      st.mistakes++; st.sel = null;
      say(U('order', { n: PN(id), d: PN(miss[0]) }), 'bad'); trayRender(); updateUI(); return;
    }
    ghostOn(p); focusPart(p);
    say(U('picked', { n: PN(id) }), '');
    trayRender(); updateUI();
  }
  async function placeSelected() {
    if (busy || !st.sel) return;
    var p = M.parts[st.sel]; busy = true;
    ghostOff(p); p.group.visible = true;
    p.group.position.copy(p.pos0).add(p.approach);
    await tween(0.8, function (k) { p.group.position.copy(p.pos0).addScaledVector(p.approach, 1 - k); });
    p.group.position.copy(p.pos0);
    st.placed[p.id] = true; st.sel = null;
    p.screws.forEach(function (s) { s.group.visible = true; s.setProgress(0); s.ring.visible = true; });
    busy = false;
    if (p.screws.length) { say(U('placed', { n: PN(p.id) }), ''); trayRender(); updateUI(); }
    else { say(U('placed0', { n: PN(p.id) }), 'ok'); trayRender(); partComplete(p); }
  }

  // ---------- vint burash ----------
  async function driveScrew(s) {
    if (busy || s.done || !st.placed[s.part]) return; busy = true;
    var par = s.group.parent, top = s.kind === 'nut' ? 0.62 : 0.27;
    function place(lift) {
      par.updateWorldMatrix(true, false);
      var lp = s.group.position.clone().addScaledVector(s.axis, top);
      var wp = par.localToWorld(lp);
      var wq = par.getWorldQuaternion(new T.Quaternion());
      var wa = s.axis.clone().applyQuaternion(wq).normalize();
      tool.position.copy(wp).addScaledVector(wa, lift);
      tool.quaternion.copy(wq).multiply(s.group.quaternion);
    }
    s.ring.visible = false; place(2.6); tool.visible = true;
    await tween(0.4, function (k) { place(2.6 * (1 - k)); });
    await tween(0.95, function (k) { s.setProgress(k); place(0); }, function (k) { return k; });
    s.setProgress(1); place(0);
    await tween(0.3, function (k) { place(2.6 * k); });
    tool.visible = false; s.done = true; busy = false;
    say(U('tight'), 'ok');
    var p = M.parts[s.part];
    if (p.screws.every(function (x) { return x.done; })) partComplete(p); else updateUI();
  }

  // ---------- test-savol ----------
  function partComplete(p) {
    st.done[p.id] = true; pendingQuiz = p.id; updateUI();
    setTimeout(function () { showQuiz(p.id); }, 450);
  }
  var quizId = null, pendingQuiz = null;
  function showQuiz(id) {
    quizId = id;
    var S = L().steps[id], box = $('quiz');
    box.innerHTML = '';
    var h = document.createElement('div'); h.className = 'qk'; h.textContent = U('quiz') + ' — ' + S.title; box.appendChild(h);
    var q = document.createElement('p'); q.className = 'qq'; q.textContent = S.q; box.appendChild(q);
    var fb = document.createElement('p'); fb.className = 'qf'; box.appendChild(fb);
    var opts = document.createElement('div'); opts.className = 'qo'; box.appendChild(opts);
    var answered = st.quiz[id] != null;
    if (!quizPerm[id]) { var pm = S.o.map(function (_, i) { return i; }); for (var k = pm.length - 1; k > 0; k--) { var r = Math.floor(Math.random() * (k + 1)), t0 = pm[k]; pm[k] = pm[r]; pm[r] = t0; } quizPerm[id] = pm; }
    quizPerm[id].forEach(function (i) { var t = S.o[i];
      var b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = 'opt';
      b.addEventListener('click', function () {
        if (st.quiz[id] != null) return;
        var ok = i === ANS[id]; st.quiz[id] = ok ? 1 : 0; if (ok) st.quizOk++;
        reveal(ok, i);
      });
      opts.appendChild(b);
    });
    function reveal(ok, chosen) {
      var bs = opts.children;
      for (var j = 0; j < bs.length; j++) { var i = quizPerm[id][j]; bs[j].disabled = true; if (i === ANS[id]) bs[j].classList.add('right'); else if (i === chosen) bs[j].classList.add('wrong'); }
      fb.textContent = (ok ? U('right') : U('wrongq')) + ' ' + S.why; fb.className = 'qf show ' + (ok ? 'ok' : 'bad');
      var c = document.createElement('button'); c.type = 'button'; c.className = 'btn pri'; c.textContent = U('cont');
      c.addEventListener('click', closeQuiz); box.appendChild(c);
    }
    if (answered) reveal(st.quiz[id] === 1, ANS[id]);
    $('quizWrap').classList.add('on');
  }
  function closeQuiz() {
    $('quizWrap').classList.remove('on'); var id = quizId; quizId = null; pendingQuiz = null;
    if (id === 'wire') { enterTest(); return; }
    afterStep();
  }
  function nextStepId() {
    for (var i = 0; i < ORDER.length; i++) if (!st.done[ORDER[i]]) return ORDER[i];
    if (!st.quiz.wire && st.quiz.wire !== 0) return 'wire';
    return 'test';
  }
  function afterStep() {
    updateUI();
    var all = ORDER.every(function (id) { return st.done[id]; });
    if (all && !st.wireStarted) { enterWire(); return; }
    say(U('pick'), ''); focusOn(new V3(0.5, 4.2, 0.5), homeR());
  }

  // ---------- sim ulash ----------
  function enterWire() {
    st.wireStarted = true; setMarkers(true);
    say(U('wire_tip'), ''); focusOn(new V3(0, 5, 1.5), homeR() * 0.92); updateUI(); trayRender();
  }
  function pairIdx(a, b) {
    for (var i = 0; i < WIRES.length; i++) if ((WIRES[i][0] === a && WIRES[i][1] === b) || (WIRES[i][0] === b && WIRES[i][1] === a)) return i;
    return -1;
  }
  function nodeClick(id) {
    if (busy) return;
    if (!st.firstNode) { st.firstNode = id; paintMarkers(); say(U('wire_first', { a: NN(id) }), ''); return; }
    var a = st.firstNode; st.firstNode = null; paintMarkers();
    if (a === id) { say(U('wire_tip'), ''); return; }
    var i = pairIdx(a, id);
    if (i < 0) {
      st.mistakes++;
      var par = (a === 'coilL.a' && id === 'coilR.a') || (a === 'coilR.a' && id === 'coilL.a') || (a === 'coilL.b' && id === 'coilR.b') || (a === 'coilR.b' && id === 'coilL.b');
      say(par ? U('wire_parallel') : U('wire_bad', { a: NN(a), b: NN(id) }), 'bad'); return;
    }
    if (st.wires.some(function (w) { return w.idx === i; })) { say(U('wire_dup'), ''); return; }
    var w = buildWire(WIRES[i][0], WIRES[i][1], i); st.wires.push(w); wireObjs.push(w.mesh); paintMarkers();
    say(U('wire_ok', { a: NN(WIRES[i][0]), b: NN(WIRES[i][1]) }), 'ok');
    if (st.wires.length === WIRES.length) {
      setTimeout(function () { say(U('wire_done'), 'ok'); st.done.wire = true; setMarkers(false); updateUI(); setTimeout(function () { showQuiz('wire'); }, 500); }, 800);
    }
  }
  function removeWire(mesh) {
    var i = st.wires.findIndex(function (w) { return w.mesh === mesh; });
    if (i < 0 || st.done.wire) return;
    scene.remove(mesh); mesh.geometry.dispose(); wireObjs.splice(wireObjs.indexOf(mesh), 1); st.wires.splice(i, 1);
    paintMarkers(); say(U('wire_removed'), '');
  }

  // ---------- sozlash va sinash ----------
  function enterTest() {
    st.inTest = true; setMarkers(false); st.s = 100; M.setLever(st.s);
    $('lev').value = st.s; $('volt').value = 0; st.volt = 0;
    updateUI(); focusOn(new V3(0.8, 5.5, 1), homeR() * 0.82);
    say(U('test_note'), '');
  }
  function evalRelay() {
    var pick = 2 * st.s, drop = KQ * pick, u = st.volt, u0 = st.prevVolt == null ? u : st.prevVolt;
    // kuchlanish uzluksiz o‘zgaradi: rele aynan chegaradan o‘tgan paytda ishlaydi/qaytadi (polzunok sakrasa ham)
    if (!st.closed && u >= pick) { st.closed = true; st.lastPick = u0 < pick ? Math.round(pick) : u; }
    else if (st.closed && u < drop) { st.closed = false; st.lastDrop = u0 >= drop ? Math.round(drop) : u; }
    st.prevVolt = u;
    armTarget = st.closed ? 1 : 0;
    updateTestUI();
  }
  function updateTestUI() {
    $('levv').textContent = st.s + ' ' + U('unit') + ' (×2)';
    $('voltv').textContent = st.volt + ' V';
    var lamp = $('lamp'); lamp.className = 'lamp' + (st.closed ? ' on' : ''); $('lampt').textContent = st.closed ? U('closed') : U('open');
    var r = [];
    if (st.lastPick != null) r.push(U('pickup') + ': ' + st.lastPick + ' V');
    if (st.lastDrop != null) r.push(U('dropout') + ': ' + st.lastDrop + ' V');
    $('read').textContent = r.join('   ');
  }
  function checkTest() {
    var p = 2 * st.s;
    if (Math.abs(p - st.target) <= TOL && st.lastPick == null) { say(U('test_nopick'), ''); return; }
    if (Math.abs(p - st.target) <= TOL) {
      st.testOk = true; say(U('test_ok', { u: st.target, t: TOL }), 'ok'); setTimeout(finish, 900);
    } else { st.mistakes++; say(U('test_bad', { p: p, u: st.target, t: TOL }), 'bad'); }
  }

  // ---------- yakun ----------
  function finish() {
    st.finished = true;
    var sec = Math.round((Date.now() - st.t0) / 1000), mm = Math.floor(sec / 60), ss = ('0' + (sec % 60)).slice(-2);
    $('f-title').textContent = U('finish'); $('f-sub').textContent = U('finish_sub') + ' ' + U('mdl_note');
    $('f-stats').innerHTML = '';
    [[U('f_time'), mm + ':' + ss], [U('f_hint'), st.hints], [U('f_quiz'), st.quizOk + ' / 13'], [U('f_err'), st.mistakes]].forEach(function (r) {
      var d = document.createElement('div'); d.className = 'stat'; var a = document.createElement('b'); a.textContent = r[1]; var b = document.createElement('span'); b.textContent = r[0]; d.appendChild(a); d.appendChild(b); $('f-stats').appendChild(d);
    });
    $('finishWrap').classList.add('on');
    try { var k = 'rele-yigish:best', old = +localStorage.getItem(k) || 0; if (!old || sec < old) localStorage.setItem(k, String(sec)); } catch (e) {}
  }

  // ---------- maslahat ----------
  function hint() {
    if (busy || st.finished) return;
    st.hints++;
    var id = nextStepId();
    if (st.inTest) { say(U('hint_test'), ''); updateUI(); return; }
    if (st.wireStarted && !st.done.wire) {
      for (var i = 0; i < WIRES.length; i++) {
        if (!st.wires.some(function (w) { return w.idx === i; })) {
          say(U('hint_wire', { a: NN(WIRES[i][0]), b: NN(WIRES[i][1]) }), '');
          markers.forEach(function (m) { if (m.userData.node === WIRES[i][0] || m.userData.node === WIRES[i][1]) m.userData.flash = tNow + 3; });
          break;
        }
      }
      updateUI(); return;
    }
    var pend = null;
    Object.keys(M.parts).forEach(function (k) { if (st.placed[k]) M.parts[k].screws.forEach(function (s) { if (!s.done && !pend) pend = s; }); });
    if (pend) { say(U('hint_screw'), ''); focusPart(M.parts[pend.part]); pend.flash = tNow + 3; updateUI(); return; }
    say(U('hint_part', { n: PN(id) }), ''); flashIds = [id]; flashUntil = tNow + 4; trayRender(); updateUI();
    setTimeout(trayRender, 4100);
  }

  // ---------- thumbnail ----------
  function makeThumbs() {
    var tr, ts = new T.Scene(), tc = new T.PerspectiveCamera(30, 1, 0.1, 200);
    try { tr = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return; }
    tr.setSize(180, 180, false); tr.setPixelRatio(1);
    tr.outputEncoding = T.sRGBEncoding; tr.toneMapping = T.ACESFilmicToneMapping; tr.toneMappingExposure = 1.05;
    ts.environment = makeEnv(tr);
    var dl = new T.DirectionalLight(0xffffff, 1.0); dl.position.set(6, 10, 8); ts.add(dl);
    ts.add(new T.HemisphereLight(0xffffff, 0x445566, 0.55));
    ORDER.forEach(function (id) {
      var p = M.parts[id], c = p.group.clone(true), dead = [];
      c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.visible = true;
      c.traverse(function (o) { if (o !== c && (o.userData.picker || (o.userData.partId && o.userData.partId !== id))) dead.push(o); });
      dead.forEach(function (o) { if (o.parent) o.parent.remove(o); });
      ts.add(c); c.updateMatrixWorld(true);
      var bb = new T.Box3().setFromObject(c), ctr = new V3(), sz = new V3(); bb.getCenter(ctr); bb.getSize(sz);
      var rad = sz.length() / 2, dist = rad / Math.sin(tc.fov * Math.PI / 360) * 1.08;
      var dir = new V3(0.75, 0.8, 1.15).normalize();
      tc.position.copy(ctr).addScaledVector(dir, dist); tc.lookAt(ctr); tc.updateProjectionMatrix();
      tr.setClearColor(0x000000, 0); tr.render(ts, tc);
      thumbs[id] = tr.domElement.toDataURL('image/png');
      ts.remove(c);
    });
    tr.dispose();
  }

  // ---------- UI ----------
  function curStepIdx() { return STEP_IDS.indexOf(st.inTest ? 'test' : nextStepId()); }
  function updateUI() {
    var id = st.inTest ? 'test' : (pendingQuiz || nextStepId()), S = L().steps[id], idx = STEP_IDS.indexOf(id);
    $('c-step').textContent = U('step') + ' ' + (idx + 1) + ' ' + U('of') + ' ' + STEP_IDS.length;
    $('c-title').textContent = S.title; $('c-do').textContent = S.doo; $('c-why').textContent = S.why;
    var cnt = ORDER.filter(function (k) { return st.done[k]; }).length + (st.done.wire ? 1 : 0) + (st.finished ? 1 : 0);
    $('progbar').style.width = Math.round(cnt / STEP_IDS.length * 100) + '%';
    $('placeBtn').style.display = st.sel && !busy ? '' : 'none';
    $('placeBtn').textContent = U('place');
    $('dock-tray').style.display = st.inTest ? 'none' : '';
    $('dock-test').style.display = st.inTest ? '' : 'none';
    if (st.inTest) {
      $('t-task').textContent = U('task') + ': ' + U('task_set', { u: st.target });
      $('t-note').textContent = U('test_note'); $('lev-l').textContent = U('lever'); $('volt-l').textContent = U('volt');
      $('checkBtn').textContent = U('check'); updateTestUI();
    }
  }
  function applyLang() {
    document.documentElement.lang = lang;
    $('t-title').textContent = U('title'); $('t-back').textContent = U('back'); $('hintBtn').textContent = '? ' + U('hint');
    $('t-parts').textContent = U('parts'); $('resetBtn').textContent = U('reset');
    $('againBtn').textContent = U('again'); $('toolsBtn').textContent = U('tools');
    var bs = $('langSeg').children; for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', bs[i].getAttribute('data-l') === lang ? 'true' : 'false');
    document.title = U('title') + ' | EnergyVibe';
    trayRender(); updateUI();
    if (quizId) showQuiz(quizId);
    if (st.finished) finish();
  }

  // ---------- kiritish ----------
  var ptrs = {}, dragMoved = 0, pinch0 = 0;
  function onDown(e) {
    renderer.domElement.setPointerCapture && renderer.domElement.setPointerCapture(e.pointerId);
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (Object.keys(ptrs).length === 1) dragMoved = 0;
    if (Object.keys(ptrs).length === 2) { var k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
  }
  function onMove(e) {
    var p = ptrs[e.pointerId];
    // tugma qo‘yib yuborilgani "yo‘qolgan" bo‘lsa (oyna tashqarisida qo‘yib yuborish va h.k.) — sudrashni to‘xtatamiz
    if (p && e.pointerType === 'mouse' && e.buttons === 0) { delete ptrs[e.pointerId]; p = null; }
    if (!p) { hover(e); return; }
    var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    var n = Object.keys(ptrs).length;
    if (n === 1) {
      dragMoved += Math.abs(dx) + Math.abs(dy);
      orb.th -= dx * 0.008; orb.ph = Math.max(0.12, Math.min(1.5, orb.ph - dy * 0.008));
    } else if (n === 2) {
      var k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0) orb.r = Math.max(10, Math.min(70, orb.r * pinch0 / d)); pinch0 = d; dragMoved = 99;
    }
  }
  function onUp(e) {
    var had = ptrs[e.pointerId]; delete ptrs[e.pointerId];
    if (had && dragMoved < 7 && Object.keys(ptrs).length === 0) onClick(e);
    pinch0 = 0;
  }
  function onClick(e) {
    if (busy || st.finished || quizId) return;
    if (st.wireStarted && !st.done.wire) {
      var hn = pick(e, markers.filter(function (m) { return m.visible; }));
      if (hn) { nodeClick(hn.object.userData.node); return; }
      var hw = pick(e, wireObjs); if (hw) { removeWire(hw.object); return; }
      return;
    }
    var sp = []; Object.keys(M.parts).forEach(function (k) { if (st.placed[k]) M.parts[k].screws.forEach(function (s) { if (!s.done) sp.push(s.picker); }); });
    var h = sp.length ? pick(e, sp) : null;
    if (h) { var s = null; Object.keys(M.parts).forEach(function (k) { M.parts[k].screws.forEach(function (x) { if (x.picker === h.object) s = x; }); }); if (s) { driveScrew(s); return; } }
    if (st.sel) { var g = pick(e, ghostMeshes(M.parts[st.sel])); if (g) placeSelected(); }
  }
  function hover(e) {
    if (e.pointerType === 'touch' || busy) return;
    var tip = $('tip'), objs = [];
    if (st.wireStarted && !st.done.wire) {
      var hn = pick(e, markers.filter(function (m) { return m.visible; }));
      if (hn) { tip.textContent = NN(hn.object.userData.node); show(e); return; }
    } else {
      Object.keys(M.parts).forEach(function (k) { if (st.placed[k]) walkOwn(M.parts[k], function (m) { if (!m.userData.picker) { m.userData.pid = k; objs.push(m); } }); });
      var h = objs.length ? pick(e, objs) : null;
      if (h) { tip.textContent = PN(h.object.userData.pid); show(e); return; }
    }
    tip.style.display = 'none';
    function show(ev) { var r = $('stage').getBoundingClientRect(); tip.style.display = 'block'; tip.style.left = (ev.clientX - r.left + 14) + 'px'; tip.style.top = (ev.clientY - r.top + 14) + 'px'; }
  }

  // ---------- hajm ----------
  function resize() {
    var w = $('stage').clientWidth, h = $('stage').clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    if (!st.touched) orb.r = homeR();
  }

  // ---------- sikl ----------
  var last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - last) / 1000); last = now; tNow += dt;
    stepTweens(dt);
    if (st.sel && !st.placed[st.sel]) ghostMat.opacity = 0.3 + 0.15 * Math.sin(tNow * 4);
    rings.forEach(function (s) {
      if (s.ring.visible) { var k = 1 + 0.18 * Math.sin(tNow * 5 + (s.flash > tNow ? 2 : 0)); s.ring.scale.setScalar(s.flash > tNow ? k * 1.4 : k); }
    });
    markers.forEach(function (m) { if (m.visible) { var f = m.userData.flash > tNow; m.scale.setScalar(f ? 1.7 + 0.5 * Math.sin(tNow * 10) : 1); } });
    if (Math.abs(armP - armTarget) > 0.001) { armP += (armTarget - armP) * Math.min(1, dt * 22); M.setArmature(armP); }
    applyCam(); renderer.render(scene, cam);
  }

  // ---------- boshlash ----------
  function init() {
    var cv = document.createElement('canvas'); $('stage').insertBefore(cv, $('stage').firstChild);
    try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); }
    catch (e) { cv.remove(); $('stage').insertAdjacentHTML('afterbegin', '<p class="nogl">' + U('nogl') + '</p>'); return; }
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); scene.background = new T.Color(0x10161b);
    cam = new T.PerspectiveCamera(38, 1, 0.5, 300);
    scene.environment = makeEnv(renderer);
    var dl = new T.DirectionalLight(0xffffff, 0.95); dl.position.set(12, 28, 18); dl.castShadow = true;
    dl.shadow.mapSize.set(2048, 2048); var sc = dl.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 5; sc.far = 80; dl.shadow.bias = -0.0006; dl.shadow.normalBias = 0.02;
    scene.add(dl); scene.add(new T.HemisphereLight(0xcfe3ff, 0x2a2f33, 0.22));
    var table = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ map: matTex(), roughness: 0.95, envMapIntensity: 0.22 }));
    table.rotation.x = -Math.PI / 2; table.position.y = -1.72; table.receiveShadow = true; scene.add(table);
    ghostMat = new T.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.35, depthWrite: false });
    M = R.buildModel(); scene.add(M.root);
    Object.keys(M.parts).forEach(function (k) { var g = M.parts[k].group; if (!g.parent) M.root.add(g); });
    tool = makeTool(); scene.add(tool);
    addRings(); addMarkers();
    makeThumbs();
    // tugmalar
    $('placeBtn').addEventListener('click', placeSelected);
    $('hintBtn').addEventListener('click', hint);
    $('homeBtn').addEventListener('click', function () { orb.th = 0.5; orb.ph = 1.0; focusOn(new V3(0.5, 4.2, 0.5), homeR()); });
    $('resetBtn').addEventListener('click', function () { location.reload(); });
    $('againBtn').addEventListener('click', function () { location.reload(); });
    $('toolsBtn').addEventListener('click', function () { location.href = '/#tools'; });
    $('card').addEventListener('click', function () { $('card').classList.toggle('open'); });
    $('langSeg').addEventListener('click', function (e) {
      var l = e.target.getAttribute && e.target.getAttribute('data-l'); if (!l) return;
      lang = l; try { localStorage.setItem('energyvibe-lang', l); } catch (x) {} applyLang();
      if (lastSay && !st.finished) say(U('pick'), '');
    });
    $('lev').addEventListener('input', function () { st.s = +this.value; M.setLever(st.s); st.lastPick = null; st.lastDrop = null; evalRelay(); });
    $('volt').addEventListener('input', function () { st.volt = +this.value; evalRelay(); });
    $('checkBtn').addEventListener('click', checkTest);
    var el = renderer.domElement;
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', function (e) { delete ptrs[e.pointerId]; });
    el.addEventListener('lostpointercapture', function (e) { setTimeout(function () { delete ptrs[e.pointerId]; }, 0); });
    el.addEventListener('pointerleave', function () { $('tip').style.display = 'none'; });
    el.addEventListener('wheel', function (e) { e.preventDefault(); st.touched = true; orb.r = Math.max(10, Math.min(70, orb.r * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
    ['pointerdown', 'wheel'].forEach(function (n) { el.addEventListener(n, function () { st.touched = true; }); });
    window.addEventListener('resize', resize);
    resize(); orb.r = homeR(); applyLang(); say(U('pick'), '');
    $('loading').style.display = 'none';
    requestAnimationFrame(loop);
    // test uchun ochiq API
    R.app = {
      st: st, model: M, selectPart: selectPart, placeSelected: placeSelected, driveScrew: driveScrew, nodeClick: nodeClick,
      project: project, cam: function () { return cam; }, closeQuiz: closeQuiz, checkTest: checkTest, target: function () { return st.target; },
      busy: function () { return busy; }, setFast: function (b) { fast = !!b; }, orbit: orb, applyCam: applyCam, setLang: function (l) { lang = l; applyLang(); }, wires: WIRES, answer: ANS, hint: hint
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
