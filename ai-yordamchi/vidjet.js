/* EnergyVibe AI yordamchi — har sahifaning o'ng past burchagidagi chat.
 * Ulash: </body> dan oldin  <script src="/ai-yordamchi/vidjet.js" defer></script>
 * Mustaqil: o'z uslubi Shadow DOM ichida, sahifa CSS'iga ta'sir qilmaydi.
 * O'chirish: havolaga ?ai=0 qo'shing (shu tabda yashirinadi).
 */
(function () {
  'use strict';
  if (window.__evAiYordamchi) return;
  window.__evAiYordamchi = true;
  if (window.top !== window.self) return; // iframe ichida ko'rsatilmaydi
  try {
    var qs = new URLSearchParams(location.search);
    if (qs.get('ai') === '0') sessionStorage.setItem('ev-ai-off', '1');
    if (qs.get('ai') === '1') sessionStorage.removeItem('ev-ai-off');
    if (sessionStorage.getItem('ev-ai-off') === '1') return;
  } catch (e) { /* storage yopiq bo'lishi mumkin */ }

  var API = '/api/ai-yordamchi';
  var TARIX_KALIT = 'ev-ai-tarix';

  var MATN = {
    uz: {
      tugma: 'AI yordamchi', sarlavha: 'Energetika AI yordamchisi', yopish: 'Yopish',
      salom: "Salom! Men EnergyVibe yordamchisiman. Elektr ta'minoti, transformatorlar, rele himoyasi, elektr mashinalari va xavfsizlik bo'yicha savol bering.",
      misollar: ['Differensial himoya qanday ishlaydi?', "Transformatorning salt ishlash tajribasi nima?", "Yerga ulash qurilmasi nima uchun kerak?"],
      joy: 'Savolingizni yozing…', yubor: 'Yuborish', tozala: 'Yangi suhbat', manba: 'Manba', bet: 'bet',
      kutish: 'Javob yozilmoqda', ochilmoqda: 'Sahifa ochilmoqda…', xato: "Ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.",
      ogoh: "AI xato qilishi mumkin. Muhim raqamlarni me'yoriy hujjatdan tekshiring.",
    },
    ru: {
      tugma: 'AI-помощник', sarlavha: 'AI-помощник по энергетике', yopish: 'Закрыть',
      salom: 'Здравствуйте! Я помощник EnergyVibe. Задайте вопрос об электроснабжении, трансформаторах, релейной защите, электрических машинах или технике безопасности.',
      misollar: ['Как работает дифференциальная защита?', 'Что такое опыт холостого хода трансформатора?', 'Зачем нужно заземляющее устройство?'],
      joy: 'Напишите вопрос…', yubor: 'Отправить', tozala: 'Новый диалог', manba: 'Источник', bet: 'стр.',
      kutish: 'Пишу ответ', ochilmoqda: 'Открываю страницу…', xato: 'Не удалось подключиться. Проверьте интернет и попробуйте снова.',
      ogoh: 'AI может ошибаться. Важные значения сверяйте с нормативными документами.',
    },
    en: {
      tugma: 'AI assistant', sarlavha: 'Energy AI assistant', yopish: 'Close',
      salom: "Hi! I'm the EnergyVibe assistant. Ask about power supply, transformers, relay protection, electric machines or electrical safety.",
      misollar: ['How does differential protection work?', 'What is a transformer no-load test?', 'Why is an earthing system needed?'],
      joy: 'Type your question…', yubor: 'Send', tozala: 'New chat', manba: 'Source', bet: 'p.',
      kutish: 'Writing an answer', ochilmoqda: 'Opening the page…', xato: 'Could not connect. Check your internet and try again.',
      ogoh: 'AI can make mistakes. Check important values against the standards.',
    },
  };

  function til() {
    var l = '';
    try { l = localStorage.getItem('energyvibe-lang') || ''; } catch (e) { /* */ }
    if (!MATN[l]) l = (document.documentElement.lang || '').slice(0, 2);
    return MATN[l] ? l : 'uz';
  }
  function T() { return MATN[til()]; }

  var CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box;font-family:Manrope,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
    '.tugma{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:flex;align-items:center;gap:8px;height:56px;padding:0 20px 0 16px;border:0;border-radius:28px;cursor:pointer;color:#fff;font-size:15px;font-weight:700;background:linear-gradient(120deg,#6d4aff 0%,#ff5c8a 60%,#ffb020 100%);box-shadow:0 12px 30px rgba(80,50,160,.35);transition:transform .15s}',
    '.tugma:hover{transform:translateY(-2px)}',
    '.tugma:focus-visible,button:focus-visible,textarea:focus-visible,a:focus-visible{outline:3px solid #6d4aff;outline-offset:2px}',
    '.tugma svg{width:26px;height:26px;flex:none}',
    '.panel{position:fixed;right:20px;bottom:88px;z-index:2147483001;width:380px;height:min(600px,calc(100vh - 110px));display:none;flex-direction:column;background:#fffaf6;color:#1b1440;border:1px solid #ece6f5;border-radius:22px;box-shadow:0 30px 70px rgba(80,50,160,.28);overflow:hidden}',
    '.panel.ochiq{display:flex}',
    '.bosh{display:flex;align-items:center;gap:10px;padding:14px 14px 14px 18px;color:#fff;background:linear-gradient(120deg,#6d4aff 0%,#ff5c8a 100%)}',
    '.bosh b{flex:1;font-size:15px}',
    '.bosh button{border:0;background:rgba(255,255,255,.18);color:#fff;border-radius:10px;padding:6px 10px;font-size:13px;cursor:pointer}',
    '.bosh button.x{font-size:18px;line-height:1;padding:4px 10px}',
    '.oqim{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px}',
    '.x-ai,.x-user{max-width:88%;padding:10px 13px;border-radius:16px;font-size:14px;line-height:1.5;white-space:normal;word-wrap:break-word}',
    '.x-ai{align-self:flex-start;background:#fff;border:1px solid #ece6f5;border-bottom-left-radius:6px}',
    '.x-user{align-self:flex-end;background:#6d4aff;color:#fff;border-bottom-right-radius:6px}',
    '.x-ai p{margin:0 0 6px}.x-ai p:last-child{margin:0}.x-ai ul{margin:4px 0 6px;padding-left:18px}',
    '.x-xato{align-self:flex-start;color:#b42350;font-size:13px}',
    '.manba{margin-top:8px;padding-top:6px;border-top:1px dashed #ece6f5;font-size:12px;line-height:1.45;color:#57507a}',
    '.manba-sar{font-weight:700;margin-right:4px}.manba-q{display:inline}.manba-q+.manba-q:before{content:"; "}.kitob{font-style:italic}',
    '.manba a{color:#6d4aff;text-decoration:none;font-weight:600}.manba a:hover{text-decoration:underline}',
    '.ref{display:inline-block;min-width:16px;height:16px;margin-left:2px;padding:0 4px;border-radius:8px;background:#efeaff;color:#5b3df0;font-size:10px;font-weight:700;line-height:16px;text-align:center;vertical-align:super;text-decoration:none}',
    '.ref:hover{background:#6d4aff;color:#fff}',
    '.x-ai a.sayt{color:#5b3df0;font-weight:700;text-decoration:underline;text-underline-offset:2px}',
    '.x-ai a.sayt:hover{color:#ff5c8a}',
    '.misol{display:flex;flex-wrap:wrap;gap:6px}',
    '.misol button{border:1px solid #d9cffc;background:#fff;color:#4a35c9;border-radius:14px;padding:7px 11px;font-size:13px;cursor:pointer;text-align:left}',
    '.kut{align-self:flex-start;color:#57507a;font-size:13px}.kut i{animation:n 1.2s infinite}.kut i:nth-child(2){animation-delay:.2s}.kut i:nth-child(3){animation-delay:.4s}',
    '@keyframes n{0%,80%,100%{opacity:.2}40%{opacity:1}}',
    '.past{border-top:1px solid #ece6f5;padding:10px;background:#fff}',
    'form{display:flex;gap:8px;align-items:flex-end}',
    'textarea{flex:1;resize:none;max-height:120px;min-height:42px;border:1px solid #ddd5ef;border-radius:14px;padding:10px 12px;font-size:14px;color:#1b1440;background:#fffaf6}',
    'form button{height:42px;border:0;border-radius:14px;padding:0 14px;background:#6d4aff;color:#fff;font-weight:700;font-size:14px;cursor:pointer}',
    'form button:disabled{opacity:.5;cursor:default}',
    '.ogoh{margin:6px 2px 0;font-size:11px;color:#8a84a6}',
    '@media (max-width:520px){' +
      '.panel{right:0;bottom:0;left:0;top:0;width:100%;height:100%;height:100dvh;max-height:none;border-radius:0;border:0}' +
      '.bosh{padding:12px 10px 12px 16px;padding-top:max(12px,env(safe-area-inset-top))}' +
      '.bosh button{padding:8px 10px}.bosh button.x{padding:6px 12px;font-size:20px}' +
      '.oqim{padding:12px}.x-ai,.x-user{max-width:94%;font-size:15px}' +
      '.past{padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom))}' +
      'textarea{font-size:16px}' +
      '.tugma{right:14px;bottom:max(14px,env(safe-area-inset-bottom));width:52px;height:52px;padding:0;justify-content:center}.tugma span{display:none}' +
      '.tugma.yashir{display:none}' +
    '}',
    '@media print{.tugma,.panel{display:none!important}}',
  ].join('\n');

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M12.5 7.5 10 12h4l-2.5 4.5"/></svg>';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  // AI matnini xavfsiz HTML ga: **qalin**, ro'yxat (- / * / 1.), bo'sh qator = yangi paragraf.
  function format(matn) {
    var qatorlar = esc(matn).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      // [Nomi](/yo'l) -> sayt ichidagi havola (faqat "/" bilan boshlanadigan, tashqi emas)
      .replace(/\[([^\]\n]{1,120})\]\((\/[A-Za-z0-9\-_\/.#]*)\)/g, function (all, nom, yol) {
        if (!ichkiYol(yol)) return nom;
        return '<a class="sayt" href="' + yol + '">' + nom + '</a>';
      })
      .split(/\n/);
    var html = '', royxat = false, para = [];
    function paraYop() { if (para.length) { html += '<p>' + para.join('<br>') + '</p>'; para = []; } }
    qatorlar.forEach(function (q) {
      var m = q.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (m) { paraYop(); if (!royxat) { html += '<ul>'; royxat = true; } html += '<li>' + m[1] + '</li>'; return; }
      if (royxat) { html += '</ul>'; royxat = false; }
      if (!q.trim()) paraYop(); else para.push(q.replace(/^#+\s*/, ''));
    });
    if (royxat) html += '</ul>';
    paraYop();
    return html;
  }

  var host = document.createElement('div');
  host.id = 'ev-ai-yordamchi';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + CSS + '</style>' +
    '<button class="tugma" type="button" aria-haspopup="dialog" aria-expanded="false">' + ICON + '<span></span></button>' +
    '<section class="panel" role="dialog" aria-modal="false">' +
      '<div class="bosh"><b></b><button class="yangi" type="button"></button><button class="x" type="button">×</button></div>' +
      '<div class="oqim" aria-live="polite"></div>' +
      '<div class="past"><form><textarea rows="1" maxlength="1000"></textarea><button type="submit"></button></form><p class="ogoh"></p></div>' +
    '</section>';

  var $ = function (s) { return root.querySelector(s); };
  var tugma = $('.tugma'), panel = $('.panel'), oqim = $('.oqim'), forma = $('form'), maydon = $('textarea'), yubor = $('form button');
  var tarix = [];
  try { tarix = JSON.parse(sessionStorage.getItem(TARIX_KALIT) || '[]') || []; } catch (e) { tarix = []; }
  var band = false;

  function matnlar() {
    var t = T();
    $('.tugma span').textContent = t.tugma;
    tugma.setAttribute('aria-label', t.tugma);
    $('.bosh b').textContent = t.sarlavha;
    panel.setAttribute('aria-label', t.sarlavha);
    $('.yangi').textContent = t.tozala;
    $('.x').setAttribute('aria-label', t.yopish);
    maydon.placeholder = t.joy;
    yubor.textContent = t.yubor;
    $('.ogoh').textContent = t.ogoh;
  }

  function saqla() {
    try { sessionStorage.setItem(TARIX_KALIT, JSON.stringify(tarix.slice(-20))); } catch (e) { /* */ }
  }

  function pastga() { oqim.scrollTop = oqim.scrollHeight; }

  function ichkiYol(y) { return /^\/(?!\/)[A-Za-z0-9\-_\/.#]*$/.test(y) && y.indexOf('..') === -1; }

  function havolaOk(h) { return !!h && /^\/kutubxona\/#\/kitob\/[\w-]+(\/\d+)?$/.test(h); }

  // Manbalar: javobda [n] bilan tilga olinganlari (bo'lmasa hammasi), bitta kitob = bitta qator, betlar ketma-ket.
  function manbaGuruh(manbalar, matn) {
    var m = (manbalar || []).filter(function (s) { return s && s.t; });
    // Faqat javobda [n] bilan tilga olinganlari; hech biri bo'lmasa manba ko'rsatilmaydi.
    m = m.filter(function (s) { return matn.indexOf('[' + s.n + ']') !== -1; });
    var kitoblar = [], joy = {};
    m.forEach(function (s) {
      if (!(s.t in joy)) { joy[s.t] = kitoblar.length; kitoblar.push({ t: s.t, betlar: [] }); }
      var k = kitoblar[joy[s.t]];
      if (s.bet && !k.betlar.some(function (b) { return b.bet === s.bet; })) k.betlar.push({ bet: s.bet, havola: s.havola });
      else if (!s.bet && !k.havola) k.havola = s.havola;
    });
    kitoblar.forEach(function (k) { k.betlar.sort(function (a, b) { return a.bet - b.bet; }); });
    return kitoblar;
  }

  function aiXabar(x) {
    var d = document.createElement('div');
    d.className = 'x-ai';
    var t = T();
    var byN = {};
    (x.manbalar || []).forEach(function (s) { if (s && s.n) byN[s.n] = s; });
    // Matndagi [1], [2] -> kichik havola (kitobning o'sha beti ochiladi).
    d.innerHTML = format(x.matn).replace(/\[(\d{1,2})\]/g, function (all, n) {
      var s = byN[n];
      if (!s || !havolaOk(s.havola)) return '';
      return '<a class="ref" href="' + esc(s.havola) + '" target="_blank" rel="noopener" title="' + esc(s.t + (s.bet ? ', ' + s.bet + '-' + t.bet : '')) + '">' + n + '</a>';
    }).replace(/\s+(<a class="ref")/g, '$1');
    var kitoblar = manbaGuruh(x.manbalar, x.matn);
    if (kitoblar.length) {
      var h = '<div class="manba"><span class="manba-sar">' + esc(t.manba) + ':</span>';
      kitoblar.forEach(function (k) {
        h += '<div class="manba-q"><span class="kitob">' + esc(k.t) + '</span>';
        if (k.betlar.length) {
          h += ' — ' + k.betlar.map(function (b) {
            return havolaOk(b.havola) ? '<a href="' + esc(b.havola) + '" target="_blank" rel="noopener">' + b.bet + '</a>' : String(b.bet);
          }).join(', ') + '-' + esc(t.bet);
        }
        h += '</div>';
      });
      d.innerHTML += h + '</div>';
    }
    oqim.appendChild(d);
  }

  function chiz() {
    oqim.innerHTML = '';
    var t = T();
    var s = document.createElement('div');
    s.className = 'x-ai';
    s.textContent = t.salom;
    oqim.appendChild(s);
    if (!tarix.length) {
      var m = document.createElement('div');
      m.className = 'misol';
      t.misollar.forEach(function (q) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = q;
        b.addEventListener('click', function () { sora(q); });
        m.appendChild(b);
      });
      oqim.appendChild(m);
    }
    tarix.forEach(function (x) {
      if (x.rol === 'user') {
        var u = document.createElement('div'); u.className = 'x-user'; u.textContent = x.matn; oqim.appendChild(u);
      } else aiXabar(x);
    });
    pastga();
  }

  function och(holat) {
    var ochiq = holat === undefined ? !panel.classList.contains('ochiq') : holat;
    panel.classList.toggle('ochiq', ochiq);
    tugma.classList.toggle('yashir', ochiq);
    tugma.setAttribute('aria-expanded', String(ochiq));
    // Telefonda oyna butun ekranni egallaydi: orqadagi sahifa aylanib ketmasin.
    if (window.matchMedia && window.matchMedia('(max-width:520px)').matches) {
      document.documentElement.style.overflow = ochiq ? 'hidden' : '';
    } else document.documentElement.style.overflow = '';
    if (ochiq) { matnlar(); chiz(); setTimeout(function () { maydon.focus(); }, 30); }
  }

  function sora(savol) {
    savol = String(savol || '').trim();
    if (!savol || band) return;
    band = true; yubor.disabled = true;
    var oldingi = tarix.slice(-6).map(function (x) { return { rol: x.rol, matn: x.matn }; });
    tarix.push({ rol: 'user', matn: savol });
    saqla(); chiz();
    var k = document.createElement('div');
    k.className = 'kut';
    k.innerHTML = esc(T().kutish) + ' <i>.</i><i>.</i><i>.</i>';
    oqim.appendChild(k); pastga();
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ savol: savol, tarix: oldingi, til: til() }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (o) {
      if (o.ok && o.d.javob) {
        tarix.push({ rol: 'ai', matn: o.d.javob, manbalar: o.d.manbalar || [] });
        saqla(); chiz();
        if (typeof o.d.och === 'string' && ichkiYol(o.d.och)) ot(o.d.och);
      } else {
        tarix.pop(); saqla(); chiz();
        xatoKorsat(o.d.xato || T().xato, savol);
      }
    }).catch(function () {
      tarix.pop(); saqla(); chiz();
      xatoKorsat(T().xato, savol);
    }).then(function () {
      band = false; yubor.disabled = false;
    });
  }

  // AI "och" desa: chat yozishmasi saqlanadi va yangi sahifada oyna yana ochiq turadi.
  function ot(yol) {
    var k = document.createElement('div');
    k.className = 'kut';
    k.textContent = T().ochilmoqda;
    oqim.appendChild(k); pastga();
    try { sessionStorage.setItem('ev-ai-ochiq', '1'); } catch (e) { /* */ }
    setTimeout(function () {
      var joriy = location.pathname + location.hash;
      if (yol === joriy || yol === location.pathname) { k.remove(); return; }
      location.assign(yol);
    }, 900);
  }

  function xatoKorsat(xabar, savol) {
    var e = document.createElement('div');
    e.className = 'x-xato';
    e.textContent = xabar;
    oqim.appendChild(e);
    maydon.value = savol;
    pastga();
  }

  tugma.addEventListener('click', function () { och(); });
  $('.x').addEventListener('click', function () { och(false); tugma.focus(); });
  $('.yangi').addEventListener('click', function () { tarix = []; saqla(); chiz(); maydon.focus(); });
  forma.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = maydon.value; maydon.value = ''; maydon.style.height = '';
    sora(q);
  });
  maydon.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); forma.requestSubmit ? forma.requestSubmit() : forma.dispatchEvent(new Event('submit')); }
  });
  maydon.addEventListener('input', function () { maydon.style.height = ''; maydon.style.height = Math.min(maydon.scrollHeight, 120) + 'px'; });
  root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel.classList.contains('ochiq')) { och(false); tugma.focus(); } });
  window.addEventListener('storage', function (e) { if (e.key === 'energyvibe-lang') { matnlar(); if (panel.classList.contains('ochiq')) chiz(); } });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('.lang-btn');
    if (b) setTimeout(function () { matnlar(); if (panel.classList.contains('ochiq')) chiz(); }, 0);
  });

  matnlar();
  (document.body || document.documentElement).appendChild(host);
  try {
    if (sessionStorage.getItem('ev-ai-ochiq') === '1') { sessionStorage.removeItem('ev-ai-ochiq'); och(true); }
  } catch (e) { /* */ }
})();
