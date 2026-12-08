// Sahifa: sozlamalar → sessiya (Worker) → grafik, kartochkalar, tushuntirish, telefon maketi, hisobot.
import { CATALOG, SOURCES, HOUSE_FACTS } from '../engine/catalog.js';
import { LEVEL_TEXT } from '../engine/risk.js';
import { DISCLAIMER } from '../engine/explain.js';
import { FEATURE_INFO } from '../engine/features.js';
import { ACTIONS } from '../alerts/message.js';
import { faultOptions, localMidnight, HOUSES } from './session.js';
import { createChart } from './chart.js';
import { h, s, $, patch, stamp, hhmm } from './dom.js';

const HOUR = 3600000;
const NAMES_KEY = 'hisoblagich-nomlar';
const ICON = { green: '✓', yellow: '▲', red: '!' };
const SHORT = { powerW: 'quvvat', onS: 'davr', heatS: 'isitish', duty: 'ish ulushi', startS: 'start' };
const RULE = {
  baselineDeviation: 'Qurilmaning o‘z bazasidan barqaror og‘ish (statistik)',
  maxContinuousRunMin: 'Uzluksiz ishlash chegarasi',
  unknownHeavyLoad: 'Noma’lum kuchli yukning uzoq ishlashi',
  maxStartsPerHour: 'Soatiga yoqilishlar soni chegarasi',
  loadDrop: 'Ishlab turgan motor yukining keskin kamayishi',
  gridLimits: 'Tarmoq kuchlanishi/chastotasi me’yori',
  rEstGrowth: 'Kirish zanjiri qarshiligining o‘sishi (gipoteza)',
  dailyProfile: 'Sutkalik sarf profili',
};
const PARTS = { base: 'asos', magnitude: 'og‘ish kattaligi', persistence: 'davomiyligi', trend: 'o‘sish trendi', multiFeature: 'bir nechta belgi', age: 'qurilma yoshi' };
const CONFIDENCE = { documented: '📄 hujjatlashtirilgan', heuristic: '≈ taxmin (heuristic)' };
const HINT = {
  'pump.shortCycling': 'Nasos kun davomida bir necha marta yonadi — signal birinchi yonishdan keyin keladi.',
  'pump.dryRun': 'Signal nasosning keyingi yonishida, yuk kamaygach keladi.',
  'iron.leftOn': 'Dazmol 40 daqiqalik chegaraga yaqinlashganda signal keladi.',
  'voltage.sag': 'Pasayish 5 daqiqadan oshsa signal keladi (kuch 60 % va undan yuqori bo‘lsa aniqroq).',
};

let snapshot = null;
let selected = null;
let speed = 60;
let playing = true;
let windowH = 6;
let seenMessages = 0;

/* ---------- Sessiya bilan aloqa: Worker, bo'lmasa shu oqim ---------- */

const bridge = (() => {
  let worker = null;
  let direct = null;
  let busy = false;
  let queue = [];

  function done(result) {
    busy = false;
    if (result.ok) onSnapshot(result.snapshot);
    else onFailure(result.error);
    pump();
  }

  async function runDirect(message) {
    try {
      if (!direct) direct = (await import('./session.js')).createController();
      await new Promise((resolve) => setTimeout(resolve, 20)); // yuklanish holati chizilsin
      done({ ok: true, snapshot: direct(message) });
    } catch (error) {
      done({ ok: false, error: error.message });
    }
  }

  function pump() {
    if (busy || !queue.length) return;
    busy = true;
    const message = queue.shift();
    if (worker) worker.postMessage(message);
    else runDirect(message);
  }

  let current = null;
  function connect() {
    try {
      const next = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      let ready = false;
      next.onmessage = ({ data }) => {
        if (data.ready) ready = true;
        else done(data);
      };
      next.onerror = () => {
        next.terminate();
        worker = null;
        if (ready) {
          done({ ok: false, error: 'tahlil oqimi to‘xtadi' });
        } else if (busy) {
          runDirect(current); // brauzer modul-Worker'ni qo'llamaydi
        }
      };
      worker = next;
    } catch {
      worker = null;
    }
  }
  connect();

  return {
    send(message) {
      const full = { ...message, windowMs: windowH * HOUR };
      if (message.type === 'start') {
        queue = [];
        current = full;
      }
      queue.push(full);
      pump();
    },
    get idle() {
      return !busy && !queue.length;
    },
  };
})();

/* ---------- Nomlar (faqat shu brauzerda) ---------- */

function loadNames() {
  try {
    return JSON.parse(localStorage.getItem(NAMES_KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveName(houseId, deviceId, value) {
  try {
    const all = loadNames();
    all[houseId] = { ...all[houseId], [deviceId]: value };
    localStorage.setItem(NAMES_KEY, JSON.stringify(all));
  } catch { /* saqlash taqiqlangan bo'lsa, nom faqat shu seansda qoladi */ }
}

/* ---------- Boshlash va boshqaruv ---------- */

function setState(text, { error = false } = {}) {
  $('state').hidden = !text;
  $('state').classList.toggle('is-error', error);
  $('state-text').textContent = text ?? '';
  $('retry').hidden = !error;
}

function start() {
  const houseId = $('house').value;
  const source = $('source').value;
  const slow = $('interval').value === '900';
  snapshot = null;
  selected = null;
  seenMessages = 0;
  $('app').hidden = true;
  $('chat').replaceChildren();
  $('devices').replaceChildren();
  $('detail-body').replaceChildren(h('p', { class: 'hm-sub', text: 'Qurilma kartochkasidagi “Tushuntirish” tugmasini bosing.' }));
  delete $('detail-body').dataset.sig;
  setState('Simulyatsiya tayyorlanmoqda: bir haftalik o‘qishlar tahlil qilinmoqda…');

  const info = HOUSES[houseId];
  $('owner').textContent = info.owner;
  $('phone').textContent = info.phone;
  $('meter').textContent = info.house.meterId;

  const options = faultOptions(houseId, source);
  $('fault-type').replaceChildren(...options.map((f) => h('option', { value: f.type, text: f.label })));
  $('fault-type').value = options.some((f) => f.type === 'pump.shortCycling') ? 'pump.shortCycling' : options[0].type;
  showHint();

  bridge.send({ type: 'start', houseId, source, intervalS: slow ? 900 : undefined, todayMs: localMidnight(Date.now()), names: loadNames()[houseId] });
}

function showHint() {
  const type = $('fault-type').value;
  $('fault-hint').textContent = HINT[type] ?? 'Belgi asta kuchayadi: signal 1–3 simulyatsiya kunidan keyin ko‘rinadi. 3600× tezlik yoki “1 kun ⏩” dan foydalaning.';
}

function press(group, button) {
  for (const other of document.querySelectorAll(group)) other.setAttribute('aria-pressed', String(other === button));
}

function setPlaying(value) {
  playing = value;
  $('play').setAttribute('aria-pressed', String(value));
  $('play').textContent = value ? '⏸ Pauza' : '▶ Davom etish';
}

$('house').addEventListener('change', start);
let simSource = $('source').value;
$('source').addEventListener('change', () => {
  if ($('source').value === 'real') {
    $('source').value = simSource; // simulyatsiya tanlovi o'zgarmaydi
    showTab('real');
    $('tabbtn-real').focus();
  } else {
    simSource = $('source').value;
    start();
  }
});
$('interval').addEventListener('change', start);
$('retry').addEventListener('click', start);
$('play').addEventListener('click', () => setPlaying(!playing));
for (const button of document.querySelectorAll('[data-speed]')) {
  button.addEventListener('click', () => {
    speed = Number(button.dataset.speed);
    press('[data-speed]', button);
    setPlaying(true);
  });
}
for (const button of document.querySelectorAll('[data-window]')) {
  button.addEventListener('click', () => {
    windowH = Number(button.dataset.window);
    press('[data-window]', button);
    bridge.send({ type: 'refresh' });
  });
}
const jump = (toMs, text) => {
  if (!snapshot) return;
  setState(text);
  bridge.send({ type: 'seek', toMs });
};
$('back').addEventListener('click', () => jump(snapshot.now - 6 * HOUR, 'Orqaga qaytarilmoqda…'));
$('forward').addEventListener('click', () => jump(snapshot.now + 24 * HOUR, 'Bir kun oldinga hisoblanmoqda…'));
$('restart').addEventListener('click', () => jump(snapshot.historyStart + 20 * HOUR, 'O‘rganish davri boshiga qaytilmoqda…'));
$('fault-type').addEventListener('change', showHint);
$('fault-strength').addEventListener('input', () => {
  $('fault-strength-out').textContent = `${$('fault-strength').value} %`;
});
$('fault-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!snapshot) return;
  setState('Nosozlik qo‘shilmoqda…');
  bridge.send({ type: 'inject', faultType: $('fault-type').value, strength: Number($('fault-strength').value) / 100 });
});

let lastTick = performance.now();
setInterval(() => {
  const now = performance.now();
  const elapsed = Math.min(2000, now - lastTick);
  if (!bridge.idle) return;
  lastTick = now;
  if (playing && snapshot && !snapshot.atEnd && !document.hidden) bridge.send({ type: 'tick', dtMs: elapsed * speed });
}, 500);

/* ---------- Chizish ---------- */

const deviceName = (e) => snapshot.devices.find((d) => d.id === e.deviceId)?.label ?? 'noma’lum yuk';
const chart = createChart($('chart'), $('chart-readout'), deviceName);

const badge = (level) => h('span', { class: `hm-badge is-${level}` },
  h('span', { 'aria-hidden': 'true', text: ICON[level] }), ` ${LEVEL_TEXT[level][0].toUpperCase()}${LEVEL_TEXT[level].slice(1)} xavf`);

function onFailure(error) {
  setState(`Xatolik yuz berdi: ${error}`, { error: true });
}

function onSnapshot(next) {
  snapshot = next;
  // Navbatda buyruq bo'lsa, "hisoblanmoqda" yozuvi qolsin.
  if (bridge.idle) setState(next.atEnd ? 'Simulyatsiya oxiriga yetdi. Boshidan boshlash uchun uy yoki manbani qayta tanlang.' : null);
  $('app').hidden = false;
  renderStatus();
  chart.render(next);
  renderFaults();
  renderHouseAlerts();
  renderDevices();
  renderDetail();
  renderChat();
}

function renderStatus() {
  const { now, reading, todayKwh, quality, learning, dataFresh } = snapshot;
  $('clock').textContent = stamp(now);
  $('tile-power').textContent = reading ? `${(reading.pW / 1000).toFixed(2)} kW` : '—';
  $('tile-volt').textContent = reading ? `${Math.round(reading.v)} V` : '—';
  $('tile-energy').textContent = `${todayKwh.toFixed(1)} kWh`;
  $('tile-quality').textContent = quality.label;
  $('quality-explain').textContent = dataFresh ? quality.explain : 'Hozir ma’lumot kelmayapti — signallar baholanmaydi.';
  $('learning').hidden = learning.ready;
  if (!learning.ready) {
    patch($('learning'), String(learning.days), () => [
      h('b', { text: `O‘rganish rejimi: ${learning.days}/${learning.needDays} kun. ` }),
      'Hozircha faqat xavfsizlik qoidalari ishlaydi.',
      h('progress', { max: learning.needDays, value: learning.days, 'aria-label': 'O‘rganish jarayoni' }),
    ]);
  }
}

function renderFaults() {
  patch($('faults'), JSON.stringify(snapshot.faults), () => snapshot.faults.map((f) => h('li', {},
    h('span', { text: `${f.label} · ${Math.round(f.strength * 100)} % · ${stamp(f.startMs)} dan` }),
    h('button', {
      type: 'button', class: 'hm-btn hm-btn-small', text: 'Olib tashlash',
      onclick: () => {
        setState('Nosozlik olib tashlanmoqda…');
        bridge.send({ type: 'removeFault', id: f.id });
      },
    }))));
}

function alertItem(a, { full = false } = {}) {
  return h('li', { class: `hm-alert is-${a.level}` },
    h('div', { class: 'hm-row hm-row-between' }, h('b', { text: a.text.title }), badge(a.level)),
    h('p', { text: a.text.observed }),
    a.text.why && h('p', { text: a.text.why }),
    a.text.advice && h('p', {}, h('b', { text: 'Tavsiya: ' }), a.text.advice),
    full && h('p', { class: 'hm-sub', text: `Qoida: ${RULE[a.reason.rule] ?? a.reason.rule} · ${CONFIDENCE[a.confidence]} · ball ${a.risk}/100` }),
    full && a.reason.scoreParts && h('p', {
      class: 'hm-sub',
      text: `Ball tarkibi: ${Object.entries(a.reason.scoreParts).filter(([, x]) => x).map(([k, x]) => `${PARTS[k]} ${Math.round(x)}`).join(' + ')}`,
    }));
}

function renderHouseAlerts() {
  const ids = new Set(snapshot.devices.map((d) => d.id));
  const list = snapshot.alerts.filter((a) => !ids.has(a.deviceId));
  $('house-card').hidden = !list.length;
  patch($('house-alerts'), JSON.stringify(list.map((a) => [a.key, a.level, a.text.observed])), () => list.map((a) => alertItem(a, { full: true })));
}

function keyMetric(d) {
  const sorted = [...d.metrics].sort((a, b) => Number(b.anomalous) - Number(a.anomalous) || Math.abs(b.changePct) - Math.abs(a.changePct));
  const m = sorted[0];
  if (m) return { text: `${SHORT[m.feature]}: ${m.changePct >= 0 ? '+' : ''}${m.changePct} %`, daily: m.daily };
  if (!CATALOG[d.kind].monitors.length) return { text: 'faqat xavfsizlik qoidasi' };
  if (!snapshot.quality.deviceStats) return { text: 'bu oraliqda statistika yo‘q' };
  if (!d.learning.ready) {
    return { text: `o‘rganmoqda: ${d.learning.days}/${d.learning.needDays} kun, ${d.learning.cycles}/${d.learning.needCycles} sikl` };
  }
  return { text: 'yangi sikllar yetarli emas' };
}

/** Kunlik nisbat (1 = o'z me'yori). */
function sparkline(daily) {
  const W = 110;
  const H = 30;
  const values = daily.map((x) => x.ratio);
  const lo = Math.min(0.8, ...values);
  const hi = Math.max(1.2, ...values);
  const y = (v) => H - 3 - ((v - lo) / (hi - lo)) * (H - 6);
  const points = values.map((v, i) => `${(i * (W - 6)) / Math.max(1, values.length - 1) + 3},${y(v).toFixed(1)}`);
  return s('svg', { class: 'hm-spark', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `Oxirgi ${values.length} kunlik trend, me’yorga nisbatan ${Math.round(values[values.length - 1] * 100)} %` },
    s('line', { class: 'base', x1: 0, x2: W, y1: y(1), y2: y(1) }),
    s('polyline', { points: points.join(' ') }));
}

function renderDevices() {
  const list = $('devices');
  const { devices, quality } = snapshot;
  $('devices-note').textContent = quality.nilm
    ? 'Ro‘yxat egasi kiritgan deb olinadi; dastur taxminini tasdiqlang yoki o‘z nomingizni bering.'
    : 'Bu o‘qish oralig‘ida qurilmalarni ajratib bo‘lmaydi — faqat umumiy sarf tekshiriladi.';
  list.hidden = !quality.nilm;
  for (const d of devices) {
    let card = list.querySelector(`[data-id="${d.id}"]`);
    if (!card) {
      card = h('li', { class: 'hm-device', 'data-id': d.id });
      list.append(card);
    }
    const metric = keyMetric(d);
    card.className = `hm-device is-${d.level}${selected === d.id ? ' is-selected' : ''}`;
    // Tugmalar bir marta yaratiladi — fokus yo'qolmasin.
    if (!card.firstChild) {
      card.append(
        h('div', { class: 'hm-device-info' }),
        h('div', { class: 'hm-device-actions' },
          h('button', { type: 'button', class: 'hm-btn hm-btn-small', text: 'Tushuntirish', onclick: () => select(d.id) }),
          h('button', { type: 'button', class: 'hm-btn hm-btn-small', text: 'Tasdiqlash / nomlash', onclick: () => select(d.id, true) })),
      );
    }
    // Qoida signali holat o'tgach so'nadi — egasi bir sutka davomida kartada ham ko'rsin.
    const recent = snapshot.messages.filter((m) => m.deviceId === d.id && snapshot.now - m.atMs < 24 * HOUR).pop();
    patch(card.firstChild, JSON.stringify([d.label, d.confirmed, d.running, d.level, metric, recent?.id]), () => [
      h('div', { class: 'hm-row hm-row-between' },
        h('h3', { text: d.label }),
        h('span', { class: `hm-run${d.running ? ' is-on' : ''}`, text: d.running ? '● ishlayapti' : '○ to‘xtagan' })),
      badge(d.level),
      h('p', { class: 'hm-metric', text: metric.text }),
      metric.daily?.length > 1 && sparkline(metric.daily),
      recent && h('p', { class: 'hm-recent', text: `${recent.message.icon} Signal yuborilgan: ${stamp(recent.atMs)}` }),
      h('p', { class: 'hm-sub', text: d.confirmed ? '✓ tasdiqlangan' : 'dastur taxmini' }),
    ]);
  }
}

function select(id, rename = false) {
  selected = id;
  delete $('detail-body').dataset.sig;
  renderDevices();
  renderDetail();
  $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  (rename ? $('name-input') : $('detail'))?.focus({ preventScroll: true });
}

const sourceTitle = (url) => Object.values(SOURCES).find((x) => x.url === url)?.title ?? url;
const sourceLink = (url) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: sourceTitle(url) });
const factItem = (f) => h('li', {},
  f.text, ' ',
  h('span', { class: 'hm-conf', text: CONFIDENCE[f.confidence] }),
  f.sources.length ? h('span', { class: 'hm-sub' }, ' Manba: ', f.sources.flatMap((u, i) => [i ? '; ' : '', sourceLink(u)])) : null);

const metricValue = (feature, x) => (feature === 'duty' ? `${Math.round(x * 100)} %`
  : feature === 'powerW' ? `${Math.round(x)} Vt`
    : x >= 90 ? `${(x / 60).toFixed(1)} daq` : `${Math.round(x)} s`);

function metricTable(metrics) {
  if (!metrics.length) return null;
  return h('div', { class: 'hm-scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Ko‘rsatkich', 'Odatda', 'Hozir', 'O‘zgarish'].map((t) => h('th', { scope: 'col', text: t })))),
    h('tbody', {}, metrics.map((m) => h('tr', { class: m.anomalous ? 'is-bad' : null },
      h('th', { scope: 'row', text: FEATURE_INFO[m.feature].label }),
      h('td', { text: metricValue(m.feature, m.baseline) }),
      h('td', { text: metricValue(m.feature, m.current) }),
      h('td', { text: `${m.changePct >= 0 ? '+' : ''}${m.changePct} %${m.anomalous ? ' ⚠' : ''}` }))))));
}

function renderDetail() {
  const d = snapshot.devices.find((x) => x.id === selected);
  if (!d) return;
  const alerts = snapshot.alerts.filter((a) => a.deviceId === d.id);
  const signature = JSON.stringify([d.id, d.label, d.confirmed, d.level, d.risk, d.learning.ready, d.metrics.map((m) => [m.current, m.anomalous]), alerts.map((a) => [a.key, a.risk, a.text.observed])]);
  // Nom yozilayotganda panelni qayta chizmaymiz.
  if (document.activeElement?.id === 'name-input' && $('detail-body').dataset.sig) return;
  patch($('detail-body'), signature, () => {
    const entry = CATALOG[d.kind];
    const input = h('input', { type: 'text', id: 'name-input', maxlength: 40, value: d.label, autocomplete: 'off' });
    return [
      h('div', { class: 'hm-row hm-row-between' }, h('h3', { text: d.label }), badge(d.level)),
      h('p', { class: 'hm-sub', text: `Turi: ${entry.label} · xavf bali ${d.risk}/100 · ${d.cycles} ta sikl kuzatildi` }),
      h('form', {
        class: 'hm-name',
        onsubmit: (event) => {
          event.preventDefault();
          const label = input.value.trim().slice(0, 40);
          const value = { label: label && label !== entry.label ? label : undefined, confirmed: true };
          saveName(snapshot.house.id, d.id, value);
          input.blur();
          bridge.send({ type: 'rename', deviceId: d.id, ...value });
        },
      }, h('label', { for: 'name-input', text: 'Qurilma nomi' }), input, h('button', { type: 'submit', class: 'hm-btn', text: 'Tasdiqlash' })),
      h('h4', { text: 'Nima uchun shunday baho?' }),
      alerts.length
        ? h('ul', { class: 'hm-alerts' }, alerts.map((a) => alertItem(a, { full: true })))
        : h('p', {
          text: !d.learning.ready && entry.monitors.length
            ? `Hali o‘rganish davri: ${d.learning.days}/${d.learning.needDays} kun, ${d.learning.cycles}/${d.learning.needCycles} sikl. Hozircha faqat qat’iy xavfsizlik qoidalari ishlaydi.`
            : 'Hozircha signal yo‘q: ko‘rsatkichlar o‘z bazasidan sezilarli chetlashmagan.',
        }),
      metricTable(d.metrics),
      h('h4', { text: 'Bu tekshiruv nimaga tayanadi?' }),
      h('ul', { class: 'hm-facts' }, entry.facts.map(factItem)),
      h('p', { class: 'hm-disclaimer', text: DISCLAIMER }),
    ];
  });
}

const WHY = { new: '', escalated: 'daraja oshdi', reminder: 'eslatma' };

function renderChat() {
  const chat = $('chat');
  const { messages, mutedUntilMs } = snapshot;
  const ids = new Set(messages.map((m) => m.id));
  for (const el of [...chat.children]) {
    if (!ids.has(el.dataset.id)) el.remove();
  }
  let added = false;
  for (const m of messages) {
    let el = [...chat.children].find((c) => c.dataset.id === m.id);
    if (!el) {
      const { message } = m;
      el = h('li', { class: `hm-msg is-${message.level}`, 'data-id': m.id },
        h('p', { class: 'hm-msg-title' }, `${message.icon} `, h('b', { text: message.title })),
        h('p', { text: message.observed }),
        message.why && h('p', { text: message.why }),
        message.advice && h('p', {}, h('b', { text: 'Tavsiya: ' }), message.advice),
        h('p', { class: 'hm-disclaimer', text: message.disclaimer }),
        h('p', { class: 'hm-time', text: `${stamp(m.atMs)}${WHY[m.why] ? ` · ${WHY[m.why]}` : ''}` }),
        h('div', { class: 'hm-msg-actions' }, message.actions.map((action) => h('button', {
          type: 'button', text: ACTIONS[action],
          onclick: () => bridge.send({ type: 'feedback', messageId: m.id, action }),
        }))));
      chat.append(el);
      added = true;
    }
    if (m.answered && !el.dataset.answered) {
      el.dataset.answered = m.answered;
      el.querySelector('.hm-msg-actions').replaceChildren(h('span', { text: `Javobingiz: ${ACTIONS[m.answered]}` }));
    }
  }
  if (added) chat.scrollTop = chat.scrollHeight;
  $('chat-empty').hidden = messages.length > 0;
  $('muted').hidden = !mutedUntilMs;
  if (mutedUntilMs) $('muted').textContent = `🔕 Sokin rejim ${hhmm(mutedUntilMs)} gacha: faqat qizil signallar keladi.`;

  if (messages.length < seenMessages) seenMessages = messages.length;
  const unread = messages.length - seenMessages;
  $('newmsg').hidden = !unread;
  if (unread) $('newmsg').textContent = `${messages[messages.length - 1].message.icon} ${unread} ta yangi xabar — ko‘rish ↓`;
}

$('newmsg').addEventListener('click', () => {
  seenMessages = snapshot?.messages.length ?? 0;
  $('newmsg').hidden = true;
});
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting && snapshot) {
    seenMessages = snapshot.messages.length;
    $('newmsg').hidden = true;
  }
}).observe($('chat'));

/* ---------- Elektrik uchun hisobot ---------- */

function buildReport() {
  const { house, now, quality, alerts, devices, messages, todayKwh } = snapshot;
  const withMetrics = devices.filter((d) => d.metrics.length);
  const content = [
    h('h1', { text: 'Elektrik uchun hisobot — EnergyVibe' }),
    h('p', { text: 'DIQQAT: bu simulyatsiya ma’lumoti asosidagi namunaviy hisobot.' }),
    h('p', { text: `${house.title} · hisoblagich ${house.meterId} · egasi ${house.owner}, ${house.phone}` }),
    h('p', { text: `Holat vaqti: ${stamp(now)} · ma’lumot sifati: ${quality.label} · bugungi sarf ${todayKwh.toFixed(1)} kWh` }),
    h('h2', { text: 'Faol signallar' }),
    alerts.length ? h('ul', {}, alerts.map((a) => alertItem(a, { full: true }))) : h('p', { text: 'Faol signal yo‘q.' }),
    h('h2', { text: 'Qurilma ko‘rsatkichlari' }),
    withMetrics.length
      ? withMetrics.map((d) => h('div', {}, h('h3', { text: `${d.label} — xavf ${LEVEL_TEXT[d.level]} (${d.risk}/100)` }), metricTable(d.metrics)))
      : h('p', { text: 'Statistik ko‘rsatkichlar hali yo‘q.' }),
    h('h2', { text: 'Yuborilgan xabarlar' }),
    messages.length
      ? h('ul', {}, messages.map((m) => h('li', { text: `${stamp(m.atMs)} ${m.message.icon} ${m.message.title}: ${m.message.observed}` })))
      : h('p', { text: 'Xabar yuborilmagan.' }),
    h('p', { class: 'hm-disclaimer', text: DISCLAIMER }),
  ];
  $('report').replaceChildren(...content.flat());
}

$('report-btn').addEventListener('click', () => {
  if (!snapshot) return;
  buildReport();
  window.print();
});

/* ---------- Manbalar va menyu ---------- */

const TYPE = { paper: 'maqola', patent: 'patent', course: 'universitet', reference: 'ma’lumotnoma', blog: 'blog', forum: 'forum' };
$('sources').replaceChildren(
  ...Object.values(SOURCES).map((x) => h('li', {}, h('span', { class: 'hm-conf', text: TYPE[x.type] }), ' ', sourceLink(x.url))),
  ...[...HOUSE_FACTS.voltage, ...HOUSE_FACTS.looseContact, ...HOUSE_FACTS.dataQuality].map(factItem),
);

/* ---------- Bo'limlar: demo / real ulanish (#real havolasi bilan ham ochiladi) ---------- */

let realLoaded = false;
function showTab(name) {
  for (const id of ['demo', 'real']) {
    $(`tab-${id}`).hidden = id !== name;
    $(`tabbtn-${id}`).setAttribute('aria-selected', String(id === name));
    $(`tabbtn-${id}`).tabIndex = id === name ? 0 : -1;
  }
  history.replaceState(null, '', name === 'real' ? '#real' : location.pathname);
  if (name === 'real' && !realLoaded) {
    realLoaded = true;
    import('./real.js').then((m) => m.render($('tab-real'))).catch(() => {
      realLoaded = false;
      $('tab-real').replaceChildren(h('p', { class: 'hm-card', text: 'Bo‘lim yuklanmadi. Internetni tekshirib, qayta bosing.' }));
    });
  }
}
for (const id of ['demo', 'real']) {
  $(`tabbtn-${id}`).addEventListener('click', () => showTab(id));
  $(`tabbtn-${id}`).addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const other = id === 'demo' ? 'real' : 'demo';
    showTab(other);
    $(`tabbtn-${other}`).focus();
  });
}
if (location.hash === '#real') showTab('real');

const hamburger = $('hamburger');
const menu = $('nav-menu');
const setMenu = (open) => {
  menu.classList.toggle('open', open);
  hamburger.setAttribute('aria-expanded', String(open));
};
hamburger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
menu.addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', (e) => e.key === 'Escape' && setMenu(false));

start();
