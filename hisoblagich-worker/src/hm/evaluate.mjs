// Serverdagi tahlil. 14 kunlik xom ma'lumotni har safar qayta o'qimaslik uchun:
//   - xom o'qishlardan faqat oxirgi oyna (2 soat, ochiq sikl bo'lsa 13 soatgacha) olinadi,
//   - eskiroq sikllar `hm_events` dan, soatlik sarf `hm_readings_hourly` dan olinadi.
// Dvigatel brauzer demosidagi bilan aynan bir xil.
import { extract, evaluate, explain, CONFIG } from '../../../hisoblagich/engine/index.js';
import { CATALOG } from '../../../hisoblagich/engine/catalog.js';
import { dispatch, emptyAlertState } from '../../../hisoblagich/alerts/manager.js';
import { buildMessage } from '../../../hisoblagich/alerts/message.js';

const MIN = 60000;
const HOUR = 3600000;
const WINDOW_MIN_MS = 2 * HOUR;
const WINDOW_MAX_MS = 13 * HOUR;
const CUT_MARGIN_MS = 15 * MIN; // oyna boshidagi chala sikllar qayta yozilmaydi
const STALE_MS = HOUR;          // bundan eski ma'lumot (qayta yuklash) bo'yicha xabar yuborilmaydi
const SHORT = { powerW: 'quvvat', onS: 'davr', heatS: 'isitish', duty: 'ish ulushi', startS: 'start' };

const toCycle = ([onMs, offMs, deviceId, features]) => ({
  ...features, onMs, offMs, deviceId, load: CATALOG[features.kind]?.load ?? null,
});
const toRow = ({ onMs, offMs, deviceId, load, ...features }) => [onMs, offMs ?? null, deviceId, features];

function registryOf(devices) {
  return devices.filter((d) => CATALOG[d.kind]).map((d) => {
    const registered = d.nominal_w ?? CATALOG[d.kind].nominalW;
    // Yeyilish bilan quvvat asta siljiydi: so'nggi sikllar medianasi, ro'yxatdagidan ±40 % doirasida.
    const nominalW = d.recent_w ? Math.min(registered * 1.4, Math.max(registered * 0.6, d.recent_w)) : registered;
    return { id: d.key, kind: d.kind, label: d.label ?? undefined, confirmed: d.confirmed, ageYears: d.age_years ?? undefined, nominalW };
  });
}

function hourlyOf(rows, intervalS) {
  const hours = new Map();
  for (const [hourMs, , n, sumP, minP] of rows) {
    const coveredS = Math.min(3600, n * intervalS);
    const bucket = hours.get(hourMs) ?? { hourMs, wh: 0, coveredS: 0, minW: 0 };
    bucket.wh += ((sumP / n) * coveredS) / 3600;
    bucket.coveredS = Math.max(bucket.coveredS, coveredS);
    bucket.minW += minP;
    hours.set(hourMs, bucket);
  }
  return [...hours.values()].sort((a, b) => a.hourMs - b.hourMs);
}

/** Oyna sikllari + bazadagi eski sikllar → dvigatel kutadigan "extraction". */
export function assemble({ ctx, data, windowFrom, registry }) {
  const meterId = ctx.public_id;
  const readings = data.readings.map(([ms, key, p, v, f, pf]) => ({
    meterId, ts: new Date(ms).toISOString(), p_w: p, v_v: v ?? undefined, f_hz: f ?? undefined, pf: pf ?? undefined,
    deviceId: key || undefined,
  }));
  const recent = extract(readings, { registry, meterId });
  const intervalS = recent.intervalS ?? ctx.interval_s ?? 60;
  // Yangi hisoblagichda oyna boshida kesish shart emas.
  const cut = recent.firstMs != null && recent.firstMs > windowFrom + CUT_MARGIN_MS ? windowFrom : windowFrom + CUT_MARGIN_MS;

  const older = data.events.map(toCycle).filter((c) => c.onMs < cut);
  const closed = [];
  for (const cycle of older) {
    if (cycle.offMs != null) continue;
    const match = recent.cycles.find((x) => x.deviceId === cycle.deviceId && Math.abs(x.onMs - cycle.onMs) <= MIN && x.offMs != null);
    if (match) Object.assign(cycle, { offMs: match.offMs, closedBy: match.closedBy });
    else if (cycle.onMs < windowFrom) Object.assign(cycle, { offMs: windowFrom, closedBy: 'gap' }); // kuzatib bo'lmadi
    else continue;
    closed.push(toRow(cycle));
  }
  const fresh = recent.cycles.filter((c) => c.onMs >= cut);
  const cycles = [...older, ...fresh].sort((a, b) => a.onMs - b.onMs);
  const hourly = hourlyOf(data.hourly, intervalS);

  const extraction = {
    ...recent,
    cycles,
    hourly,
    firstMs: hourly[0] ? Math.min(hourly[0].hourMs, recent.firstMs ?? hourly[0].hourMs) : recent.firstMs,
    rSamples: recent.mode === 'aggregate'
      ? cycles.filter((c) => c.rEst != null && c.powerW >= CONFIG.rules.looseContact.minStepW && Math.abs(c.rEst) < 5)
        .map((c) => ({ ms: c.onMs, ohm: c.rEst }))
      : [],
  };
  const last = readings.at(-1);
  const reading = last
    ? { p_w: data.readings.filter((r) => r[0] === data.readings.at(-1)[0]).reduce((s, r) => s + r[2], 0), v_v: last.v_v ?? null }
    : null;
  return { extraction, cut, fresh: fresh.map(toRow), closed, reading };
}

function snapshotOf(result, alerts, reading, at) {
  return {
    at_ms: at,
    quality: { tier: result.quality.tier, label: result.quality.label, explain: result.quality.explain },
    learning: result.learning,
    reading,
    devices: result.quality.nilm ? result.devices.map((d) => {
      const metric = [...d.metrics].sort((a, b) => Number(b.anomalous) - Number(a.anomalous))[0];
      return {
        key: d.id, label: d.label, kind: d.kind, level: d.level, risk: d.risk, running: d.running, ready: d.learning.ready,
        metric: metric ? `${SHORT[metric.feature]}: ${metric.changePct >= 0 ? '+' : ''}${metric.changePct} %` : null,
      };
    }) : [],
    alerts: alerts.map((a) => ({ level: a.level, risk: a.risk, text: a.text, since: a.reason.sinceTs ?? null })),
  };
}

/** Egasiga yuboriladiganlarni tanlaydi va yuboradi. Telegram xatosi tahlilni to'xtatmaydi. */
async function notify({ db, notifier, meter, ctx, result, ids, labels, at }) {
  const before = { ...emptyAlertState(), ...ctx.alert_state, mutedUntilMs: ctx.owner.muted_until_ms ?? 0 };
  const { notifications, state } = dispatch(result.alerts, at, before);
  if (!notifications.length) return;
  const log = [];
  let unlink = false;
  for (const { alert } of notifications) {
    const outcome = unlink
      ? { status: 'failed', error: 'bot bloklangan' }
      : await notifier.send(ctx.owner.chat_id, { ...buildMessage(alert, labels.get(alert.deviceId)), ref: ids[alert.key] });
    log.push({ alert_id: ids[alert.key], channel: notifier.channel, status: outcome.status, error: outcome.error ?? null });
    if (outcome.status !== 'sent') {
      // Yetib bormagan xabar "yuborilgan" hisoblanmaydi — keyingi tahlilda qayta uriniladi.
      if (before.sent[alert.key]) state.sent[alert.key] = before.sent[alert.key];
      else delete state.sent[alert.key];
      if (outcome.blocked) unlink = true;
    }
  }
  await db.rpc('hm_save_notify', { p_meter: meter, p_alert_state: state, p_log: log, p_unlink: unlink });
}

/**
 * @returns {Promise<object|null>} null — hali vaqti kelmagan (yoki boshqa so'rov tahlil qilyapti)
 */
export async function runEvaluation(meter, { db, notifier, now = Date.now(), gapS = 300 }) {
  const ctx = await db.rpc('hm_claim_eval', { p_meter: meter, p_gap_s: gapS });
  if (!ctx) return null;
  const at = Math.min(now, ctx.last_reading_ms);
  // Sekin hisoblagichda intervalni aniqlash uchun kamida 30 ta o'qish kerak.
  const base = Math.max(WINDOW_MIN_MS, 30000 * (ctx.interval_s ?? 0));
  const openFor = ctx.open_since_ms ? at - ctx.open_since_ms + 10 * MIN : 0;
  // Qurilma oflayn bo'lib, keyin to'plab yuborsa, oyna oxirgi tahlildan beri hammasini qamraydi (13 soatgacha).
  const unseen = ctx.engine_state.until ? at - ctx.engine_state.until + 20 * MIN : 0;
  const windowFrom = at - Math.min(WINDOW_MAX_MS, Math.max(base, openFor, unseen));
  const data = await db.rpc('hm_load', { p_meter: meter, p_window_ms: windowFrom, p_history_ms: at - 15 * 24 * HOUR });

  const registry = registryOf(ctx.devices);
  const { extraction, cut, fresh, closed, reading } = assemble({ ctx, data, windowFrom, registry });
  const state = {
    baselines: Object.fromEntries(ctx.devices.filter((d) => d.baseline).map((d) => [d.key, d.baseline])),
    active: ctx.engine_state.active ?? {},
    rBaseline: ctx.engine_state.rBaseline ?? null,
  };
  const result = evaluate(extraction, { now: at, registry, state });

  const labels = new Map(result.devices.map((d) => [d.id, d.label]));
  const alerts = result.alerts.map((a) => ({
    key: a.key, device: a.deviceId, kind: a.kind, level: a.level, risk: a.risk, reason: a.reason,
    text: explain(a, labels.get(a.deviceId)),
  })).filter((a) => a.level !== 'green');

  const ids = await db.rpc('hm_save_eval', {
    p_meter: meter,
    p_cut_ms: cut,
    p_events: fresh,
    p_closed: closed,
    p_engine_state: { active: result.state.active, rBaseline: result.state.rBaseline, until: at },
    p_baselines: result.state.baselines,
    p_snapshot: snapshotOf(result, alerts, reading, at),
    p_alerts: alerts,
    p_interval: extraction.intervalS,
  });

  if (ctx.owner?.chat_id && now - at <= STALE_MS) {
    await notify({ db, notifier, meter, ctx, result, ids, labels, at });
  }
  return { at, alerts };
}
