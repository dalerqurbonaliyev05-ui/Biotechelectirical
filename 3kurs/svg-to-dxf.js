/*
 * svg-to-dxf.js — sxemalarning SVG satrini AutoCAD DXF (R12, AC1009) fayliga o'giradi.
 *
 * Nega DXF, DWG emas: DWG — Autodesk'ning yopiq formati, uni brauzerda (serversiz, statik saytda)
 * yozadigan ochiq kutubxona yo'q. DXF ni AutoCAD, nanoCAD, LibreCAD, Kompas to'g'ridan-to'g'ri ochadi;
 * AutoCAD da «Save As → DWG» bilan DWG qilib saqlash mumkin.
 *
 * Faqat schema-components.js yaratadigan elementlar qo'llab-quvvatlanadi:
 *   line, polyline, polygon, rect, circle, path (M, a — yoylar; q, t — kvadratik egri), text (rotate bilan).
 * Koordinatalar: 1 SVG birligi = 1 mm, Y o'qi teskari (DXF da yuqoriga).
 * Qatlamlar rang bo'yicha: ASOSIY, LINIYA (yashil), ZARYAD (ko'k), ISROF (qizil), IZOH (kulrang), MATN.
 * Kirill, yunon va boshqa ASCII bo'lmagan belgilar \U+XXXX ko'rinishida yoziladi (AutoCAD standarti),
 * shrift — Arial (TrueType), shuning uchun «П/СТ», «ТРДЦН», «Δ», «φ» to'g'ri ko'rinadi.
 *
 * Brauzerda `window.SvgToDxf`, Node'da `module.exports` orqali ishlaydi (testlar uchun).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SvgToDxf = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- qatlamlar (ACI ranglar)
  const LAYERS = [
    { name: '0', color: 7 },
    { name: 'ASOSIY', color: 7 },
    { name: 'LINIYA', color: 3 },
    { name: 'ZARYAD', color: 5 },
    { name: 'ISROF', color: 1 },
    { name: 'IZOH', color: 8 },
    { name: 'MATN', color: 7 },
    { name: 'MATN_LINIYA', color: 3 },
    { name: 'MATN_ZARYAD', color: 5 },
    { name: 'MATN_ISROF', color: 1 },
    { name: 'MATN_IZOH', color: 8 }
  ];
  const COLOR_LAYER = { '#1a7f37': 'LINIYA', '#1f5fbf': 'ZARYAD', '#8a1c1c': 'ISROF', '#555555': 'IZOH' };
  const layerOf = (color) => COLOR_LAYER[String(color || '').toLowerCase()] || 'ASOSIY';
  const textLayerOf = (color) => { const l = layerOf(color); return l === 'ASOSIY' ? 'MATN' : 'MATN_' + l; };

  // ---------------------------------------------------------------- yordamchilar
  const num = (v) => {
    const x = Math.round(Number(v) * 1000) / 1000;
    return (Object.is(x, -0) ? 0 : x).toString();
  };
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const unescapeXml = (s) => String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ENT[n]);
  /** DXF matni: ASCII bo'lmagan belgilar \U+XXXX; DXF uchun maxsus «^» va «\» ham qochiriladi */
  function dxfText(s) {
    let out = '';
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      if (ch === '\\') out += '\\\\';
      else if (c >= 32 && c < 127) out += ch;
      else if (c <= 0xffff) out += '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
      else out += '?';
    }
    return out;
  }
  function attrs(str) {
    const a = {};
    String(str).replace(/([\w:-]+)\s*=\s*"([^"]*)"/g, (_, k, v) => { a[k] = v; return ''; });
    return a;
  }
  const pts = (s) => {
    const n = String(s).trim().split(/[\s,]+/).map(Number);
    const out = [];
    for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
    return out;
  };

  // ---------------------------------------------------------------- SVG path → nuqtalar ro'yxatlari
  /** SVG endpoint-yoyini markaz ko'rinishiga o'tkazib, chiziqlarga bo'ladi (rx = ry, burilish 0 deb olinadi) */
  function arcPoints(x1, y1, rx, ry, phiDeg, large, sweep, x2, y2, seg) {
    if (rx === 0 || ry === 0) return [[x2, y2]];
    const phi = phiDeg * Math.PI / 180, cp = Math.cos(phi), sp = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    rx = Math.abs(rx); ry = Math.abs(ry);
    const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const num1 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    let co = Math.sqrt(Math.max(0, num1 / den));
    if (large === sweep) co = -co;
    const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => {
      const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      return a;
    };
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    else if (sweep && dt < 0) dt += 2 * Math.PI;
    const n = Math.max(4, Math.ceil(Math.abs(dt) / (Math.PI / (seg || 12))));
    const out = [];
    for (let i = 1; i <= n; i++) {
      const t = t1 + dt * i / n;
      const xx = rx * Math.cos(t), yy = ry * Math.sin(t);
      out.push([cp * xx - sp * yy + cx, sp * xx + cp * yy + cy]);
    }
    return out;
  }

  /** M/m, L/l, H/h, V/v, A/a, Q/q, T/t, Z/z buyruqlari → bir nechta siniq chiziq */
  function pathToPolylines(d) {
    const tokens = String(d).match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    const polys = [];
    let cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = null, lastQ = null, i = 0;
    const next = () => Number(tokens[i++]);
    const start = () => { cur = [[x, y]]; polys.push(cur); sx = x; sy = y; };
    while (i < tokens.length) {
      if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const C = cmd.toUpperCase();
      if (C === 'M') {
        const nx = next(), ny = next();
        x = rel ? x + nx : nx; y = rel ? y + ny : ny;
        start(); lastQ = null;
        cmd = rel ? 'l' : 'L';
      } else if (C === 'L') {
        const nx = next(), ny = next();
        x = rel ? x + nx : nx; y = rel ? y + ny : ny;
        if (!cur) start(); else cur.push([x, y]);
        lastQ = null;
      } else if (C === 'H') {
        const nx = next(); x = rel ? x + nx : nx; cur.push([x, y]); lastQ = null;
      } else if (C === 'V') {
        const ny = next(); y = rel ? y + ny : ny; cur.push([x, y]); lastQ = null;
      } else if (C === 'A') {
        const rx = next(), ry = next(), rot = next(), la = next(), sw = next();
        let nx = next(), ny = next();
        if (rel) { nx += x; ny += y; }
        if (!cur) start();
        cur.push(...arcPoints(x, y, rx, ry, rot, la ? 1 : 0, sw ? 1 : 0, nx, ny, 12));
        x = nx; y = ny; lastQ = null;
      } else if (C === 'Q' || C === 'T') {
        let qx, qy;
        if (C === 'Q') { qx = next(); qy = next(); if (rel) { qx += x; qy += y; } }
        else if (lastQ) { qx = 2 * x - lastQ[0]; qy = 2 * y - lastQ[1]; }
        else { qx = x; qy = y; }
        let nx = next(), ny = next();
        if (rel) { nx += x; ny += y; }
        if (!cur) start();
        const n = 12;
        for (let k = 1; k <= n; k++) {
          const t = k / n, u = 1 - t;
          cur.push([u * u * x + 2 * u * t * qx + t * t * nx, u * u * y + 2 * u * t * qy + t * t * ny]);
        }
        lastQ = [qx, qy]; x = nx; y = ny;
      } else if (C === 'Z') {
        if (cur) cur.push([sx, sy]);
        x = sx; y = sy; lastQ = null; cur = null;
      } else {
        // qo'llab-quvvatlanmaydigan buyruq (C, S) — sxemalarda ishlatilmaydi; xavfsiz to'xtaymiz
        break;
      }
    }
    return polys.filter((p) => p.length > 1);
  }

  // ---------------------------------------------------------------- DXF yozuvchi
  function convert(svg, opts = {}) {
    const vb = /viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)\s*"/.exec(svg);
    const H = vb ? Number(vb[4]) : 1000;
    const W = vb ? Number(vb[3]) : 1000;
    const k = opts.scale || 1;
    const X = (x) => num(x * k);
    const Y = (y) => num((H - y) * k);
    const E = [];
    const g = (code, val) => { E.push(String(code), String(val)); };

    const polyline = (points, layer, o = {}) => {
      if (points.length < 2) return;
      if (points.length === 2 && !o.width && !o.closed && !o.ltype) {
        g(0, 'LINE'); g(8, layer);
        g(10, X(points[0][0])); g(20, Y(points[0][1])); g(30, 0);
        g(11, X(points[1][0])); g(21, Y(points[1][1])); g(31, 0);
        return;
      }
      g(0, 'POLYLINE'); g(8, layer);
      if (o.ltype) g(6, o.ltype);
      g(66, 1); g(10, 0); g(20, 0); g(30, 0);
      g(70, o.closed ? 1 : 0);
      if (o.width) { g(40, num(o.width * k)); g(41, num(o.width * k)); }
      points.forEach(([px, py]) => { g(0, 'VERTEX'); g(8, layer); g(10, X(px)); g(20, Y(py)); g(30, 0); });
      g(0, 'SEQEND'); g(8, layer);
    };
    const wideOrNot = (a) => { const w = Number(a['stroke-width'] || 0); return w >= 3 ? w : 0; };
    const strokeOf = (a) => (a.stroke && a.stroke !== 'none' ? a.stroke : null);

    const re = /<(line|polyline|polygon|rect|circle|path|text)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;
    let m;
    while ((m = re.exec(svg))) {
      const tag = m[1], a = attrs(m[2]);
      if (tag === 'line') {
        const st = strokeOf(a);
        if (!st) continue;
        polyline([[+a.x1, +a.y1], [+a.x2, +a.y2]], layerOf(st), { width: wideOrNot(a) });
      } else if (tag === 'polyline') {
        const st = strokeOf(a);
        if (!st) continue;
        polyline(pts(a.points), layerOf(st), { width: wideOrNot(a), ltype: a['stroke-dasharray'] ? 'DASHED' : null });
      } else if (tag === 'polygon') {
        const p = pts(a.points);
        const color = a.fill && a.fill !== 'none' ? a.fill : a.stroke;
        if (p.length === 3 && a.fill && a.fill !== 'none') {
          // to'ldirilgan strelka uchi — SOLID (uchburchak: 3- va 4-nuqta bir xil)
          const layer = layerOf(color);
          g(0, 'SOLID'); g(8, layer);
          g(10, X(p[0][0])); g(20, Y(p[0][1])); g(30, 0);
          g(11, X(p[1][0])); g(21, Y(p[1][1])); g(31, 0);
          g(12, X(p[2][0])); g(22, Y(p[2][1])); g(32, 0);
          g(13, X(p[2][0])); g(23, Y(p[2][1])); g(33, 0);
        } else {
          polyline(p, layerOf(color), { closed: true });
        }
      } else if (tag === 'rect') {
        const st = strokeOf(a);
        if (!st) continue;               // fon to'rtburchagi (faqat oq bo'yoq) — chizilmaydi
        const x = +a.x, y = +a.y, w = +a.width, h = +a.height;
        polyline([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], layerOf(st),
          { closed: true, ltype: a['stroke-dasharray'] ? 'DASHED' : null });
      } else if (tag === 'circle') {
        const color = strokeOf(a) || a.fill;
        g(0, 'CIRCLE'); g(8, layerOf(color));
        g(10, X(+a.cx)); g(20, Y(+a.cy)); g(30, 0); g(40, num(+a.r * k));
      } else if (tag === 'path') {
        const st = strokeOf(a);
        if (!st) continue;
        pathToPolylines(a.d).forEach((p) => polyline(p, layerOf(st)));
      } else if (tag === 'text') {
        const raw = unescapeXml(m[4] || '').replace(/\s+/g, ' ');
        if (!raw.trim()) continue;
        const size = Number(a['font-size'] || 11);
        const h = size * 0.72;                       // shriftning bosh harf balandligi ≈ 0.72·font-size
        const anchor = a['text-anchor'] || 'start';
        const just = anchor === 'middle' ? 1 : anchor === 'end' ? 2 : 0;
        let rot = 0;
        const r = /rotate\(\s*([-\d.]+)/.exec(a.transform || '');
        if (r) rot = -Number(r[1]);
        const layer = textLayerOf(a.fill);
        g(0, 'TEXT'); g(8, layer);
        g(10, X(+a.x)); g(20, Y(+a.y)); g(30, 0);
        g(40, num(h * k));
        g(1, dxfText(raw));
        if (rot) g(50, num(rot));
        g(7, 'ARIAL');
        if (a['font-style'] === 'italic') g(51, 12);
        if (just) { g(72, just); g(11, X(+a.x)); g(21, Y(+a.y)); g(31, 0); }
      }
    }

    // ---------------- sarlavha, jadvallar
    const out = [];
    const o = (code, val) => { out.push(String(code), String(val)); };
    o(999, dxfText(opts.title || 'energyvibe.uz — sxema'));
    o(0, 'SECTION'); o(2, 'HEADER');
    o(9, '$ACADVER'); o(1, 'AC1009');
    o(9, '$DWGCODEPAGE'); o(3, 'ANSI_1251');
    o(9, '$INSBASE'); o(10, 0); o(20, 0); o(30, 0);
    o(9, '$EXTMIN'); o(10, 0); o(20, 0); o(30, 0);
    o(9, '$EXTMAX'); o(10, num(W * k)); o(20, num(H * k)); o(30, 0);
    o(9, '$LIMMIN'); o(10, 0); o(20, 0);
    o(9, '$LIMMAX'); o(10, num(W * k)); o(20, num(H * k));
    o(9, '$TEXTSTYLE'); o(7, 'ARIAL');
    o(9, '$CLAYER'); o(8, '0');
    o(9, '$LTSCALE'); o(40, 1);
    o(0, 'ENDSEC');

    o(0, 'SECTION'); o(2, 'TABLES');
    o(0, 'TABLE'); o(2, 'LTYPE'); o(70, 2);
    o(0, 'LTYPE'); o(2, 'CONTINUOUS'); o(70, 0); o(3, 'Solid line'); o(72, 65); o(73, 0); o(40, 0);
    o(0, 'LTYPE'); o(2, 'DASHED'); o(70, 0); o(3, '__ __ __'); o(72, 65); o(73, 2); o(40, num(10 * k)); o(49, num(6 * k)); o(49, num(-4 * k));
    o(0, 'ENDTAB');
    o(0, 'TABLE'); o(2, 'LAYER'); o(70, LAYERS.length);
    LAYERS.forEach((l) => { o(0, 'LAYER'); o(2, l.name); o(70, 0); o(62, l.color); o(6, 'CONTINUOUS'); });
    o(0, 'ENDTAB');
    o(0, 'TABLE'); o(2, 'STYLE'); o(70, 2);
    o(0, 'STYLE'); o(2, 'STANDARD'); o(70, 0); o(40, 0); o(41, 1); o(50, 0); o(71, 0); o(42, 2.5); o(3, 'txt'); o(4, '');
    o(0, 'STYLE'); o(2, 'ARIAL'); o(70, 0); o(40, 0); o(41, 1); o(50, 0); o(71, 0); o(42, 2.5); o(3, 'arial.ttf'); o(4, '');
    o(0, 'ENDTAB');
    o(0, 'ENDSEC');

    o(0, 'SECTION'); o(2, 'ENTITIES');
    out.push(...E);
    o(0, 'ENDSEC');
    o(0, 'EOF');
    return out.join('\r\n') + '\r\n';
  }

  return { convert, pathToPolylines, dxfText };
});
