// Demo sessiyasi: simulyator → dvigatel → alert menejeri. DOM'ga bog'liq emas (Worker va testda ishlaydi).
// Vaqt qadami qat'iy panjarada (o'tmish — soatlik, jonli qism — 5 daqiqalik), shuning uchun
// orqaga qaytarish natijani qayta hosil qiladi.
import { extract, evaluate, emptyState, explain, CONFIG } from '../engine/index.js';
import { simulate } from '../sim/simulator.js';
import { SAMPLE_HOUSE, SUMMER_HOUSE } from '../sim/house.js';
import { FAULTS } from '../sim/faults.js';
import { dispatch, applyFeedback, emptyAlertState } from '../alerts/manager.js';
import { buildMessage } from '../alerts/message.js';
import { DAY, HOUR } from '../engine/util.js';

const MIN = 60000;
const TZ = CONFIG.tzOffsetMin * MIN;
export const localMidnight = (ms) => Math.floor((ms + TZ) / DAY) * DAY - TZ;

/** Namunaviy uylar. Egalari va raqamlar to'qima; to'liq raqam hech qayerda saqlanmaydi. */
export const HOUSES = {
  'uy-1': { house: SAMPLE_HOUSE, title: '1-uy: kvartira', owner: 'Daler', phone: '+998 90 *** ** 12', seed: 7 },
  'uy-2': { house: SUMMER_HOUSE, title: '2-uy: hovli, konditsioner bilan', owner: 'Madina', phone: '+998 93 *** ** 47', seed: 11 },
};

/** Aqlli rozetka qo'yiladigan qurilmalar (plita va kir mashinasi to'g'ridan ulangan deb olinadi). */
const PLUGGED = new Set(['fridge', 'pump', 'kettle', 'boiler', 'microwave', 'iron', 'ac']);

export function faultOptions(houseId, source) {
  const kinds = new Set(HOUSES[houseId].house.devices.filter((d) => source !== 'submeter' || PLUGGED.has(d.kind)).map((d) => d.kind));
  return Object.entries(FAULTS)
    .filter(([type, f]) => kinds.has(f.kind) || f.kind === 'grid' || (type === 'house.looseContact' && source !== 'submeter'))
    .map(([type, f]) => ({ type, label: f.label, rampHours: f.rampHours }));
}

/** t massivida `ms` dan katta birinchi element indeksi. */
function after(t, ms) {
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= ms) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export class Session {
  /**
   * @param {object} options
   * @param {string} options.houseId
   * @param {'aggregate'|'submeter'} [options.source]
   * @param {number} [options.intervalS]
   * @param {number} options.todayMs  mahalliy (Toshkent) yarim tun
   * @param {Record<string,{label?:string, confirmed?:boolean}>} [options.names]
   */
  constructor({ houseId = 'uy-1', source = 'aggregate', intervalS, todayMs, names = {} }) {
    const info = HOUSES[houseId];
    this.houseId = houseId;
    this.info = info;
    this.source = source;
    this.intervalS = intervalS ?? (source === 'submeter' ? 10 : 5);
    this.house = {
      ...info.house,
      devices: info.house.devices.filter((d) => source !== 'submeter' || PLUGGED.has(d.kind)),
    };
    this.registry = this.house.devices.map((d) => ({ ...d, ...names[d.id] }));
    this.historyStart = todayMs - (source === 'submeter' ? 5 : 6) * DAY;
    this.liveStart = todayMs + 7 * HOUR;
    this.horizon = todayMs + 2 * DAY;
    this.maxEnd = todayMs + 12 * DAY;
    this.faults = [];
    this.actions = []; // egasining javoblari — orqaga qaytarilganda qayta qo'llanadi
    this.nextFaultId = 1;
    this.build();
    this.replayTo(this.liveStart);
  }

  build() {
    const { readings } = simulate({
      startMs: this.historyStart, endMs: this.horizon, intervalS: this.intervalS, seed: this.info.seed,
      house: { ...this.house, originMs: this.historyStart }, faults: this.faults, mode: this.source,
    });
    this.extraction = extract(readings, { registry: this.registry, meterId: this.house.meterId });

    // Grafik uchun ixcham qator (submeter rejimida rozetkalar yig'indisi).
    const t = [];
    const p = [];
    const v = [];
    let lastTs = null;
    for (const r of readings) {
      if (r.ts === lastTs) {
        p[p.length - 1] += r.p_w;
        continue;
      }
      lastTs = r.ts;
      t.push(Date.parse(r.ts));
      p.push(r.p_w);
      v.push(r.v_v);
    }
    this.series = { t, p, v };
  }

  nextStep(ms) {
    if (ms < this.liveStart) return Math.min(ms + HOUR, this.liveStart);
    return this.liveStart + (Math.floor((ms - this.liveStart) / (5 * MIN)) + 1) * 5 * MIN;
  }

  evaluateAt(ms) {
    return evaluate(this.extraction, { now: ms, registry: this.registry, state: this.state });
  }

  /** Xabar faqat jonli qismda yuboriladi: o'tmish — o'rganish uchun. */
  notify(result, ms) {
    if (ms < this.liveStart) return;
    const { notifications, state } = dispatch(result.alerts, ms, this.alertState);
    this.alertState = state;
    for (const { alert, why } of notifications) {
      this.messages.push({
        id: `${alert.key}@${ms}`, atMs: ms, why, alert,
        message: buildMessage(alert, this.labelOf(alert.deviceId)), answered: null,
      });
    }
  }

  commit(ms) {
    const result = this.evaluateAt(ms);
    this.state = result.state;
    for (const a of this.actions) {
      if (a.atMs > this.committed && a.atMs <= ms) this.applyAction(a);
    }
    this.notify(result, ms);
    this.committed = ms;
  }

  replayTo(target) {
    this.state = emptyState();
    this.alertState = emptyAlertState();
    this.messages = [];
    this.committed = this.historyStart;
    this.now = this.historyStart;
    this.stepTo(target);
  }

  stepTo(target) {
    for (let ms = this.nextStep(this.committed); ms <= target; ms = this.nextStep(ms)) this.commit(ms);
    this.now = target;
  }

  ensureData(target) {
    if (target <= this.horizon - HOUR || this.horizon >= this.maxEnd) return false;
    while (target > this.horizon - HOUR && this.horizon < this.maxEnd) this.horizon = Math.min(this.maxEnd, this.horizon + 2 * DAY);
    this.build();
    return true;
  }

  /** Simulyatsiya vaqtini oldinga (yoki orqaga) suradi. */
  seek(target) {
    const ms = Math.max(this.historyStart + HOUR, Math.min(target, this.maxEnd - HOUR));
    this.ensureData(ms);
    if (ms < this.now) {
      this.actions = this.actions.filter((a) => a.atMs <= ms);
      this.replayTo(ms);
    } else {
      this.stepTo(ms);
    }
  }

  inject(type, strength) {
    if (!FAULTS[type]) return;
    const fault = { id: this.nextFaultId++, type, strength: Math.max(0.1, Math.min(1, strength)), startMs: this.now };
    // Bir turdagi eski nosozlik almashtiriladi. O'tmish ma'lumoti o'zgarmaydi — holatni saqlaymiz.
    this.faults = [...this.faults.filter((f) => f.type !== type), fault];
    this.build();
  }

  removeFault(id) {
    this.faults = this.faults.filter((f) => f.id !== id);
    this.build();
    this.replayTo(this.now);
  }

  rename(deviceId, label, confirmed = true) {
    const device = this.registry.find((d) => d.id === deviceId);
    if (!device) return;
    if (label) device.label = label;
    else delete device.label;
    device.confirmed = confirmed;
  }

  labelOf(deviceId) {
    return this.registry.find((d) => d.id === deviceId)?.label;
  }

  applyAction({ alert, action, atMs, messageId }) {
    this.alertState = applyFeedback(this.alertState, alert, action, atMs);
    const message = this.messages.find((m) => m.id === messageId);
    if (message) message.answered = action;
  }

  feedback(messageId, action) {
    const message = this.messages.find((m) => m.id === messageId);
    if (!message || message.answered) return;
    const entry = { alert: message.alert, action, atMs: this.now, messageId };
    this.actions.push(entry);
    this.applyAction(entry);
  }

  /** UI uchun oddiy obyekt: hozirgi holat va [now − windowMs, now] grafigi. */
  snapshot(windowMs = 6 * HOUR, buckets = 360) {
    const result = this.evaluateAt(this.now);
    this.notify(result, this.now);
    const { t, p, v } = this.series;
    const end = after(t, this.now);
    const from = this.now - windowMs;

    const size = Math.max(this.intervalS * 1000, Math.ceil(windowMs / buckets));
    const series = [];
    let bucket = null;
    for (let i = after(t, from); i < end; i++) {
      const k = Math.floor(t[i] / size);
      if (!bucket || bucket.k !== k) {
        bucket = { k, t: t[i], p: 0, v: 0, n: 0 };
        series.push(bucket);
      }
      bucket.p += p[i];
      bucket.v += v[i];
      bucket.n++;
    }

    const dayStart = localMidnight(this.now);
    let todayWh = 0;
    for (let i = after(t, dayStart); i < end; i++) todayWh += (p[i] * this.intervalS) / 3600;

    const events = [];
    for (const c of this.extraction.cycles) {
      if (c.onMs < from || c.onMs > this.now) continue;
      events.push({ ms: c.onMs, deviceId: c.deviceId, kind: c.kind, powerW: Math.round(c.fullPowerW ?? c.powerW) });
    }

    const labels = new Map(result.devices.map((d) => [d.id, d.label]));
    return {
      now: this.now,
      historyStart: this.historyStart,
      liveStart: this.liveStart,
      atEnd: this.now >= this.maxEnd - HOUR,
      house: { id: this.houseId, title: this.info.title, owner: this.info.owner, phone: this.info.phone, meterId: this.house.meterId },
      source: this.source,
      intervalS: this.intervalS,
      quality: result.quality,
      learning: result.learning,
      dataFresh: result.dataFresh,
      reading: end ? { pW: p[end - 1], v: v[end - 1] } : null,
      todayKwh: todayWh / 1000,
      devices: result.devices,
      alerts: result.alerts.map((a) => ({ ...a, text: explain(a, labels.get(a.deviceId)) })),
      series: series.map((b) => ({ t: b.t, p: b.p / b.n, v: b.v / b.n })),
      bucketMs: size,
      windowMs,
      events,
      messages: this.messages.slice(-40).map(({ id, atMs, why, alert, message, answered }) => ({ id, atMs, why, deviceId: alert.deviceId, message, answered })),
      mutedUntilMs: this.alertState.mutedUntilMs > this.now ? this.alertState.mutedUntilMs : 0,
      faults: this.faults.map((f) => ({ ...f, label: FAULTS[f.type].label })),
    };
  }
}

/** Worker va zaxira (asosiy oqim) uchun bitta buyruq tili. */
export function createController() {
  let session = null;
  return function handle({ type, windowMs, ...args }) {
    if (type === 'start') session = new Session(args);
    else if (type === 'tick') session.seek(session.now + args.dtMs);
    else if (type === 'seek') session.seek(args.toMs);
    else if (type === 'inject') session.inject(args.faultType, args.strength);
    else if (type === 'removeFault') session.removeFault(args.id);
    else if (type === 'rename') session.rename(args.deviceId, args.label, args.confirmed);
    else if (type === 'feedback') session.feedback(args.messageId, args.action);
    return session.snapshot(windowMs);
  };
}
