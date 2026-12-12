// "Real hisoblagich ulash" bo'limi: ulash yo'li, API formati, ma'lumot sifati, CSV sinovi, adapterlar.
import { h, stamp } from './dom.js';
import { deviceFields, readDevices } from './device-fields.js';
import { ADAPTERS } from '../adapters/index.js';
import { MAX_DAYS } from './csv-analysis.js';
import { describeQuality, DISCLAIMER, LEVEL_TEXT } from '../engine/index.js';
import { simulate } from '../sim/simulator.js';
import { SAMPLE_HOUSE } from '../sim/house.js';
import { apiUrl, serverReady, botLink } from '../sozlama.js';

const INGEST = () => (serverReady() ? apiUrl('/api/ingest') : '<server-manzili>/api/ingest');

const ICON = { green: '🟢', yellow: '🟡', red: '🔴' };
const MAX_BYTES = 20 * 1024 * 1024;
const HOUR = 3600000;

const card = (title, ...children) => h('section', { class: 'hm-card' }, h('h2', { text: title }), ...children);
const code = (text) => h('code', { class: 'kb-code', text });
const table = (head, rows) => h('div', { class: 'hm-scroll' }, h('table', {},
  h('thead', {}, h('tr', {}, head.map((t) => h('th', { scope: 'col', text: t })))),
  h('tbody', {}, rows.map((row) => h('tr', {}, row.map((t) => h('td', { text: t })))))));

function connectCard() {
  return card('Qanday ulanadi',
    h('ol', {},
      h('li', { text: 'O‘lchaydigan qurilma o‘rnatiladi: aqlli rozetka (eng oson va aniq yo‘l) yoki shchitdagi o‘lchagich. Shchit ichidagi ishni elektrik bajaradi; ta’minotchining hisoblagich plombasiga tegmang.' }),
      h('li', { text: 'Kabinetda hisoblagich qo‘shib, API kalit olasiz.' }),
      h('li', { text: 'Qurilma yoki shlyuz o‘qishlarni serverning /api/ingest manziliga yuboradi (server — Cloudflare Worker).' }),
      h('li', { text: 'Ogohlantirishlar uchun kabinetda Telegramni ulaysiz.' })),
    h('a', { class: 'hm-btn hm-btn-primary', href: '/hisoblagich/kabinet/', text: 'Kabinet: API kalit yaratish →' }));
}

/** "Hisoblagichingizni ro'yxatdan o'tkazing": sayt yoki Telegram — ikkalasi bir xil hisob ochadi. */
function registerCard() {
  const tg = botLink('royxat');
  return h('section', { class: 'hm-card', id: 'royxat' },
    h('h2', { text: 'Hisoblagichingizni ro‘yxatdan o‘tkazing' }),
    h('p', { text: 'Ikki yo‘l bor, natija bir xil: hisob, hisoblagich va uning API kaliti. Ogohlantirishlar faqat Telegramga keladi.' }),
    h('ol', {},
      h('li', null, h('b', { text: 'Saytda: ' }), 'kabinetda login va parol bilan hisob oching, hisoblagich qo‘shing va “Telegramga ulash” tugmasini bosing.'),
      h('li', null, h('b', { text: 'Telegramda: ' }), 'botga /royxat yozing, rozilik bering va raqamingizni ulashing — API kalit shu chatda keladi.')),
    h('div', { class: 'kb-actions' },
      h('a', { class: 'hm-btn hm-btn-primary', href: '/hisoblagich/kabinet/', text: 'Saytda ro‘yxatdan o‘tish' }),
      tg ? h('a', { class: 'hm-btn', href: tg, target: '_blank', rel: 'noopener', text: 'Telegramda ro‘yxatdan o‘tish' })
        : h('span', { class: 'hm-sub', text: 'Telegram bot tez orada ulanadi.' })));
}

function apiCard() {
  const example = [
    `curl -X POST ${INGEST()} \\`,
    '  -H "Authorization: Bearer $HM_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \'[{"ts":"2026-12-09T09:00:00Z","p_w":350,"v_v":221},',
    '       {"ts":"2026-12-09T09:00:05Z","p_w":2210,"v_v":217}]\'',
  ].join('\n');
  return card('O‘qish yuborish: POST /api/ingest',
    table(['Maydon', 'Majburiy', 'Ma’nosi'], [
      ['ts', 'ha', 'vaqt, ISO 8601, zonasi bilan (Z yoki +05:00)'],
      ['p_w', 'ha', 'aktiv quvvat, Vt'],
      ['v_v', 'yo‘q', 'kuchlanish, V — tarmoq va kontakt signallari uchun'],
      ['i_a', 'yo‘q', 'tok, A'],
      ['f_hz', 'yo‘q', 'chastota, Hz'],
      ['deviceId', 'yo‘q', 'aqlli rozetka: qaysi qurilma (kabinetdagi tur nomi, masalan fridge)'],
    ]),
    code(example),
    code('{"accepted":2,"inserted":2,"duplicates":0,"rejected":[]}'),
    h('ul', { class: 'hm-limits' },
      h('li', { text: 'Bitta so‘rovda 500 tagacha o‘qish, bir daqiqada 60 tagacha so‘rov.' }),
      h('li', { text: 'Takroriy yuborish zarar qilmaydi; kechikkan va tartibsiz o‘qishlar qabul qilinadi.' }),
      h('li', { text: '30 kundan eski va kelajakdagi o‘qishlar rad etiladi, sababi javobda qaytadi.' })));
}

function qualityCard() {
  const rows = [[1, '1 s'], [5, '5 s'], [10, '10 s'], [60, '1 daqiqa'], [900, '15 daqiqa'], [3600, '1 soat']].map(([seconds, name]) => {
    const quality = describeQuality(seconds);
    return [name, quality.label.split(': ')[1], quality.explain];
  });
  return card('Ma’lumot sifati: qancha tez-tez yuborish kerak',
    table(['Oraliq', 'Aniqlik', 'Nima ko‘rinadi'], rows),
    h('p', { class: 'hm-sub', text: 'Oddiy hisoblagich soatiga bir marta kWh yozsa, kompressor sikllarini ko‘rib bo‘lmaydi. Tavsiya: 10 soniya yoki tezroq.' }));
}

/* ---------- CSV sinovi ---------- */

function sample() {
  const day = Math.floor(Date.now() / (24 * HOUR)) * 24 * HOUR - 24 * HOUR; // kecha, 05:00 Toshkent = 00:00 UTC
  const { readings } = simulate({
    startMs: day, endMs: day + 8 * HOUR, intervalS: 10, seed: 7, house: SAMPLE_HOUSE,
    faults: [{ type: 'iron.leftOn', strength: 1, startMs: day + 4 * HOUR }],
  });
  return ['ts,p_w,v_v', ...readings.map((r) => `${r.ts},${r.p_w},${r.v_v}`)].join('\n');
}

function download(text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  h('a', { href: url, download: 'hisoblagich-namuna.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function resultView({ analysis, errorCount, errors, assumedTz }) {
  const rejected = errorCount > 0 && h('details', {}, h('summary', { text: `Yaroqsiz qatorlar: ${errorCount}` }),
    h('ul', {}, errors.map((e) => h('li', { text: `${e.line}-qator: ${e.reason}` }))));
  if (!analysis) return [h('p', { text: 'Yaroqli o‘qish topilmadi.' }), rejected];
  const { quality, learning } = analysis;
  return [
    h('h3', { text: `Ma’lumot sifati: ${quality.label}` }),
    h('p', { class: 'hm-sub', text: quality.explain }),
    h('p', { text: `${analysis.count} ta o‘qish · ${stamp(analysis.firstMs)} — ${stamp(analysis.lastMs)} · uzilishlar: ${analysis.gaps} · takrorlar: ${analysis.duplicates}${analysis.mode === 'submeter' ? ' · aqlli rozetka rejimi' : ''}` }),
    analysis.skippedOld > 0 && h('p', { class: 'hm-sub', text: `Faqat oxirgi ${MAX_DAYS} kun tahlil qilindi (${analysis.skippedOld} ta eski o‘qish o‘tkazib yuborildi).` }),
    assumedTz && h('p', { class: 'hm-sub', text: 'Faylda vaqt zonasi yo‘q: Toshkent vaqti (UTC+5) deb olindi.' }),
    !learning.ready && h('p', { class: 'hm-learning', text: `O‘rganish davri: ${learning.days}/${learning.needDays} kun. Hozircha faqat xavfsizlik va tarmoq qoidalari ishlaydi, qurilma me’yoridan og‘ish aniqlanmaydi.` }),
    h('h4', { text: 'Shu davrdagi signallar' }),
    analysis.episodes.length
      ? h('ul', { class: 'hm-alerts' }, analysis.episodes.map((e) => h('li', { class: `hm-alert is-${e.level}` },
        h('b', { text: `${ICON[e.level]} ${e.text.title}` }),
        h('p', { text: `${stamp(e.firstMs)} dan: ${e.text.observed}` }),
        h('p', { text: e.text.advice }))))
      : h('p', { text: '🟢 Signal chiqmadi. Bu qurilmalar sog‘lom degan kafolat emas.' }),
    analysis.devices.length > 0 && [h('h4', { text: 'Aniqlangan qurilmalar' }),
      table(['Qurilma', 'Sikllar', 'Davr oxiridagi xavf'], analysis.devices.map((d) => [d.label, String(d.cycles), `${ICON[d.level]} ${LEVEL_TEXT[d.level]} (${d.risk}/100)`]))],
    rejected,
    h('p', { class: 'hm-disclaimer', text: DISCLAIMER }),
  ].flat();
}

function csvCard() {
  const result = h('div', { class: 'hm-result', role: 'status' });
  const file = h('input', { type: 'file', name: 'file', accept: '.csv,.txt,text/csv' });
  const controls = [];
  let worker = null;

  const say = (text) => result.replaceChildren(h('p', { text }));
  const busy = (on) => controls.forEach((c) => { c.disabled = on; });

  function analyze(text, registry) {
    busy(true);
    result.replaceChildren(h('p', {}, h('span', { class: 'hm-spinner', 'aria-hidden': 'true' }), ' Tahlil qilinmoqda…'));
    const done = (show) => {
      worker.terminate();
      worker = null;
      busy(false);
      show();
    };
    worker = new Worker(new URL('./csv-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => done(() => (data.ok ? result.replaceChildren(...resultView(data).filter(Boolean)) : say(data.error)));
    worker.onerror = () => done(() => say('Tahlil ishga tushmadi. Sahifani yangilab qayta urinib ko‘ring.'));
    worker.postMessage({ text, registry });
  }

  const form = h('form', { class: 'hm-csv' },
    h('label', {}, 'CSV fayl (ustunlar: ts, p_w, ixtiyoriy v_v, i_a, f_hz, deviceId)', file),
    h('details', {}, h('summary', { text: 'Uyingizdagi qurilmalar (ixtiyoriy, aniqlikni oshiradi)' }),
      deviceFields([], 'Belgilanmasa, dastur o‘zi taxmin qiladi')),
    h('div', { class: 'kb-actions' },
      h('button', { type: 'submit', class: 'hm-btn hm-btn-primary', text: 'Faylni tahlil qilish' }),
      h('button', { type: 'button', class: 'hm-btn', text: 'Namunani sinab ko‘rish', onclick: () => analyze(sample(), SAMPLE_HOUSE.devices) }),
      h('button', { type: 'button', class: 'hm-btn', text: 'Namuna CSV yuklab olish', onclick: () => download(sample()) })));
  controls.push(...form.querySelectorAll('button'));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const [chosen] = file.files;
    if (!chosen) return say('Avval CSV faylni tanlang.');
    if (chosen.size > MAX_BYTES) return say('Fayl 20 MB dan katta. Davrni qisqartirib saqlang.');
    const registry = readDevices(form).map((d) => ({ id: d.kind, kind: d.kind, nominalW: Number(d.nominalW) || undefined, ratedPf: Number(d.ratedPf) || undefined }));
    return analyze(await chosen.text(), registry);
  });

  return card('CSV faylni sinab ko‘rish',
    h('p', { text: 'Fayl faqat shu brauzerda tahlil qilinadi va hech qayerga yuborilmaydi.' }),
    form, result,
    h('details', {}, h('summary', { text: 'Faylni serverga yuborish (dasturchilar uchun)' }),
      h('p', { text: 'Repodagi vosita; kalit HM_API_KEY muhit o‘zgaruvchisidan olinadi:' }),
      code(`node hisoblagich-worker/tools/csv-yubor.mjs fayl.csv --url ${INGEST()}`),
      h('p', { class: 'hm-sub', text: 'Server tahlili jonli oqim uchun: bir yo‘la yuborilgan eski davrdan faqat oxirgi soatlari qurilma darajasida tahlil qilinadi. Tarixni tahlil qilish uchun yuqoridagi brauzer sinovidan foydalaning.' })));
}

function adaptersCard() {
  return card('Manba adapterlari',
    h('ul', { class: 'hm-alerts hm-adapters' }, ADAPTERS.map((a) => h('li', { class: 'hm-alert' },
      h('b', { text: a.label }), ' ',
      h('span', { class: `hm-badge ${a.status === 'ready' ? 'is-green' : 'is-yellow'}`, text: a.status === 'ready' ? 'tayyor' : 'rejada' }),
      h('p', { text: a.note })))));
}

export function render(root) {
  root.replaceChildren(registerCard(), connectCard(), apiCard(), qualityCard(), csvCard(), adaptersCard());
}
