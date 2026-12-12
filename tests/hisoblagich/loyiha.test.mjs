// "Loyiha haqida" sahifasi: kod parchalari manbadan eskirmagan va ochiq sahifalarda maxfiy narsa yo'q.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const PAGE = read('hisoblagich/loyiha/index.html');

test('loyiha: har bir kod parchasi manba faylida aynan shunday bor', (t) => {
  const blocks = [...PAGE.matchAll(/<pre data-src="([^"]+)"><code>([\s\S]*?)<\/code><\/pre>/g)];
  assert.ok(blocks.length >= 6, 'kod parchalari topilmadi');
  const langs = new Set([...PAGE.matchAll(/class="lo-lang">([^<]+)</g)].map((m) => m[1]));
  assert.deepEqual([...langs].sort(), ['C++', 'JavaScript', 'Rust']);
  for (const [, path, code] of blocks) {
    if (!existsSync(new URL(path, ROOT))) {
      t.diagnostic(`${path} bu branch'da yo'q (boshqa PR'da) — o'tkazildi`);
      continue;
    }
    assert.ok(read(path).includes(unescape(code)), `${path}: sahifadagi parcha eskirgan`);
  }
});

test('loyiha: ro‘yxatdan o‘tish, do‘kon va manbalar havolalari bor', () => {
  for (const href of ['/hisoblagich/kabinet/', '/hisoblagich/dokon/', 'https://www.adb.org/', 'https://kun.uz/']) {
    assert.ok(PAGE.includes(`href="${href}`), href);
  }
});

// 6-band: saytdagi ochiq fayllarda Cloudflare yoki boshqa xizmatlarga kirish beradigan narsa bo'lmasin.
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
    return /\.(html|js|css)$/.test(e.name) ? [path] : [];
  });
}

test('sayt: hisoblagich sahifalarida maxfiy kalit yoki baza identifikatori yo‘q', () => {
  const files = publicFiles('hisoblagich/');
  assert.ok(files.includes('hisoblagich/loyiha/index.html'));
  for (const file of files) {
    const text = read(file);
    for (const pattern of SECRET) assert.doesNotMatch(text, pattern, `${file}: ${pattern}`);
  }
});
