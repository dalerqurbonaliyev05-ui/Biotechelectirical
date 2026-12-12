// Hisoblagich bo'limi: bir xil yuqori panel, faqat 4 yo'nalish, eski "loyiha" sahifasiga havola yo'q
// va ochiq fayllarda maxfiy narsa yo'q.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');

const PAGES = [
  'hisoblagich/index.html',
  'hisoblagich/dokon/index.html',
  'hisoblagich/qanday-ishlaydi/index.html',
  'hisoblagich/simulyatsiya/index.html',
  'hisoblagich/kabinet/index.html',
  'hisoblagich/dokon/admin/index.html',
  'hisoblagich/demo/index.html',
];
const ROUTES = ['/hisoblagich/dokon/', '/hisoblagich/qanday-ishlaydi/', '/hisoblagich/simulyatsiya/'];

const barOf = (html) => html.match(/<header class="hb-bar">[\s\S]*?<\/header>/)?.[0];
const normalize = (bar) => bar.replace(/ aria-current="page"/g, '').replace(/\s+/g, ' ');

test('bo‘lim: har sahifada bir xil panel — Do‘kon, Qanday ishlaydi, Simulyator va EnergyVibe', () => {
  const first = normalize(barOf(read(PAGES[0])));
  for (const page of PAGES) {
    const bar = barOf(read(page));
    assert.ok(bar, `${page}: panel yo‘q`);
    assert.equal(normalize(bar), first, `${page}: panel boshqalardan farq qiladi`);
    const links = [...bar.matchAll(/<a class="hb-|<a href="([^"]+)"/g)].map((m) => m[1]).filter(Boolean);
    assert.deepEqual(links, ROUTES, `${page}: menyuda faqat 3 bo‘lim`);
    assert.ok(bar.includes('class="hb-home" href="/"'), `${page}: EnergyVibe'ga qaytish`);
    assert.ok(read(page).includes('/hisoblagich/ui/bar.css'), `${page}: bar.css`);
  }
});

test('bo‘lim: joriy sahifa menyuda belgilangan', () => {
  for (const [page, href] of [['hisoblagich/dokon/index.html', ROUTES[0]], ['hisoblagich/qanday-ishlaydi/index.html', ROUTES[1]], ['hisoblagich/simulyatsiya/index.html', ROUTES[2]]]) {
    assert.ok(barOf(read(page)).includes(`<a href="${href}" aria-current="page">`), page);
  }
});

test('bo‘lim: bosh sahifada uchta modul, eski loyiha sahifasi yo‘q va yo‘naltirilgan', () => {
  const hub = read('hisoblagich/index.html');
  const mods = [...hub.matchAll(/<a class="hb-mod" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(mods, ROUTES);
  assert.ok(!existsSync(new URL('hisoblagich/loyiha/index.html', ROOT)));
  for (const page of PAGES) assert.ok(!read(page).includes('/hisoblagich/loyiha/'), `${page}: eski havola`);
  const redirects = JSON.parse(read('vercel.json')).redirects;
  assert.ok(redirects.some((r) => r.source === '/hisoblagich/loyiha/' && r.destination === '/hisoblagich/qanday-ishlaydi/'));
});

test('qanday ishlaydi: ulanish animatsiyasi to‘liq (8 qadam, korxona shiti, simlar jadvali)', () => {
  const page = read('hisoblagich/qanday-ishlaydi/index.html');
  assert.equal([...page.matchAll(/\{t:"/g)].length, 8, '8 ta qadam');
  for (const id of ['id="sx"', 'id="korxona"', 'id="tbl"', 'id="flowsteps"']) assert.ok(page.includes(id), id);
  assert.ok(!page.includes('claude:search'));
});

test('do‘kon: taxminiy rasmlar bor', () => {
  for (const name of ['uy', 'korxona', 'rozetka']) {
    const svg = read(`hisoblagich/dokon/rasm/${name}.svg`);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.ok(read('hisoblagich/dokon/dokon.js').includes(`/hisoblagich/dokon/rasm/${name}.svg`));
  }
});

// Saytdagi ochiq fayllarda Cloudflare yoki boshqa xizmatlarga kirish beradigan narsa bo'lmasin.
const SECRET = [
  /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/, // Telegram bot token
  /database_id/i,
  /script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/, // haqiqiy Apps Script manzili
  /(api[_-]?token|secret|parol|password)\s*[:=]\s*['"][^'"]{8,}['"]/i,
  /\b[a-f0-9]{32,}\b/, // uzun hex kalit / hesh
];

function publicFiles(dir) {
  return readdirSync(new URL(dir, ROOT), { withFileTypes: true }).flatMap((e) => {
    const path = `${dir}${e.name}`;
    if (e.isDirectory()) return publicFiles(`${path}/`);
    return /\.(html|js|css|svg)$/.test(e.name) ? [path] : [];
  });
}

test('sayt: hisoblagich sahifalarida maxfiy kalit yoki baza identifikatori yo‘q', () => {
  const files = publicFiles('hisoblagich/');
  assert.ok(files.includes('hisoblagich/qanday-ishlaydi/index.html'));
  for (const file of files) {
    const text = read(file);
    for (const pattern of SECRET) assert.doesNotMatch(text, pattern, `${file}: ${pattern}`);
  }
});
