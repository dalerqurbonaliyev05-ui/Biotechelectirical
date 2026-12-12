/* РН-54/320 kuchlanish relesining 3D modeli (three.js r128, klassik skript).
   1 birlik = 1 sm. Y — yuqoriga, asos usti y = 0. Old tomon = +Z.
   Model fotosuratlardan olingan uslubiy nusxa: detallar o‘z joyida, lekin CAD aniqligida emas. */
(function () {
  'use strict';
  var T = THREE;
  var R = (window.RELE = window.RELE || {});

  // ---------- geometriya geometrik o‘zgarmaslari ----------
  var AX = { x: 4.6, y: 8.2 };          // yakor / richag / prujina o‘qi (o‘q Z bo‘ylab)
  var SC = { r: 3.0, a0: -55, a1: 55, z0: -2.2, z1: 1.6 }; // shkala plastinasi
  var LEVER_Z = 2.0;
  var ARM_REST = -0.06;                  // yakorning dam olish burchagi (rad)
  var S_MIN = 40, S_MAX = 160;           // shkala bo‘linmalari
  var DEG = Math.PI / 180;

  function sToDeg(s) { return -50 + (s - S_MIN) / (S_MAX - S_MIN) * 100; } // vertikaldan soat yo‘nalishida
  function degToS(d) { return S_MIN + (d + 50) / 100 * (S_MAX - S_MIN); }

  // ---------- materiallar ----------
  function mat(color, rough, metal, extra) {
    var m = new T.MeshStandardMaterial({ color: color, roughness: rough, metalness: metal || 0 });
    if (extra) for (var k in extra) m[k] = extra[k];
    return m;
  }
  var M = {
    bakelite: mat(0x15171b, 0.42, 0.0),
    alu: mat(0x8d949b, 0.5, 0.5),
    core: mat(0xb7bcc2, 0.35, 0.8),
    steel: mat(0x3a4047, 0.4, 0.75),
    zinc: mat(0xd2d6d9, 0.3, 0.85),
    brass: mat(0xc9a24a, 0.28, 0.9),
    copper: mat(0xb8733a, 0.32, 0.9),
    tin: mat(0xe3e6e8, 0.22, 0.95),
    textolite: mat(0x6a3a22, 0.55, 0.0),
    insulator: mat(0xb8d2ae, 0.5, 0.0),
    flange: mat(0xeceae0, 0.55, 0.0),
    winding: mat(0x4a2a18, 0.8, 0.0),
    glass: mat(0x9a6a2e, 0.62, 0.0),
    red: mat(0xb3202f, 0.4, 0.2),
    pointer: mat(0xd0123c, 0.45, 0.0),
    wire: mat(0x101317, 0.5, 0.0),
    diode: mat(0x15171a, 0.45, 0.1),
    ceramic: mat(0xa9cbb2, 0.55, 0.0),
    dark: mat(0x050506, 0.9, 0.0)
  };

  // ---------- yordamchi funksiyalar ----------
  function shadows(o) { o.castShadow = true; o.receiveShadow = true; return o; }
  function box(w, h, d, m, x, y, z) {
    var o = shadows(new T.Mesh(new T.BoxGeometry(w, h, d), m));
    o.position.set(x || 0, y || 0, z || 0);
    return o;
  }
  function cyl(rt, rb, h, m, seg, x, y, z) {
    var o = shadows(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 24), m));
    o.position.set(x || 0, y || 0, z || 0);
    return o;
  }
  function cylZ(r, len, m, x, y, z, seg) { // Z o‘qi bo‘ylab silindr
    var o = cyl(r, r, len, m, seg || 24, x, y, z);
    o.rotation.x = Math.PI / 2;
    return o;
  }
  function cylX(r, len, m, x, y, z, seg) {
    var o = cyl(r, r, len, m, seg || 20, x, y, z);
    o.rotation.z = Math.PI / 2;
    return o;
  }
  function rrShape(w, h, r) {
    var s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }
  // balandligi Y bo‘ylab, y = 0..h oralig‘ida yumaloq burchakli prizma (XZ kesim)
  function roundBoxGeo(w, d, h, r, bevel) {
    var g = new T.ExtrudeGeometry(rrShape(w, d, r), { depth: h - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, bevel, 0);
    return g;
  }
  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    return t;
  }
  var FONT = '"IBM Plex Sans Condensed","Arial Narrow",Arial,sans-serif';

  // ---------- vint / gayka ----------
  var LOOSE = 0.55;
  var screwMats = { zinc: M.zinc, brass: M.brass, red: M.red };
  var Yaxis = new T.Vector3(0, 1, 0);
  var qSpin = new T.Quaternion();

  function makeScrew(id, kind, pos, axis) {
    var g = new T.Group();
    g.userData.screw = true;
    var head, hm = screwMats[kind] || M.zinc;
    if (kind === 'nut') {
      var washer = cyl(0.85, 0.85, 0.08, M.zinc, 28, 0, 0.04, 0);
      var nut = cyl(0.58, 0.58, 0.5, M.zinc, 6, 0, 0.33, 0);
      g.add(washer, nut);
      var thread = cyl(0.2, 0.2, 0.7, M.zinc, 12, 0, -0.35, 0); g.add(thread);
    } else {
      head = cyl(0.4, 0.36, 0.24, hm, 24, 0, 0.12, 0);
      var slot = box(0.62, 0.07, 0.1, M.dark, 0, 0.235, 0);
      var shaft = cyl(0.16, 0.16, 1.0, M.zinc, 12, 0, -0.5, 0);
      g.add(head, slot, shaft);
    }
    var ax = axis.clone().normalize();
    var base = new T.Quaternion().setFromUnitVectors(Yaxis, ax);
    var picker = new T.Mesh(new T.SphereGeometry(0.95, 10, 8), new T.MeshBasicMaterial({ visible: false }));
    picker.userData.picker = true;
    picker.position.y = 0.2;
    g.add(picker);
    var s = {
      id: id, kind: kind, group: g, pos: pos.clone(), axis: ax, picker: picker,
      done: false, base: base,
      setProgress: function (k) {
        g.position.copy(s.pos).addScaledVector(ax, LOOSE * (1 - k));
        qSpin.setFromAxisAngle(Yaxis, k * Math.PI * 6 + 0.7);
        g.quaternion.copy(base).multiply(qSpin);
      }
    };
    s.setProgress(0);
    return s;
  }

  // ---------- asosiy qurilish ----------
  R.buildModel = function () {
    var root = new T.Group();
    var parts = {}, nodes = {};
    var V = function (x, y, z) { return new T.Vector3(x, y, z); };

    function addPart(id, group, opts) {
      group.userData.partId = id;
      group.visible = false;
      var p = { id: id, group: group, screws: [], approach: opts.approach, pos0: group.position.clone(), needs: opts.needs || [] };
      parts[id] = p;
      return p;
    }
    function addScrew(part, id, kind, pos, axis) {
      var s = makeScrew(id, kind, pos, axis);
      part.group.add(s.group);
      s.part = part.id;
      part.screws.push(s);
      return s;
    }
    function node(id, pos) { nodes[id] = { id: id, pos: pos.clone() }; }

    // ===== 1. ASOS =====
    (function () {
      var g = new T.Group();
      var body = shadows(new T.Mesh(roundBoxGeo(15, 10, 1.4, 0.9, 0.1), M.bakelite));
      body.position.y = -1.4; g.add(body);
      // old tomondagi klemma maydoni
      var pad = box(12.6, 0.5, 2.4, M.bakelite, 0, 0.25, 3.9); g.add(pad);
      for (var i = -3; i <= 3; i++) g.add(box(0.12, 0.62, 2.4, M.dark, i * 2 + 0, 0.31, 3.9));
      // 6 ta klemma o‘rni: x = -5,-3 bo‘sh teshik; -1,1,3,5 vint
      [-5, -3, -1, 1, 3, 5].forEach(function (x, i) {
        if (i < 2) {
          g.add(cyl(0.5, 0.5, 0.06, M.dark, 20, x, 0.52, 3.9));
        } else {
          g.add(cyl(0.72, 0.72, 0.1, M.zinc, 24, x, 0.55, 3.9));
          g.add(cyl(0.5, 0.46, 0.34, M.zinc, 24, x, 0.77, 3.9));
          g.add(box(0.8, 0.07, 0.12, M.dark, x, 0.95, 3.9));
        }
      });
      // burchak mahkamlash qavslari
      [-1, 1].forEach(function (sg) {
        var br = new T.Group();
        br.add(box(1.3, 0.2, 2.2, M.zinc, 0, 0.1, 0));
        br.add(box(0.2, 1.7, 2.2, M.zinc, -sg * 0.55, 0.85, 0));
        br.add(cylX(0.35, 0.28, M.dark, 0, 0.21, 0));
        br.position.set(sg * 7.0, 0, 3.9);
        // qavs asos burchagi yonida
        br.rotation.y = 0;
        g.add(br);
      });
      // asos ostidagi 4 ta tayanch
      [[-6, -3.6], [6, -3.6], [-6, 3.6], [6, 3.6]].forEach(function (p) { g.add(cyl(0.6, 0.6, 0.3, M.dark, 16, p[0], -1.55, p[1])); });
      addPart('base', g, { approach: V(0, 9, 0), needs: [] });
    })();

    // ===== 2. KARKAS =====
    (function () {
      var g = new T.Group();
      // pastki plita
      g.add(box(12, 1.2, 5.1, M.alu, 0, 0.6, -0.05));
      // o‘zaklar (po‘lat)
      [-2.9, 2.9].forEach(function (x) {
        g.add(box(1.9, 6.75, 1.9, M.core, x, 4.575, 0));
      });
      // orqa devor (yelkali kesim, Z bo‘ylab ekstruziya)
      var s = new T.Shape();
      s.moveTo(-6.2, 0); s.lineTo(7.6, 0); s.lineTo(7.6, 9.4); s.lineTo(7.0, 10.0); s.lineTo(-5.6, 10.0); s.lineTo(-6.2, 9.4); s.lineTo(-6.2, 0);
      var wallGeo = new T.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
      var wall = shadows(new T.Mesh(wallGeo, M.alu)); wall.position.set(0, 0, -3.4); g.add(wall);
      // o‘q bukson halqasi
      g.add(cylZ(1.05, 0.4, M.alu, AX.x, AX.y, -2.4));
      // shkala uchun ikkita quloq
      [SC.a0, SC.a1].forEach(function (a) {
        var ar = a * DEG, lx = AX.x + (SC.r - 0.25) * Math.sin(ar), ly = AX.y + (SC.r - 0.25) * Math.cos(ar);
        g.add(box(0.8, 0.8, 1.0, M.alu, lx, ly - 0.1, -2.1));
      });
      // old tayanchlar (plata uchun)
      [-5.2, 5.2].forEach(function (x) { g.add(box(1.0, 4.0, 0.7, M.alu, x, 3.2, 1.9)); });
      var p = addPart('frame', g, { approach: V(0, 9, 0), needs: ['base'] });
      addScrew(p, 'f1', 'zinc', V(-5.4, 1.2, -1.6), V(0, 1, 0));
      addScrew(p, 'f2', 'zinc', V(5.4, 1.2, -1.6), V(0, 1, 0));
    })();

    // ===== 3. G‘ALTAKLAR =====
    function labelTex() {
      return canvasTex(256, 512, function (c, w, h) {
        c.fillStyle = '#e4d9c2'; c.fillRect(0, 0, w, h);
        c.save(); c.translate(w / 2, h / 2); c.rotate(-Math.PI / 2);
        c.fillStyle = '#1b1b1b'; c.textAlign = 'center'; c.font = 'bold 40px ' + FONT;
        c.fillText('521.331-04', 0, -62);
        c.font = '600 36px ' + FONT; c.fillText('~ 220 V  50 Hz', 0, -14);
        c.fillText('14000 витк.', 0, 34);
        c.fillText('ПЭТВ-2-0,09', 0, 82);
        c.restore();
      });
    }
    var lblTex = labelTex();
    function makeCoil(x, id) {
      var g = new T.Group();
      var wind = shadows(new T.Mesh(roundBoxGeo(3.0, 3.0, 5.7, 0.35, 0.08), M.winding)); wind.position.set(x, 1.5, 0); g.add(wind);
      g.add(box(3.5, 0.25, 3.5, M.flange, x, 1.425, 0));
      g.add(box(3.5, 0.25, 3.5, M.flange, x, 7.325, 0));
      var lbl = new T.Mesh(new T.PlaneGeometry(1.9, 3.3), new T.MeshStandardMaterial({ map: lblTex, roughness: 0.8 }));
      lbl.position.set(x, 4.35, 1.52); lbl.receiveShadow = true; g.add(lbl);
      // chiqish kolodkalari (yuqori old burchaklar)
      [-1.1, 1.1].forEach(function (dx) {
        g.add(box(0.55, 0.32, 0.5, M.flange, x + dx, 7.62, 1.15));
        g.add(cyl(0.12, 0.12, 0.3, M.tin, 10, x + dx, 7.9, 1.15));
      });
      return addPart(id, g, { approach: V(0, 10, 0), needs: ['frame'] });
    }
    makeCoil(-2.9, 'coilL');
    makeCoil(2.9, 'coilR');
    node('coilL.a', V(-4.0, 7.95, 1.15)); node('coilL.b', V(-1.8, 7.95, 1.15));
    node('coilR.a', V(1.8, 7.95, 1.15)); node('coilR.b', V(4.0, 7.95, 1.15));

    // ===== qisqich plankasi =====
    (function () {
      var g = new T.Group();
      g.add(box(10.4, 0.35, 1.0, M.bakelite, 0, 7.625, -1.5));
      var p = addPart('clamp', g, { approach: V(0, 8, 0), needs: ['coilL', 'coilR'] });
      addScrew(p, 'c1', 'red', V(-2.9, 7.8, -1.5), V(0, 1, 0));
      addScrew(p, 'c2', 'red', V(2.9, 7.8, -1.5), V(0, 1, 0));
    })();

    // ===== 4. YAKOR (pivot = o‘q) =====
    var arm;
    (function () {
      var g = new T.Group();
      g.position.set(AX.x, AX.y, 0);
      g.rotation.z = ARM_REST;
      g.add(box(10.6, 0.5, 3.0, M.steel, -4.7, 0, 0));       // x: -10.0 .. 0.6 (lokal)
      g.add(box(0.9, 0.9, 3.0, M.steel, -0.2, 0, 0));
      g.add(cylZ(0.75, 3.0, M.alu, 0, 0, 0, 28));            // gupchak
      g.add(cylZ(0.3, 5.0, M.zinc, 0, 0, -0.1, 16));         // o‘q: z -2.6 .. 2.4
      g.add(box(1.1, 0.2, 2.0, M.dark, -9.3, -0.1, 0));      // chap uchidagi izolyatsiya qoplamasi
      var p = addPart('armature', g, { approach: V(0, 0, 7), needs: ['frame'] });
      addScrew(p, 'a1', 'zinc', V(0, 0.76, 0), V(0, 1, 0));
      arm = g;
    })();

    // ===== 5. SPIRAL PRUJINA =====
    var spring;
    function spiralCurve(twist) {
      var pts = [], n = 220, turns = 5;
      for (var i = 0; i <= n; i++) {
        var t = i / n, th = t * turns * Math.PI * 2, r = 0.42 + (1.55 - 0.42) * t, a = th + twist * t;
        pts.push(new T.Vector3(r * Math.cos(a), r * Math.sin(a), 0));
      }
      return new T.CatmullRomCurve3(pts);
    }
    (function () {
      var g = new T.Group();
      g.position.set(AX.x, AX.y, 1.85);
      g.add(cylZ(0.5, 0.2, M.brass, 0, 0, 0.02, 20));
      var p = addPart('spring', g, { approach: V(0, 0, 6), needs: ['armature'] });
      spring = p;
    })();
    var spiralMesh = null;
    function updateSpring(twistRad) {
      var g = spring.group;
      if (spiralMesh) { g.remove(spiralMesh); spiralMesh.geometry.dispose(); }
      spiralMesh = shadows(new T.Mesh(new T.TubeGeometry(spiralCurve(twistRad), 300, 0.05, 5, false), M.copper));
      g.add(spiralMesh);
    }
    updateSpring(0);

    // ===== 6. ROSTLASH RICHAGI =====
    var lever;
    (function () {
      var g = new T.Group();
      g.position.set(AX.x, AX.y, LEVER_Z);
      g.add(cylZ(0.8, 0.14, M.zinc, 0, 0, 0, 28));
      g.add(box(0.55, 2.7, 0.12, M.zinc, 0, 1.95, 0));
      // qizil ko‘rsatkich (uchburchak, shkala tomonga egilgan)
      var sh = new T.Shape(); sh.moveTo(-0.38, 0); sh.lineTo(0.38, 0); sh.lineTo(0, 0.95); sh.lineTo(-0.38, 0);
      var arrow = shadows(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }), M.pointer));
      arrow.position.set(0, 2.9, -0.05); g.add(arrow);
      g.add(box(0.55, 0.12, 0.55, M.pointer, 0, 3.08, -0.3));
      var p = addPart('lever', g, { approach: V(0, 0, 6), needs: ['spring'] });
      addScrew(p, 'n1', 'nut', V(0, 0, 0.08), V(0, 0, 1));
      lever = g;
    })();

    // ===== 7. QO‘ZG‘ALMAS KONTAKTLAR =====
    (function () {
      var g = new T.Group();
      g.add(box(3.4, 1.4, 1.0, M.textolite, -4.8, 8.9, -2.1));
      [-5.4, -4.2].forEach(function (x) {
        g.add(box(0.7, 0.08, 2.3, M.copper, x, 8.92, -0.55));
        g.add(cyl(0.22, 0.22, 0.1, M.tin, 20, x, 8.97, 0.35));
        g.add(box(0.5, 0.3, 0.5, M.tin, x, 9.45, -2.1)); // sim lugi
      });
      var p = addPart('contacts', g, { approach: V(0, 0, 7), needs: ['frame'] });
      addScrew(p, 'k1', 'zinc', V(-5.9, 8.9, -1.6), V(0, 0, 1));
      addScrew(p, 'k2', 'zinc', V(-3.7, 8.9, -1.6), V(0, 0, 1));
    })();
    node('kA', V(-5.4, 9.75, -2.1)); node('kB', V(-4.2, 9.75, -2.1));

    // ===== 8. KONTAKT KO‘PRIGI (yakorning bolasi) =====
    (function () {
      var g = new T.Group();
      var lx = -4.8 - AX.x;
      g.add(box(0.6, 0.55, 0.6, M.insulator, lx, 0.525, 0.95));
      g.add(box(1.9, 0.22, 1.2, M.brass, lx, 0.91, 0.45));
      arm.add(g);
      var p = addPart('bridge', g, { approach: V(0, 5, 0), needs: ['armature', 'contacts'] });
      addScrew(p, 'b1', 'brass', V(lx, 1.02, 0.85), V(0, 1, 0));
    })();

    // ===== 9. SHKALA =====
    (function () {
      var g = new T.Group();
      var W = 2304, H = 1520;
      var tex = canvasTex(W, H, function (c, w, h) {
        c.fillStyle = '#d7dadc'; c.fillRect(0, 0, w, h);
        var span = SC.a1 - SC.a0, ux = function (a) { return (a - SC.a0) / span * w; };
        var degS = function (s) { return sToDeg(s); };
        c.fillStyle = '#101214'; c.strokeStyle = '#101214'; c.textAlign = 'center';
        var yBase = h * 0.80;
        for (var s = S_MIN; s <= S_MAX; s += 5) {
          var x = ux(degS(s)), big = s % 20 === 0;
          c.lineWidth = big ? 7 : 4;
          c.beginPath(); c.moveTo(x, yBase - (big ? 70 : 42)); c.lineTo(x, yBase); c.stroke();
          if (big) { c.font = 'bold 82px ' + FONT; c.fillText(String(s), x, yBase + 92); }
        }
        c.font = 'bold 70px ' + FONT; c.textAlign = 'left';
        c.fillText('×1', ux(degS(S_MIN)) - 20, yBase - 110);
        c.textAlign = 'right';
        c.fillText('×2', ux(degS(S_MAX)) + 20, yBase - 110);
        c.textAlign = 'center';
        c.font = 'bold 118px ' + FONT; c.fillText('РН-54/320   УХЛ4', w / 2, h * 0.27);
        c.font = '600 92px ' + FONT; c.fillText('Uн 200; 400 V   50 Hz', w / 2, h * 0.47);
      });
      var nA = 72, pos = [], uv = [], idx = [];
      for (var i = 0; i <= nA; i++) {
        var u = i / nA, a = (SC.a0 + u * (SC.a1 - SC.a0)) * DEG;
        [SC.z1, SC.z0].forEach(function (z, j) {
          var v = j === 0 ? 0 : 1;
          pos.push(AX.x + SC.r * Math.sin(a), AX.y + SC.r * Math.cos(a), z);
          uv.push(u, v);
        });
      }
      for (var k = 0; k < nA; k++) { var b = k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      function geo(rev) {
        var gg = new T.BufferGeometry();
        gg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        gg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        gg.setIndex(rev ? idx.slice().reverse() : idx);
        gg.computeVertexNormals();
        return gg;
      }
      var outer = shadows(new T.Mesh(geo(true), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.5, side: T.DoubleSide })));
      g.add(outer);
      // qalinlik chetlari
      [[SC.z1], [SC.z0]].forEach(function (zz) {
        var pts = [];
        for (var i2 = 0; i2 <= nA; i2++) { var a2 = (SC.a0 + i2 / nA * (SC.a1 - SC.a0)) * DEG; pts.push(new T.Vector3(AX.x + SC.r * Math.sin(a2), AX.y + SC.r * Math.cos(a2), zz[0])); }
        var tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 72, 0.05, 4, false), M.zinc); g.add(tube);
      });
      var p = addPart('scale', g, { approach: V(0, 8, 0), needs: ['lever'] });
      [SC.a0, SC.a1].forEach(function (a, i) {
        var ar = a * DEG, dir = V(Math.sin(ar), Math.cos(ar), 0);
        addScrew(p, 's' + (i + 1), 'zinc', V(AX.x + (SC.r + 0.02) * Math.sin(ar), AX.y + (SC.r + 0.02) * Math.cos(ar), -1.85), dir);
      });
    })();

    // ===== 10. PLATA (diod va rezistorlar) =====
    (function () {
      var g = new T.Group();
      var sh = rrShape(11, 5.3, 0.25);
      var hole = new T.Path(); hole.moveTo(-4.1, -1.2); hole.lineTo(4.1, -1.2); hole.lineTo(4.1, 1.9); hole.lineTo(-4.1, 1.9); hole.lineTo(-4.1, -1.2);
      sh.holes.push(hole);
      var plate = shadows(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false }), M.glass));
      plate.position.set(0, 4.35, 2.3); g.add(plate);
      // diodlar (oynada ko‘rinadi, plata orqasida)
      [-3, 0, 3].forEach(function (x, i) {
        var d = new T.Group();
        d.add(cyl(0.17, 0.17, 1.4, M.diode, 14, 0, 0, 0));
        d.add(cyl(0.18, 0.18, 0.2, M.tin, 14, 0, 0.5, 0));
        d.add(cyl(0.025, 0.025, 3.2, M.tin, 6, 0, 0, 0));
        d.position.set(x, 5.2, 2.02); g.add(d);
      });
      // rezistorlar (old tomonda, pastda)
      [[1.8, 0.0], [2.65, 0.0]].forEach(function (p, i) {
        var rg = new T.Group();
        rg.add(cylX(0.34, 3.0, M.ceramic, 0, 0, 0, 20));
        var cols = [0xc01818, 0xc01818, 0xe07818, 0xf0d020];
        cols.forEach(function (c, k) { rg.add(cylX(0.355, 0.12, new T.MeshStandardMaterial({ color: c, roughness: 0.5 }), -1.0 + k * 0.5, 0, 0, 20)); });
        rg.position.set(0.6, p[0] + 0.0, 2.82); g.add(rg);
      });
      // lehim lugi (kirish / chiqish) — yuqori chet
      [-3.4, 3.4].forEach(function (x) { g.add(box(0.7, 0.35, 0.5, M.tin, x, 7.05, 2.42)); });
      var p = addPart('board', g, { approach: V(0, 0, 8), needs: ['frame'] });
      addScrew(p, 'p1', 'zinc', V(-5.2, 3.4, 2.55), V(0, 0, 1));
      addScrew(p, 'p2', 'zinc', V(5.2, 3.4, 2.55), V(0, 0, 1));
    })();
    node('boardIn', V(-3.4, 7.3, 2.45)); node('boardOut', V(3.4, 7.3, 2.45));

    // ===== klemmalar =====
    node('T1', V(-1, 1.15, 3.9)); node('T2', V(1, 1.15, 3.9)); node('T3', V(3, 1.15, 3.9)); node('T4', V(5, 1.15, 3.9));

    // ---------- mexanika ----------
    function setLever(s) {
      s = Math.max(S_MIN, Math.min(S_MAX, s));
      var deg = sToDeg(s);
      lever.rotation.z = -deg * DEG;
      updateSpring(deg * DEG * 0.9);
      return s;
    }
    function setArmature(p) { arm.rotation.z = ARM_REST * (1 - p); }

    return {
      root: root, parts: parts, nodes: nodes,
      setLever: setLever, setArmature: setArmature,
      sToDeg: sToDeg, degToS: degToS,
      lever: lever, arm: arm,
      pivot: V(AX.x, AX.y, LEVER_Z), leverZ: LEVER_Z,
      S_MIN: S_MIN, S_MAX: S_MAX
    };
  };
})();
