// Simulyatsiya sahifasi: mantiq /hisoblagich/sim/sahna.js da, bu fayl faqat chizadi.
import { h, s, $, hhmm } from '/hisoblagich/ui/dom.js';
import { SCENES, createScene, setFault, tick, summary } from '/hisoblagich/sim/sahna.js';

const STEP_MS = 100; // ×1 tezlikda har 100 ms da 1 simulyatsiya daqiqasi (1 s ≈ 10 daq.)
const HISTORY = 180; // grafikda 3 soat
const ICON = { green: '🟢', yellow: '🟡', red: '🔴' };
const LEVEL = { green: 'me’yorda', yellow: 'sariq', red: 'qizil' };

let kind = 'uy';
let state;
let history = [];
let timer = null;
let speed = 4;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Sxema ---------- */

function scheme() {
  const items = summary(state);
  const chain = [
    h('div', { class: 'sm-node' }, h('span', { class: 'sm-ico', text: '🏙️' }), h('b', { text: 'Elektr tarmog‘i' }),
      h('small', { text: state.scene.phases === 3 ? '3 faza, 380 V' : '1 faza, 220 V' })),
    h('div', { class: 'sm-node' }, h('span', { class: 'sm-ico', text: '🧾' }), h('b', { text: 'Rasmiy hisoblagich' }), h('small', { text: 'ASKUE, hisob-kitob' })),
    h('div', { class: 'sm-node sm-ev' }, h('span', { class: 'sm-ico', text: '📟' }), h('b', { text: 'EnergyVibe o‘lchagichi' }),
      h('small', { text: 'ESP32 + PZEM, har 1 s' })),
  ];
  const devices = items.map((d) => h('div', {
    class: `sm-dev is-${d.level}${d.on ? ' is-on' : ''}`,
    title: `${d.name}: ${d.on ? 'ishlayapti' : 'o‘chiq'}, ${d.learning ? `o‘rganilmoqda ${d.learning}` : LEVEL[d.level]}`,
  },
  h('span', { class: 'sm-ico', text: d.icon }),
  h('b', { text: d.name }),
  h('small', { text: d.learning ? `o‘rganmoqda ${d.learning}` : `${ICON[d.level]} ${LEVEL[d.level]}` }),
  h('small', { class: 'sm-state', text: d.on ? 'yoqilgan' : 'o‘chiq' })));
  $('scheme').replaceChildren(
    h('div', { class: 'sm-chain' }, chain.flatMap((n, i) => (i ? [h('span', { class: 'sm-wire', 'aria-hidden': 'true' }), n] : [n]))),
    h('div', { class: 'sm-wire sm-down', 'aria-hidden': 'true' }),
    h('div', { class: 'sm-devs' }, devices));
}

function phases(loads) {
  const box = $('phases');
  box.hidden = loads.length < 3;
  if (box.hidden) return;
  const max = Math.max(...loads, 1);
  const level = state.imbalance.level;
  box.replaceChildren(h('b', { text: `Fazalar ${level === 'green' ? '' : ICON[level]}` }), ...loads.map((w, i) => h('div', { class: 'sm-phase' },
    h('span', { text: `L${i + 1}` }),
    h('span', { class: 'sm-bar' }, h('span', { style: `width:${Math.round((w / max) * 100)}%` })),
    h('span', { text: `${Math.round(w / state.scene.voltage)} A` }))));
}

/* ---------- Grafik ---------- */

function chart() {
  const svg = $('chart');
  if (!history.length) return svg.replaceChildren();
  const max = Math.max(...history.map((p) => p.w), 1000) * 1.1;
  const x = (i) => (i / (HISTORY - 1)) * 600;
  const y = (w) => 155 - (w / max) * 145;
  let d = '';
  history.forEach((p, i) => { d += `${i ? 'H' : 'M'}${x(i).toFixed(1)}${i ? '' : ` ${y(p.w).toFixed(1)}`}V${y(p.w).toFixed(1)}`; });
  const marks = history.flatMap((p, i) => (p.alert ? [s('line', { x1: x(i), x2: x(i), y1: 0, y2: 160, class: `sm-mark is-${p.alert}` })] : []));
  svg.replaceChildren(
    s('text', { x: 4, y: 12, class: 'sm-axis', text: `${(max / 1000).toFixed(1)} kVt` }),
    ...marks,
    s('path', { d, class: 'sm-line' }));
}

/* ---------- Telefonlar ---------- */

function phones() {
  const people = [...new Set(Object.values(state.scene.recipients).flat())].map((k) => state.scene.people[k]);
  $('phones').replaceChildren(...people.map((name) => {
    const mine = state.messages.filter((m) => m.to.includes(name)).slice().reverse();
    return h('section', { class: 'hm-phone sm-phone', 'aria-label': `${name} telefoni` },
      h('div', { class: 'hm-phone-top' }, h('span', { class: 'hm-ava', text: '⚡' }),
        h('div', null, h('b', { text: 'EnergyVibe bot' }), h('span', { text: `→ ${name}` }))),
      h('div', { class: 'sm-chat' }, mine.length
        ? mine.map((m) => h('article', { class: `hm-msg sm-msg is-${m.level}` },
          h('p', { class: 'hm-msg-title' }, h('b', { text: `${ICON[m.level]} ${m.title}` })),
          h('p', { text: m.observed }),
          h('p', { text: m.why }),
          h('p', null, h('b', { text: 'Tavsiya: ' }), m.advice),
          h('p', { class: 'hm-sub', text: `${hhmm(m.t)} · ${m.to.join(', ')}` })))
        : h('p', { class: 'hm-sub sm-empty', text: 'Hozircha xabar yo‘q — hammasi me’yorda.' })));
  }));
}

/* ---------- Nosozliklar ---------- */

function faults() {
  $('faults').replaceChildren(...state.scene.faults.map((f) => {
    const input = h('input', { type: 'checkbox', checked: state.faults.has(f.id), 'data-device': f.device ?? '' });
    input.addEventListener('change', () => setFault(state, f.id, input.checked));
    return h('label', { class: 'kb-check' }, input, h('span', null, f.name, h('small', { class: 'sm-wait', text: ' — o‘rganish tugashini kuting' })));
  }));
}

/** O'rganish tugamagan qurilmaga nosozlik qo'shib bo'lmaydi: aks holda tizim nosoz ishni "odatiy" deb o'rganadi. */
function faultLocks() {
  const learning = new Set(summary(state).filter((d) => d.learning).map((d) => d.id));
  for (const input of $('faults').querySelectorAll('input')) {
    const wait = learning.has(input.dataset.device);
    input.disabled = wait && !input.checked;
    input.closest('label').classList.toggle('is-wait', input.disabled);
  }
}

/* ---------- Sikl ---------- */

let lastMessages = 0;
function step() {
  const r = tick(state);
  const fresh = state.messages.slice(lastMessages);
  lastMessages = state.messages.length;
  history = [...history.slice(-(HISTORY - 1)), { w: r.totalW, alert: fresh.length ? fresh.at(-1).level : null }];
  return { r, fresh };
}

function render(r, fresh) {
  scheme();
  phases(r.loads);
  chart();
  faultLocks();
  if (fresh.length) phones();
  $('clock').textContent = `Simulyatsiya vaqti: ${Math.floor((state.t - state.startMs) / 3600000)} soat ${Math.floor((state.t - state.startMs) / 60000) % 60} daq.`;
}

function frame() {
  let fresh = [];
  let r;
  for (let i = 0; i < speed; i++) {
    const out = step();
    r = out.r;
    fresh = fresh.concat(out.fresh);
  }
  render(r, fresh);
}

function play(on) {
  clearInterval(timer);
  timer = on ? setInterval(frame, STEP_MS) : null;
  $('play').textContent = on ? '⏸ Pauza' : '▶ Davom';
  $('play').setAttribute('aria-pressed', String(on));
}

function start(next = kind) {
  kind = next;
  state = createScene(kind, { seed: Date.now() % 100000 });
  history = [];
  lastMessages = 0;
  for (const k of Object.keys(SCENES)) $(`scene-${k}`).setAttribute('aria-selected', String(k === kind));
  faults();
  phones();
  const { r, fresh } = step();
  render(r, fresh);
}

for (const k of Object.keys(SCENES)) $(`scene-${k}`).addEventListener('click', () => start(k));
$('play').addEventListener('click', () => play(!timer));
$('reset').addEventListener('click', () => start());
$('speed').addEventListener('change', (e) => { speed = Number(e.target.value); });
// Bosh oynada bo'lmaganda to'xtaydi (batareya).
document.addEventListener('visibilitychange', () => { if (document.hidden) play(false); });

start('uy');
play(!reduceMotion);
