// Alert menejeri (spamga qarshi) va Mock xabarchi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dispatch, applyFeedback, emptyAlertState } from '../../hisoblagich/alerts/manager.js';
import { buildMessage, toPlainText } from '../../hisoblagich/alerts/message.js';
import { MockNotifier } from '../../hisoblagich/alerts/mock-notifier.js';

const H = 3600000;
const T = Date.parse('2026-06-01T00:00:00Z');
const alert = (level, extra = {}) => ({
  key: 'm:pump:short_cycling', deviceId: 'pump', deviceKind: 'pump', kind: 'short_cycling', category: 'device',
  level, risk: level === 'red' ? 75 : 55, reason: { startsLastHour: 12, typicalOnS: 40 }, ...extra,
});

/** Bir xil holatni har soatda baholaymiz va nechta xabar ketganini sanaymiz. */
function send(timeline, state = emptyAlertState()) {
  const out = [];
  for (const [hour, alerts] of timeline) {
    const result = dispatch(alerts, T + hour * H, state);
    state = result.state;
    out.push(...result.notifications.map((n) => ({ hour, why: n.why, level: n.alert.level })));
  }
  return { out, state };
}
const hours = (from, to, level) => Array.from({ length: to - from }, (_, i) => [from + i, [alert(level)]]);

test('cooldown ichida bir xil holat qayta yuborilmaydi (sariq 24 soat, qizil 6 soat)', () => {
  assert.deepEqual(send(hours(0, 24, 'yellow')).out.map((n) => n.hour), [0]);
  assert.deepEqual(send(hours(0, 13, 'red')).out.map((n) => n.hour), [0, 6, 12]);
});

test('tugagan hodisa haqida eslatma yuborilmaydi', () => {
  const over = alert('red', { reason: { ongoing: false } });
  assert.deepEqual(send([[0, [alert('red')]], [7, [over]]]).out.map((n) => n.hour), [0]);
});

test('daraja oshganda yangi xabar; pasayib qayta ko‘tarilish spam emas', () => {
  const { out } = send([[0, [alert('yellow')]], [1, [alert('red')]], [2, [alert('yellow')]], [3, [alert('red')]]]);
  assert.deepEqual(out.map((n) => [n.hour, n.why, n.level]), [[0, 'new', 'yellow'], [1, 'escalated', 'red']]);
});

test('sokin rejim sariqni to‘xtatadi, qizilni emas', () => {
  const muted = applyFeedback(emptyAlertState(), alert('yellow'), 'mute', T);
  assert.equal(dispatch([alert('yellow', { key: 'x' })], T + H, muted).notifications.length, 0);
  assert.equal(dispatch([alert('red', { key: 'y' })], T + H, muted).notifications.length, 1);
  assert.equal(dispatch([alert('yellow', { key: 'x' })], T + 9 * H, muted).notifications.length, 1);
});

test('"noto‘g‘ri signal" shu turdagi pragni ko‘taradi, qizil xavfsizlik signalini to‘xtatmaydi', () => {
  let state = emptyAlertState();
  for (let i = 0; i < 10; i++) state = applyFeedback(state, alert('yellow'), 'false', T);
  assert.equal(state.offsets['pump:short_cycling'], 20); // yuqori chegara
  assert.equal(dispatch([alert('yellow', { key: 'new' })], T + H, state).notifications.length, 0);
  const safety = alert('red', { key: 'new', category: 'safety', risk: 85 });
  assert.equal(dispatch([safety], T + H, state).notifications.length, 1);
});

test('"usta chaqirdim" dan keyin eslatma kelmaydi, lekin daraja oshsa keladi', () => {
  let { state } = send([[0, [alert('yellow')]]]);
  state = applyFeedback(state, alert('yellow'), 'electrician', T);
  assert.equal(send(hours(25, 70, 'yellow'), state).out.length, 0);
  assert.equal(send([[30, [alert('red')]]], state).out.length, 1);
});

test('xabar tuzilishi va Mock xabarchi', async () => {
  const message = buildMessage(alert('red'), 'Quduq nasosi');
  assert.ok(!message.actions.includes('mute'));
  assert.ok(buildMessage(alert('yellow')).actions.includes('mute'));
  const text = toPlainText(message);
  assert.match(text, /^🔴 Quduq nasosi/);
  assert.match(text, /Bu tashxis emas/);
  const notifier = new MockNotifier();
  assert.deepEqual(await notifier.send('demo', message), { status: 'sent' });
  assert.equal(notifier.outbox.length, 1);
});
