// Katalog halolligi, matnlar va dvigatelning sofligi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { CATALOG, SOURCES, HOUSE_FACTS, DISCLAIMER, explain, levelOf } from '../../hisoblagich/engine/index.js';
import { FEATURE_INFO } from '../../hisoblagich/engine/features.js';
import { FAULTS } from '../../hisoblagich/sim/faults.js';

const facts = [...Object.values(CATALOG).flatMap((c) => c.facts), ...Object.values(HOUSE_FACTS).flat()];

test('har bir fakt ishonchliligi bilan; "documented" blog/forumga tayanmaydi', () => {
  const strong = new Set(Object.values(SOURCES).filter((s) => !['blog', 'forum'].includes(s.type)).map((s) => s.url));
  for (const f of facts) {
    assert.ok(['documented', 'heuristic'].includes(f.confidence), f.text);
    assert.equal(f.confidence, f.sources.some((u) => strong.has(u)) ? 'documented' : 'heuristic', f.text);
  }
});

test('kuzatiladigan xususiyatlar va nosozlik turlari katalogga mos', () => {
  for (const [kind, entry] of Object.entries(CATALOG)) {
    for (const m of entry.monitors) assert.ok(FEATURE_INFO[m.feature], `${kind}: ${m.feature}`);
    if (entry.monitors.length) assert.ok(entry.why && entry.advice, kind);
  }
  for (const f of Object.values(FAULTS)) assert.ok(CATALOG[f.kind] || ['house', 'grid'].includes(f.kind), f.kind);
});

test('matnlar: ogohlantirish bor, "aniq buziladi" deyilmaydi', () => {
  const alert = (kind, deviceKind, reason) => ({ kind, deviceKind, reason });
  const feature = { feature: 'duty', baseline: 0.37, current: 0.52, changePct: 41 };
  const samples = [
    alert('load_up', 'fridge', { features: [feature], days: 3 }),
    alert('run_warning', 'pump', { currentMin: 25 }),
    alert('run_too_long', 'iron', { currentMin: 47 }),
    alert('short_cycling', 'pump', { startsLastHour: 20, typicalOnS: 40 }),
    alert('dry_run', 'pump', { dropPct: 40, currentMin: 10 }),
    alert('voltage_low', 'grid', { extreme: 180, unit: 'V', currentMin: 12 }),
    alert('loose_contact', 'house', { baselineOhm: 0.3, currentOhm: 1.1, changePct: 260 }),
    alert('night_load_up', 'house', { current: 600, baseline: 200, unit: 'Vt', changePct: 200 }),
  ];
  for (const a of samples) {
    const text = explain(a);
    assert.equal(text.disclaimer, DISCLAIMER);
    for (const field of ['title', 'observed', 'why', 'advice']) {
      assert.ok(text[field], `${a.kind}.${field}`);
      assert.doesNotMatch(text[field], /undefined|NaN|null/, `${a.kind}.${field}`);
      assert.doesNotMatch(text[field], /aniq buzil|albatta buzil/i, `${a.kind}.${field}`);
    }
  }
  assert.match(explain(samples[2]).observed, /47 daqiqadan beri to‘xtovsiz yoniq/);
});

test('darajalar: 0–39 yashil, 40–69 sariq, 70–100 qizil', () => {
  assert.deepEqual([0, 39, 40, 69, 70, 100].map((r) => levelOf(r)), ['green', 'green', 'yellow', 'yellow', 'red', 'red']);
});

test('dvigatel sof: soat, tasodif, tarmoq va brauzer API’lariga bog‘liq emas', () => {
  const dir = new URL('../../hisoblagich/engine/', import.meta.url);
  for (const file of readdirSync(dir)) {
    const code = readFileSync(new URL(file, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(code, /Date\.now|new Date\(\)|Math\.random|\bfetch\(|\bwindow\.|\bdocument\.|localStorage|process\.env|from 'node:/, file);
  }
});
