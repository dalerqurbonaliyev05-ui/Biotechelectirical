// AI yordamchi uchun bilim bazasidan qidiruv (bog'liqliksiz, oddiy BM25).
// Matn lotin / kirill (o'zbekcha va ruscha) bo'lishi mumkin: hammasi bir xil lotin shaklga keltiriladi,
// shuning uchun "трансформатор" va "transformator" bir xil topiladi.
'use strict';

const KIR = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's',
  ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q',
  ғ: 'g', ҳ: 'h',
};

function normallash(matn) {
  let s = String(matn || '').toLowerCase();
  s = s.replace(/[а-яёўқғҳ]/g, (h) => KIR[h] ?? h);
  s = s.replace(/[ʻʼ'‘’`´]/g, '');      // o‘ / g‘ / tutuq belgisi
  s = s.replace(/[^a-z0-9]+/g, ' ');
  return s.trim();
}

// Juda qisqa yoki ko'p uchraydigan so'zlar qidiruvga yordam bermaydi.
const TOXTA = new Set(('va bu u nima qanday qaysi uchun bilan ham yoki da ga ni ning dan lar mi nechta qancha ' +
  'kerak boladi bolsa haqida nega necha emas bor yoq shu bir ikki qilib qiladi ' +
  'i v na s po k o ob dlya chto kak eto ili ne pri iz ot do the a an of to in is are what how').split(' '));

function sozlar(matn) {
  return normallash(matn).split(' ').filter((w) => w.length > 1 && !TOXTA.has(w));
}

// O'zbek qo'shimchalari (transformatorning, relelar...) uchun oddiy o'zak: birinchi 6 harf.
function ozak(w) { return w.length > 6 ? w.slice(0, 6) : w; }

function indeksYarat(yozuvlar) {
  const hujjatlar = yozuvlar.map((y) => {
    const t = [...sozlar(y.s), ...sozlar(y.s), ...sozlar(y.k), ...sozlar(y.k), ...sozlar(y.m), ...sozlar(y.j)].map(ozak);
    const tf = new Map();
    for (const w of t) tf.set(w, (tf.get(w) || 0) + 1);
    return { tf, uzunlik: t.length };
  });
  const df = new Map();
  for (const h of hujjatlar) for (const w of h.tf.keys()) df.set(w, (df.get(w) || 0) + 1);
  const ortacha = hujjatlar.reduce((a, h) => a + h.uzunlik, 0) / Math.max(1, hujjatlar.length);
  return { yozuvlar, hujjatlar, df, ortacha, N: hujjatlar.length };
}

function qidir(indeks, savol, n = 5) {
  const q = [...new Set(sozlar(savol).map(ozak))];
  if (!q.length) return [];
  const k1 = 1.4, b = 0.75;
  const natija = [];
  indeks.hujjatlar.forEach((h, i) => {
    let ball = 0;
    for (const w of q) {
      const f = h.tf.get(w);
      if (!f) continue;
      const df = indeks.df.get(w);
      const idf = Math.log(1 + (indeks.N - df + 0.5) / (df + 0.5));
      ball += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * h.uzunlik / indeks.ortacha));
    }
    if (ball > 0) natija.push({ i, ball });
  });
  natija.sort((a, b2) => b2.ball - a.ball);
  return natija.slice(0, n).map(({ i, ball }) => ({ ...indeks.yozuvlar[i], ball: Math.round(ball * 100) / 100 }));
}

module.exports = { normallash, sozlar, indeksYarat, qidir };
