// Jonli grafik: quvvat (chap o'q, kW) va kuchlanish (o'ng o'q, V), yoqilishlar va signallar.
import { s, hhmm, ddmm, stamp } from './dom.js';

const H = 3600000;
const HEIGHT = 280;
const PAD = { top: 22, right: 40, bottom: 38, left: 36 };

const niceMax = (x) => [1, 2, 3, 4, 6, 8, 10, 15, 20, 30, 50, 100].find((m) => x <= m) ?? Math.ceil(x / 50) * 50;

export function createChart(el, readout, names) {
  let data = null;
  let pointerX = null;
  let width = 0;

  function geometry() {
    const from = data.now - data.windowMs;
    const plotW = width - PAD.left - PAD.right;
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    const kwMax = niceMax(Math.max(0.5, ...data.series.map((d) => d.p / 1000)) * 1.05);
    const volts = data.series.map((d) => d.v);
    const vMin = Math.floor(Math.min(190, ...volts) / 10) * 10;
    const vMax = Math.ceil(Math.max(250, ...volts) / 10) * 10;
    return {
      from, plotW, plotH, kwMax, vMin, vMax,
      x: (t) => PAD.left + ((t - from) / data.windowMs) * plotW,
      yKw: (kw) => PAD.top + plotH * (1 - kw / kwMax),
      yV: (v) => PAD.top + plotH * (1 - (v - vMin) / (vMax - vMin)),
    };
  }

  /** Uzilishlarni ustidan chizmaymiz. */
  function path(g, value) {
    let d = '';
    let previous = null;
    for (const point of data.series) {
      const move = previous == null || point.t - previous > data.bucketMs * 3;
      d += `${move ? 'M' : 'L'}${g.x(point.t).toFixed(1)} ${value(point).toFixed(1)}`;
      previous = point.t;
    }
    return d;
  }

  function nearest(t) {
    let best = null;
    for (const point of data.series) {
      if (!best || Math.abs(point.t - t) < Math.abs(best.t - t)) best = point;
    }
    return best;
  }

  function draw() {
    if (!data) return;
    width = Math.max(280, el.clientWidth);
    if (!data.series.length) {
      el.replaceChildren(s('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT },
        s('text', { x: width / 2, y: HEIGHT / 2, 'text-anchor': 'middle', class: 'axis', text: 'Bu oraliqda ma’lumot yo‘q' })));
      return;
    }
    const g = geometry();
    const bottom = PAD.top + g.plotH;
    const svg = s('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT, 'aria-hidden': 'true' });

    svg.append(s('rect', { class: 'band', x: PAD.left, width: g.plotW, y: g.yV(242), height: g.yV(198) - g.yV(242) }));

    for (let i = 0; i <= 4; i++) {
      const y = PAD.top + (g.plotH * i) / 4;
      const kw = g.kwMax * (1 - i / 4);
      const v = g.vMax - ((g.vMax - g.vMin) * i) / 4;
      svg.append(
        s('line', { class: 'grid', x1: PAD.left, x2: width - PAD.right, y1: y, y2: y }),
        s('text', { class: 'axis', x: PAD.left - 6, y: y + 4, 'text-anchor': 'end', text: kw % 1 ? kw.toFixed(1) : kw }),
        s('text', { class: 'axis', x: width - PAD.right + 6, y: y + 4, text: Math.round(v) }),
      );
    }
    svg.append(
      s('text', { class: 'axis', x: 4, y: 12, text: 'kW' }),
      s('text', { class: 'axis', x: width - 4, y: 12, 'text-anchor': 'end', text: 'V' }),
    );

    const ticks = width < 480 ? 3 : 6;
    for (let i = 0; i <= ticks; i++) {
      const t = g.from + (data.windowMs * i) / ticks;
      svg.append(s('text', {
        class: 'axis', x: g.x(t), y: HEIGHT - 4,
        'text-anchor': i === 0 ? 'start' : i === ticks ? 'end' : 'middle',
        text: data.windowMs > 36 * H ? ddmm(t) : hhmm(t),
      }));
    }

    const line = path(g, (d) => g.yKw(d.p / 1000));
    const first = g.x(data.series[0].t);
    const last = g.x(data.series[data.series.length - 1].t);
    if (!line.slice(1).includes('M')) {
      svg.append(s('path', { class: 'area', d: `${line}L${last} ${bottom}L${first} ${bottom}Z` }));
    }
    svg.append(
      s('path', { class: 'power', d: line }),
      s('path', { class: 'volt', d: path(g, (d) => g.yV(d.v)) }),
    );

    // Yoqilishlar: grafik ostidagi chiziqchalar.
    for (const e of data.events) {
      const x = g.x(e.ms);
      svg.append(s('line', { class: 'event', x1: x, x2: x, y1: bottom + 4, y2: bottom + 12 }));
    }
    for (const m of data.messages) {
      if (m.atMs < g.from) continue;
      const x = g.x(m.atMs);
      svg.append(
        s('line', { class: `mark mark-${m.message.level}`, x1: x, x2: x, y1: PAD.top, y2: bottom }),
        s('text', { x, y: PAD.top - 6, 'text-anchor': 'middle', class: 'mark-icon', text: m.message.icon }),
      );
    }

    if (pointerX != null) {
      const point = nearest(g.from + ((pointerX - PAD.left) / g.plotW) * data.windowMs);
      const x = g.x(point.t);
      svg.append(
        s('line', { class: 'cross', x1: x, x2: x, y1: PAD.top, y2: bottom }),
        s('circle', { class: 'dot-power', cx: x, cy: g.yKw(point.p / 1000), r: 4 }),
        s('circle', { class: 'dot-volt', cx: x, cy: g.yV(point.v), r: 4 }),
      );
      const reach = Math.max(data.bucketMs, (data.windowMs / g.plotW) * 4);
      const started = data.events.filter((e) => Math.abs(e.ms - point.t) <= reach).map((e) => `${names(e)} (+${e.powerW} Vt)`);
      readout.textContent = `${stamp(point.t)} · ${(point.p / 1000).toFixed(2)} kW · ${Math.round(point.v)} V`
        + (started.length ? ` · yoqildi: ${[...new Set(started)].slice(0, 3).join(', ')}` : '');
    }
    el.replaceChildren(svg);
  }

  const move = (clientX) => {
    pointerX = Math.max(PAD.left, Math.min(width - PAD.right, clientX - el.getBoundingClientRect().left));
    draw();
  };
  el.addEventListener('pointermove', (e) => move(e.clientX));
  el.addEventListener('pointerdown', (e) => move(e.clientX));
  el.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return; // sensorli ekranda tanlangan nuqta qoladi
    pointerX = null;
    readout.textContent = 'Qiymatni ko‘rish uchun grafik ustiga olib boring.';
    draw();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const step = (width - PAD.left - PAD.right) / 60;
    pointerX = Math.max(PAD.left, Math.min(width - PAD.right, (pointerX ?? width - PAD.right) + (e.key === 'ArrowLeft' ? -step : step)));
    draw();
  });
  new ResizeObserver(draw).observe(el);

  return {
    render(snapshot) {
      data = snapshot;
      draw();
    },
  };
}
