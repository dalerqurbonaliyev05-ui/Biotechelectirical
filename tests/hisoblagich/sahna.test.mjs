// Simulyatsiya sahnasi (sim/sahna.js): soxta signal yo'q, nosozlik to'g'ri odamga yetadi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, createScene, setFault, tick, summary } from '../../hisoblagich/sim/sahna.js';

const DAY_MIN = 24 * 60;
function run(kind, { seed, fault, at = 600, minutes = DAY_MIN }) {
  const s = createScene(kind, { seed });
  for (let i = 0; i < minutes; i++) {
    if (fault && i === at) setFault(s, fault, true);
    tick(s);
  }
  return s;
}

test('sahna: nosozliksiz bir sutkada hech kimga xabar ketmaydi (10 xil tasodif)', () => {
  for (const kind of Object.keys(SCENES)) {
    for (let seed = 1; seed <= 10; seed++) {
      assert.equal(run(kind, { seed }).messages.length, 0, `${kind} seed=${seed}`);
    }
  }
});

test('sahna: har bir uy nosozligi aniqlanadi va faqat uy egasiga boradi', () => {
  for (const f of SCENES.uy.faults) {
    const s = run('uy', { seed: 7, fault: f.id });
    assert.ok(s.messages.length >= 1, f.id);
    const first = s.messages[0];
    assert.equal(first.device, f.device);
    assert.equal(first.level, 'yellow', 'avval sariq');
    assert.deepEqual(first.to, ['Uy egasi']);
    assert.ok(first.t > s.startMs + 600 * 60000, 'nosozlikdan keyin');
    assert.ok(s.messages.length <= 3, `${f.id}: xabar yog'ilmasin (${s.messages.length})`);
  }
});

test('sahna: korxonada sariq — bosh muhandisga, qizil — muhandis va navbatchi elektrikka', () => {
  for (const f of SCENES.korxona.faults) {
    const s = run('korxona', { seed: 3, fault: f.id });
    assert.ok(s.messages.length >= 1, f.id);
    for (const m of s.messages) {
      assert.deepEqual(m.to, m.level === 'red' ? ['Bosh muhandis', 'Navbatchi elektrik'] : ['Bosh muhandis'], f.id);
    }
    assert.ok(s.messages.length <= 3, `${f.id}: ${s.messages.length}`);
  }
  const phase = run('korxona', { seed: 3, fault: 'phase-load' });
  assert.equal(phase.messages.at(-1).level, 'red');
  assert.match(phase.messages.at(-1).observed, /L3 \d+ A/);
});

test('sahna: o‘rganish holati ko‘rinadi, nosozlik o‘chirilsa qurilma me’yorga qaytadi', () => {
  const s = createScene('uy', { seed: 2 });
  tick(s);
  assert.ok(summary(s).every((d) => d.learning === '0/5' || d.learning === '1/5'));
  for (let i = 0; i < 600; i++) tick(s);
  assert.equal(summary(s).find((d) => d.id === 'ac').learning, null, 'o‘rganib bo‘ldi');
  setFault(s, 'ac-filter', true);
  for (let i = 0; i < 900; i++) tick(s);
  assert.notEqual(summary(s).find((d) => d.id === 'ac').level, 'green');
  setFault(s, 'ac-filter', false);
  for (let i = 0; i < 900; i++) tick(s);
  assert.equal(summary(s).find((d) => d.id === 'ac').level, 'green');
  assert.throws(() => setFault(s, 'yoq', true));
});
