// Simulyatsiya sahnasi: hisoblagich + EnergyVibe o'lchagichi + iste'molchilar, uy yoki kichik korxona.
// Soddalashtirilgan, lekin haqiqiy dvigatel qismlaridan foydalanadi: median/MAD (engine/util.js),
// xavf bali va darajalar (engine/risk.js). Haqiqiy tizim bir necha kun o'rganadi; bu yerda vaqt tezlashtirilgan.
import { median, mad, clamp } from '../engine/util.js';
import { anomalyRisk, levelOf } from '../engine/risk.js';
import { rng } from './rng.js';

const MIN = 60000;

/* ---------- Sahnalar ---------- */

export const SCENES = {
  uy: {
    title: 'Uy (bir faza)',
    phases: 1,
    voltage: 220,
    baseW: [60],
    recipients: { yellow: ['owner'], red: ['owner'] },
    people: { owner: 'Uy egasi' },
    advice: 'elektrikni chaqiring',
    devices: [
      { id: 'fridge', name: 'Muzlatkich', icon: '🧊', watts: 140, surge: 4.5, onMin: 14, offMin: 22, phase: 0 },
      { id: 'ac', name: 'Konditsioner', icon: '❄️', watts: 1150, surge: 3.2, onMin: 25, offMin: 15, phase: 0 },
      { id: 'pump', name: 'Suv nasosi', icon: '💧', watts: 600, surge: 5, onMin: 6, offMin: 40, phase: 0 },
      { id: 'boiler', name: 'Suv isitgich', icon: '🚿', watts: 1500, surge: 1, onMin: 15, offMin: 40, phase: 0 },
      { id: 'washer', name: 'Kir yuvish mashinasi', icon: '🧺', watts: 1900, surge: 1.5, onMin: 30, offMin: 90, phase: 0 },
    ],
    faults: [
      { id: 'ac-filter', name: 'Konditsioner: filtr iflos / freon kam', device: 'ac', watts: 1.28, surge: 1.1, why: 'Bunday o‘sish ko‘pincha filtr ifloslangani yoki freon kamayganidan bo‘ladi.' },
      { id: 'fridge-wear', name: 'Muzlatkich: kompressor yeyilgan', device: 'fridge', watts: 1.22, surge: 1.6, why: 'Ishga tushish toki oshgani kompressor qiynalayotganini bildiradi.' },
      { id: 'pump-bearing', name: 'Nasos: podshipnik yeyilgan', device: 'pump', watts: 1.3, surge: 1.5, why: 'Motor podshipnigi yeyilsa, ishqalanish oshadi va quvvat ko‘payadi.' },
      { id: 'boiler-heater', name: 'Suv isitgich: TEN kuyyapti', device: 'boiler', watts: 0.72, surge: 1, why: 'Qizdirgich quvvati kamaygani — uning bir qismi uzilgan yoki kuyayotganini bildiradi.' },
    ],
  },
  korxona: {
    title: 'Kichik korxona (uch faza)',
    phases: 3,
    voltage: 220,
    baseW: [2500, 2500, 2500], // boshqa doimiy uskunalar
    recipients: { yellow: ['engineer'], red: ['engineer', 'duty'] },
    people: { engineer: 'Bosh muhandis', duty: 'Navbatchi elektrik' },
    advice: 'liniyani tekshirishni navbatchi elektrikka topshiring',
    devices: [
      { id: 'compressor', name: 'Havo kompressori', icon: '🌀', watts: 7500, surge: 4, onMin: 12, offMin: 10, phase: 'all' },
      { id: 'chiller', name: 'Sovutish kamerasi', icon: '🧊', watts: 3000, surge: 4, onMin: 20, offMin: 15, phase: 1 },
      { id: 'lathe', name: 'Tokarlik stanogi', icon: '⚙️', watts: 4000, surge: 3, onMin: 15, offMin: 20, phase: 2 },
      { id: 'light', name: 'Sex yoritgichlari', icon: '💡', watts: 1200, surge: 1, onMin: 90, offMin: 10, phase: 0 },
      { id: 'ac', name: 'Ofis konditsioneri', icon: '❄️', watts: 2500, surge: 3, onMin: 25, offMin: 15, phase: 0 },
    ],
    faults: [
      { id: 'compressor-valve', name: 'Kompressor: klapan / yeyilish', device: 'compressor', watts: 1.25, surge: 1.4, why: 'Kompressor bir xil ishni ko‘proq quvvat bilan bajaryapti — klapan yoki porshen yeyilishi belgisi.' },
      { id: 'chiller-gas', name: 'Sovutish kamerasi: freon kam', device: 'chiller', watts: 1.3, surge: 1.1, why: 'Freon kamaysa, kompressor uzoqroq va og‘irroq ishlaydi.' },
      { id: 'lathe-motor', name: 'Stanok: motor qiziyapti', device: 'lathe', watts: 1.25, surge: 1.5, why: 'Motor o‘ramlari yoki podshipnik muammosi quvvatni oshiradi.' },
      { id: 'phase-load', name: 'Fazalar nomutanosibligi (L3 ga ortiqcha yuk)', phaseLoad: { phase: 2, watts: 6000 }, why: 'Bir fazaga ortiqcha yuk tushsa, kabel va avtomat qiziydi, uch fazali motorlar zararlanadi.' },
    ],
  },
};

/* ---------- Holat ---------- */

export function createScene(kind, { seed = 1, startMs = Date.UTC(2026, 0, 5, 3) } = {}) {
  const scene = SCENES[kind];
  if (!scene) throw new Error(`Noma'lum sahna: ${kind}`);
  const random = rng(seed, kind);
  const devices = scene.devices.map((d, i) => ({
    ...d,
    on: false,
    // Har qurilma o'z vaqtida boshlaydi (hammasi bir paytda yoqilmasin).
    nextMs: startMs + (i * 3 + random() * 10) * MIN,
    learned: [], // normal ishdagi o'lchangan quvvatlar (o'rganish)
    surges: [],
    anomalies: 0,
    level: 'green',
    last: null,
  }));
  return { kind, scene, random, t: startMs, startMs, devices, faults: new Set(), messages: [], imbalance: { level: 'green', count: 0 } };
}

export function setFault(state, faultId, active) {
  if (!state.scene.faults.some((f) => f.id === faultId)) throw new Error(`Noma'lum nosozlik: ${faultId}`);
  if (active) state.faults.add(faultId);
  else state.faults.delete(faultId);
}

const faultFor = (state, deviceId) => state.scene.faults.find((f) => f.device === deviceId && state.faults.has(f.id));
const phasesOf = (state, d) => (d.phase === 'all' ? [...Array(state.scene.phases).keys()] : [d.phase]);

/** Qurilma yoqilganda o'lchagich ko'radigan sakrash (shovqin bilan). */
function measureStep(state, d) {
  const fault = faultFor(state, d.id);
  const noise = () => 1 + 0.025 * (2 * state.random() - 1);
  const watts = d.watts * (fault?.watts ?? 1) * noise();
  const surge = d.surge > 1 ? watts * d.surge * (fault?.surge ?? 1) * noise() : watts;
  return { watts, surge };
}

const LEARN = 5; // shuncha normal ishdan keyin tahlil boshlanadi
const MIN_REL = 0.1; // 10% dan kichik og'ish e'tiborga olinmaydi

/** Yangi ishni o'rganilgan me'yor bilan solishtiradi (median + MAD). */
function analyse(state, d, { watts, surge }) {
  if (d.learned.length < LEARN) {
    d.learned.push(watts);
    d.surges.push(surge);
    return null;
  }
  const deviations = [];
  for (const [feature, value, history] of [['quvvat', watts, d.learned], ['ishga tushish cho‘qqisi', surge, d.surges]]) {
    const center = median(history);
    const spread = Math.max(1.4826 * mad(history, center), 0.01 * center);
    const change = Math.abs(value - center) / center;
    if (Math.abs(value - center) > 4 * spread && change >= MIN_REL) {
      deviations.push({ feature, change, minRel: MIN_REL, value, center, trending: d.anomalies >= 6 });
    }
  }
  if (!deviations.length) {
    d.anomalies = Math.max(0, d.anomalies - 1);
    // Me'yor sekin yangilanadi, lekin anomal qiymatlar unga qo'shilmaydi.
    d.learned = [...d.learned.slice(-29), watts];
    d.surges = [...d.surges.slice(-29), surge];
    return null;
  }
  d.anomalies += 1;
  // Tezlashtirilgan vaqt: har 2 takrorlanish ≈ "bir kun davom etdi" deb hisoblanadi.
  const { risk } = anomalyRisk({ deviations, daysActive: Math.max(0, Math.floor((d.anomalies - 2) / 2)), ageYears: null });
  return { risk, level: levelOf(risk), deviations };
}

const pct = (x) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)}%`;

function message(state, level, title, observed, why, extra = {}) {
  const to = state.scene.recipients[level].map((key) => state.scene.people[key]);
  const advice = level === 'red' ? `Tezda ${state.scene.advice}.` : `Yaqin kunlarda ${state.scene.advice}.`;
  const msg = { t: state.t, level, to, title, observed, why, advice, ...extra };
  state.messages.push(msg);
  return msg;
}

function onStart(state, d) {
  const step = measureStep(state, d);
  d.last = step;
  const result = analyse(state, d, step);
  if (!result) {
    if (d.anomalies === 0) d.level = 'green';
    return null;
  }
  // Bitta tasodifiy og'ish uchun xabar yo'q: kamida 2 marta takrorlansin, daraja oshgandagina yangi xabar.
  if (d.anomalies < 2 || result.level === 'green' || result.level === d.level) {
    if (result.level !== 'green' && d.anomalies >= 2) d.level = result.level;
    return null;
  }
  d.level = result.level;
  const fault = faultFor(state, d.id);
  const main = result.deviations[0];
  const observed = result.deviations.map((x) => `${x.feature}: ${Math.round(x.value)} Vt, odatda ${Math.round(x.center)} Vt (${pct(x.value / x.center - 1)})`).join('; ');
  return message(state, result.level, `${d.icon} ${d.name}: ${main.feature} odatdagidan ${main.value > main.center ? 'yuqori' : 'past'}`,
    `${observed}. Ketma-ket ${d.anomalies} marta takrorlandi. Xavf bali ${result.risk}/100.`,
    fault?.why ?? 'Qurilma odatdagidan boshqacha ishlayapti.', { device: d.id, risk: result.risk });
}

/** Fazalar bo'yicha yuk (Vt) va nomutanosiblik tekshiruvi (faqat uch fazada). */
export function phaseLoads(state) {
  const loads = [...state.scene.baseW];
  for (const d of state.devices) {
    if (!d.on) continue;
    const ph = phasesOf(state, d);
    for (const p of ph) loads[p] += (d.last?.watts ?? d.watts) / ph.length;
  }
  for (const f of state.scene.faults) if (f.phaseLoad && state.faults.has(f.id)) loads[f.phaseLoad.phase] += f.phaseLoad.watts;
  return loads;
}

const WINDOW = 30; // daqiqa: yoqilib-o'chadigan yuklar o'rtachalashsin

function checkImbalance(state, loads) {
  if (state.scene.phases < 3) return;
  const im = state.imbalance;
  im.window = [...(im.window ?? []).slice(-(WINDOW - 1)), loads];
  const mean = loads.map((_, p) => im.window.reduce((s, l) => s + l[p], 0) / im.window.length);
  const avg = mean.reduce((s, x) => s + x, 0) / mean.length;
  const imbalance = (Math.max(...mean) - Math.min(...mean)) / avg;
  im.value = imbalance;
  const level = im.window.length < WINDOW ? 'green' : imbalance >= 0.8 ? 'red' : imbalance >= 0.65 ? 'yellow' : 'green';
  // Bir daqiqalik sakrash emas: holat 10 daqiqa davom etsa signal.
  im.count = level === 'green' ? 0 : im.count + 1;
  // Signal faqat holat 1 soat davomida me'yorda tursa bekor qilinadi (sakrab turgan yuk xabar yog'dirmasin).
  im.quiet = imbalance < 0.5 ? (im.quiet ?? 0) + 1 : 0;
  if (im.quiet >= 60) im.level = 'green';
  if (level === 'green') return;
  if (im.count < 10 || level === im.level || (im.level === 'red' && level === 'yellow')) return;
  im.level = level;
  const fault = state.scene.faults.find((f) => f.phaseLoad && state.faults.has(f.id));
  const amps = mean.map((w) => Math.round(w / state.scene.voltage));
  message(state, level, '⚡ Fazalar nomutanosibligi',
    `O‘rtacha toklar (30 daq.): L1 ${amps[0]} A, L2 ${amps[1]} A, L3 ${amps[2]} A — farq ${Math.round(imbalance * 100)}%.`,
    fault?.why ?? 'Fazalar orasida yuk notekis taqsimlangan.', { device: 'phases' });
}

/** Bir daqiqa oldinga. O'lchagich ko'radigan qiymatlarni qaytaradi. */
export function tick(state) {
  state.t += MIN;
  const events = [];
  for (const d of state.devices) {
    if (state.t < d.nextMs) continue;
    d.on = !d.on;
    const jitter = 0.8 + 0.4 * state.random();
    d.nextMs = state.t + (d.on ? d.onMin : d.offMin) * jitter * MIN;
    if (d.on) {
      const msg = onStart(state, d);
      events.push({ device: d.id, on: true, watts: d.last.watts, msg });
    } else events.push({ device: d.id, on: false });
  }
  const loads = phaseLoads(state);
  checkImbalance(state, loads);
  const totalW = loads.reduce((s, x) => s + x, 0);
  return { t: state.t, totalW, loads, events };
}

/** Holat xulosasi (UI uchun): har qurilma darajasi va o'rganish holati. */
export function summary(state) {
  return state.devices.map((d) => ({
    id: d.id, name: d.name, icon: d.icon, on: d.on, level: d.level,
    learning: d.learned.length < LEARN ? `${d.learned.length}/${LEARN}` : null,
    faulty: Boolean(faultFor(state, d.id)),
  }));
}

export const clampPct = (x) => clamp(Math.round(x * 100), 0, 100);
