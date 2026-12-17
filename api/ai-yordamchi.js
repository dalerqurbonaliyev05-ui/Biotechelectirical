// EnergyVibe AI yordamchisi — Vercel serverless funksiya (POST /api/ai-yordamchi).
//
// Brauzer faqat savolni yuboradi. AI kaliti shu yerda, Vercel muhit o'zgaruvchisidan olinadi
// va brauzerga hech qachon chiqmaydi:
//   GROQ_API_KEY    — asosiy (bepul tarif, console.groq.com)      GROQ_MODEL   (ixtiyoriy)
//   GEMINI_API_KEY  — zaxira (bepul tarif, aistudio.google.com)   GEMINI_MODEL (ixtiyoriy)
// Kamida bittasi bo'lishi kerak. Birinchisi ishlamasa (limit tugasa), ikkinchisi sinab ko'riladi.
//
// Bilim bazasi: api/_ai/baza.json (ai-yordamchi/bilim/savol-javob.xlsx dan scripts/ai-baza.py yig'adi).
'use strict';

const { indeksYarat, qidir } = require('./_ai/qidiruv.js');
const BAZA = require('./_ai/baza.json');
const SAYT = require('./_ai/sayt.json');

const INDEKS = indeksYarat(BAZA);
// Sayt xaritasi ham shu qidiruv bilan: s = nom, k = kalit so'zlar, m = bo'lim, j = tavsif.
const SAYT_INDEKS = indeksYarat(SAYT.map((x) => ({ s: x.nom, k: x.kalit, m: x.bolim, j: x.tavsif, havola: x.havola })));
const SAYT_ROYXAT = SAYT.map((x) => `- ${x.nom}: ${x.havola}`).join('\n');

const CHEGARA = {
  savolUzunligi: 1000,
  tarixSoni: 6,
  tarixUzunligi: 1500,
  daqiqada: 6,      // bitta IP uchun 1 daqiqada
  kuniga: 60,       // bitta IP uchun 24 soatda
};

const RUXSAT_ETILGAN = [/^https:\/\/(www\.)?energyvibe\.uz$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/];

// Oddiy hisoblagich (har bir server nusxasida alohida). Bepul limitni bitta odam tugatib qo'ymasligi uchun.
const sanoq = new Map();
function limitTekshir(ip, hozir = Date.now()) {
  let y = sanoq.get(ip);
  if (!y || hozir - y.kunBoshi > 86400000) y = { kunBoshi: hozir, kun: 0, daqiqa: [] };
  y.daqiqa = y.daqiqa.filter((t) => hozir - t < 60000);
  if (y.daqiqa.length >= CHEGARA.daqiqada) return 'daqiqa';
  if (y.kun >= CHEGARA.kuniga) return 'kun';
  y.daqiqa.push(hozir);
  y.kun += 1;
  sanoq.set(ip, y);
  if (sanoq.size > 5000) sanoq.delete(sanoq.keys().next().value);
  return null;
}

const XABAR = {
  uz: {
    daqiqa: "Biroz shoshildingiz. Bir daqiqadan so'ng yana yozing.",
    kun: "Bugungi savollar limiti tugadi. Ertaga yana yozing.",
    sozlanmagan: "AI yordamchi hali sozlanmagan.",
    xato: "Hozir javob bera olmadim. Birozdan keyin qayta urinib ko'ring.",
    bosh: 'Savol yozing.',
  },
  ru: {
    daqiqa: 'Слишком часто. Попробуйте через минуту.',
    kun: 'Лимит вопросов на сегодня исчерпан. Попробуйте завтра.',
    sozlanmagan: 'AI-помощник ещё не настроен.',
    xato: 'Сейчас не удалось ответить. Попробуйте чуть позже.',
    bosh: 'Напишите вопрос.',
  },
  en: {
    daqiqa: 'Too many messages. Please try again in a minute.',
    kun: "Today's question limit is reached. Please try again tomorrow.",
    sozlanmagan: 'The AI assistant is not configured yet.',
    xato: "I couldn't answer right now. Please try again shortly.",
    bosh: 'Please type a question.',
  },
};

const TIL_NOMI = { uz: "o'zbek tilida (lotin yozuvida)", ru: 'rus tilida', en: 'ingliz tilida' };

function tizimXabari(til, parchalar, sahifalar = []) {
  const bilim = parchalar.length
    ? parchalar.map((p, i) => `[${i + 1}] Savol: ${p.s}\nJavob: ${p.j}${p.t ? `\nManba: ${p.t}${p.b ? `, ${p.b}-bet` : ''}` : ''}`).join('\n\n')
    : "(bazadan mos ma'lumot topilmadi)";
  return [
    "Sen EnergyVibe (energyvibe.uz) saytining AI yordamchisisan. Sayt elektr energetikasi bo'yicha talabalar va muhandislar uchun.",
    "Ikki vazifang bor. 1) Energetika va elektrotexnika savollariga javob berish: elektr ta'minoti, tarmoqlar, stansiya va podstansiyalar, " +
      "transformatorlar, elektr mashinalari va yuritma, rele himoyasi va avtomatika, o'lchash, montaj, elektr xavfsizligi, " +
      "qayta tiklanuvchi energiya, hisob-kitoblar. 2) Saytda yo'l ko'rsatish: foydalanuvchi saytdagi biror bo'lim, sahifa, ilova, o'yin, " +
      "kitob yoki vosita haqida so'rasa yoki uni topib berishni so'rasa (mavzusi energetika bo'lmasa ham, masalan fizika tarixi yoki o'yinlar), " +
      "SAYT XARITASIDAN mos sahifani top va havolasini [Nomi](/yo'l) ko'rinishida ber, bir-ikki jumlada nima borligini ayt. " +
      "Energetika savoliga javob berganda ham mos vosita yoki trenajyor bo'lsa, oxirida havolasini taklif qil. " +
      "Faqat xaritadagi havolalarni ishlat, o'zingdan havola to'qima. Saytga ham, energetikaga ham aloqasi yo'q savolga muloyimlik bilan qisqa rad javobi ber.",
    "Sahifani ochish: foydalanuvchi aniq biror sahifaga kirishni yoki uni ochishni so'rasa (masalan \"...ga kir\", \"...ni och\", \"o't\", \"открой\", \"перейди\", \"open\", \"go to\"), " +
      "bitta qisqa jumla yoz (masalan \"Fizika tarixi sahifasini ochyapman.\") va javobning eng oxirida alohida qatorda [[OCH:/yo'l]] belgisini qo'y (yo'l xaritadan aynan ko'chiriladi). " +
      "Faqat \"qayerda\", \"qanday topaman\" deb so'rasa, OCH belgisini qo'yma, faqat havola ber. OCH belgisi bitta bo'lsin.",
    `Javobni ${TIL_NOMI[til] || TIL_NOMI.uz} yoz, agar foydalanuvchi boshqa tilda yozmagan bo'lsa (shunda uning tilida javob ber).`,
    "Avval quyidagi BILIM BAZASI parchalaridan foydalan. Ulardan olingan fikrdan keyin [1], [2] kabi raqam qo'y. " +
      "Bazada yo'q narsani umumiy bilimingdan aytishing mumkin, lekin norma, ruxsat etilgan qiymat yoki aniq raqamni bilmasang, o'ylab topma — " +
      "'aniq qiymatni amaldagi me'yoriy hujjatdan (PUE/EUTQ, ShNQ) tekshiring' deb yoz.",
    "Kuchlanish ostidagi ish haqida so'ralsa, xavfsizlik qoidalarini (kuchlanishni o'chirish, tekshirish, yerga ulash, himoya vositalari) eslat va " +
      "amaliy ishni malakali elektrchi bajarishi kerakligini ayt.",
    "Qisqa va tushunarli yoz: odatda 3-8 jumla yoki qisqa ro'yxat. Formulalarni oddiy matnda yoz (masalan P = √3·U·I·cosφ).",
    '',
    'BILIM BAZASI:',
    bilim,
    '',
    "SAYT XARITASI (hamma sahifalar; \"kod bilan\" deganlari kirish kodi so'raydi):",
    SAYT_ROYXAT,
    ...(sahifalar.length ? ['', 'Savolga eng mos sahifalar:', ...sahifalar.map((x) => `- ${x.s} (${x.havola}): ${x.j}`)] : []),
  ].join('\n');
}

// AI javobidagi [[OCH:/yo'l]] belgisi: faqat sayt xaritasidagi manzil bo'lsa qabul qilinadi.
const SAYT_HAVOLALAR = new Set(SAYT.map((x) => x.havola));
function ochishniAjrat(matn) {
  let och = null;
  const toza = String(matn).replace(/\[\[\s*OCH\s*:\s*([^\]\s]+)\s*\]\]/gi, (_, yol) => {
    if (!och && SAYT_HAVOLALAR.has(yol)) och = yol;
    return '';
  }).trim();
  return { matn: toza, och };
}

function provayderlar() {
  const r = [];
  if (process.env.GROQ_API_KEY) r.push({
    nom: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions',
    kalit: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
  });
  if (process.env.GEMINI_API_KEY) r.push({
    nom: 'gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    kalit: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
  });
  return r;
}

async function soraAI(p, xabarlar, fetchFn = fetch) {
  const tana = { model: p.model, messages: xabarlar, temperature: 0.3, max_tokens: 900 };
  if (p.nom === 'groq' && /gpt-oss/.test(p.model)) tana.reasoning_effort = 'low';
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 25000);
  try {
    const r = await fetchFn(p.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.kalit}` },
      body: JSON.stringify(tana),
      signal: ac.signal,
    });
    if (!r.ok) throw new Error(`${p.nom} ${r.status}`);
    const d = await r.json();
    const matn = d?.choices?.[0]?.message?.content;
    if (!matn || !String(matn).trim()) throw new Error(`${p.nom}: bo'sh javob`);
    return String(matn).trim();
  } finally {
    clearTimeout(t);
  }
}

function ipOl(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'nomalum').split(',')[0].trim();
}

function tozalaTarix(tarix) {
  if (!Array.isArray(tarix)) return [];
  return tarix.slice(-CHEGARA.tarixSoni)
    .filter((x) => x && (x.rol === 'user' || x.rol === 'ai') && typeof x.matn === 'string' && x.matn.trim())
    .map((x) => ({ role: x.rol === 'ai' ? 'assistant' : 'user', content: x.matn.slice(0, CHEGARA.tarixUzunligi) }));
}

async function handler(req, res, { fetchFn = fetch } = {}) {
  const origin = req.headers.origin;
  if (origin && RUXSAT_ETILGAN.some((re) => re.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }
  if (req.method !== 'POST') return res.status(405).json({ xato: 'POST' });
  if (origin && !RUXSAT_ETILGAN.some((re) => re.test(origin))) return res.status(403).json({ xato: 'origin' });

  let tana = req.body;
  if (typeof tana === 'string') { try { tana = JSON.parse(tana); } catch { tana = {}; } }
  tana = tana || {};
  const til = ['uz', 'ru', 'en'].includes(tana.til) ? tana.til : 'uz';
  const M = XABAR[til];
  const savol = typeof tana.savol === 'string' ? tana.savol.trim().slice(0, CHEGARA.savolUzunligi) : '';
  if (!savol) return res.status(400).json({ xato: M.bosh });

  const limit = limitTekshir(ipOl(req));
  if (limit) return res.status(429).json({ xato: M[limit] });

  const p = provayderlar();
  if (!p.length) return res.status(503).json({ xato: M.sozlanmagan });

  const tarix = tozalaTarix(tana.tarix);
  // Qidiruvga oldingi savol ham qo'shiladi ("uning formulasi qanday?" kabi davom savollar uchun).
  const oldingi = [...tarix].reverse().find((x) => x.role === 'user')?.content || '';
  const parchalar = qidir(INDEKS, `${savol} ${savol} ${oldingi}`, 4).filter((x) => x.ball >= 7);
  const sahifalar = qidir(SAYT_INDEKS, savol, 3).filter((x) => x.ball >= 2);

  const xabarlar = [{ role: 'system', content: tizimXabari(til, parchalar, sahifalar) }, ...tarix, { role: 'user', content: savol }];
  for (const pr of p) {
    try {
      const xom = await soraAI(pr, xabarlar, fetchFn);
      const { matn: javob, och } = ochishniAjrat(xom);
      // Manba faqat javobda [n] bilan tilga olingan bo'lsa (rad javobi yoki sayt havolasida manba chiqmaydi).
      const manbalar = parchalar.map((x, i) => ({
        n: i + 1, t: x.t || null, bet: x.b || null,
        havola: x.id ? `/kutubxona/#/kitob/${x.id}${x.b ? `/${x.b}` : ''}` : null,
      })).filter((m) => javob.includes(`[${m.n}]`));
      return res.status(200).json(och ? { javob, manbalar, och } : { javob, manbalar });
    } catch (e) {
      console.error('ai-yordamchi:', e.message);
    }
  }
  return res.status(502).json({ xato: M.xato });
}

module.exports = handler;
module.exports._ichki = { ochishniAjrat, limitTekshir, tizimXabari, tozalaTarix, provayderlar, sanoq, INDEKS, SAYT_INDEKS };
