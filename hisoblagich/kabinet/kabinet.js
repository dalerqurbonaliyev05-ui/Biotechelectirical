// Kabinet sahifasi: faqat server /api/hm bilan gaplashadi (bazaga to'g'ridan ulanmaydi).
// Server — Cloudflare Worker, manzili hisoblagich/sozlama.js da.
import { h, $, stamp } from '/hisoblagich/ui/dom.js';
import { apiUrl, serverReady } from '/hisoblagich/sozlama.js';
import { deviceFields, readDevices } from '/hisoblagich/ui/device-fields.js';

const TOKEN = 'hm_token'; // faqat shu varaqda (sessionStorage), brauzer yopilsa o'chadi
const ICON = { yellow: '🟡', red: '🔴' };

let settings = { registration: false, telegram: false };
let linkUrl = null;
let shownKey = null; // {meter, key} — server kalitni faqat bir marta beradi

async function api(action, body = {}) {
  const token = sessionStorage.getItem(TOKEN);
  if (!serverReady()) throw new Error('Server hali ulanmagan.');
  let response;
  try {
    response = await fetch(apiUrl('/api/hm'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new Error('Internet aloqasini tekshiring.');
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  if (response.status === 401 && token && action !== 'login') sessionStorage.removeItem(TOKEN);
  throw Object.assign(new Error(data?.error ?? 'Server hozircha ishlamayapti.'), { status: response.status });
}

function say(text, isError = false) {
  const box = $('message');
  box.textContent = text ?? '';
  box.hidden = !text;
  box.classList.toggle('is-error', isError);
  if (text) box.scrollIntoView({ block: 'nearest' });
}

/** Tugma yoki forma amali: takroriy bosishni to'sadi, xatoni ko'rsatadi. */
async function run(control, work) {
  say();
  if (control) control.disabled = true;
  try {
    await work();
  } catch (error) {
    if (error.status === 401 && !sessionStorage.getItem(TOKEN)) await show();
    say(error.message, true);
  } finally {
    if (control) control.disabled = false;
  }
}

const button = (text, onClick, extra = '') => {
  const el = h('button', { type: 'button', class: `hm-btn ${extra}`, text });
  el.addEventListener('click', () => run(el, onClick));
  return el;
};

function form(fields, submitText, onSubmit) {
  const submit = h('button', { type: 'submit', class: 'hm-btn hm-btn-primary', text: submitText });
  const el = h('form', { class: 'kb-form' }, fields, submit);
  el.addEventListener('submit', (event) => {
    event.preventDefault();
    run(submit, () => onSubmit(el));
  });
  return el;
}

const field = (label, props) => h('label', null, label, h('input', { type: 'text', required: true, ...props }));
const card = (title, ...children) => h('section', { class: 'hm-card' }, h('h2', { text: title }), ...children);

/* ---------- Kirish va ro'yxatdan o'tish ---------- */

function authView() {
  const enter = async (action, body) => {
    const { token } = await api(action, body);
    sessionStorage.setItem(TOKEN, token);
    await show();
  };
  const value = (el, name) => el.elements[name].value;

  const login = card('Kirish', form([
    field('Login', { name: 'login', autocomplete: 'username' }),
    field('Parol', { name: 'password', type: 'password', autocomplete: 'current-password' }),
  ], 'Kirish', (el) => enter('login', { login: value(el, 'login'), password: value(el, 'password') })));

  const register = settings.registration ? card('Ro‘yxatdan o‘tish', form([
    field('Ismingiz', { name: 'name', autocomplete: 'name', maxlength: 60 }),
    field('Telefon raqami (Telegramdagi)', { name: 'phone', type: 'tel', autocomplete: 'tel', placeholder: '+998 90 123 45 67' }),
    field('Login (lotin harflari)', { name: 'login', autocomplete: 'username', pattern: '[A-Za-z0-9_.\\-]{3,32}' }),
    field('Parol (kamida 8 belgi)', { name: 'password', type: 'password', autocomplete: 'new-password', minlength: 8 }),
    h('p', { class: 'hm-sub' }, 'Saqlanadi: ism, telefon raqami, qurilmalar ro‘yxati va hisoblagich o‘qishlari (xom o‘qishlar 30 kun). Telefon faqat Telegramdagi egalikni tekshirish uchun. Hisobni istalgan payt o‘chirishingiz mumkin. Parolni tiklash imkoni hozircha yo‘q.'),
    h('label', { class: 'kb-check' }, h('input', { type: 'checkbox', name: 'consent', required: true }), 'Shu ma’lumotlar saqlanishiga roziman'),
  ], 'Hisob ochish', (el) => enter('register', {
    name: value(el, 'name'), phone: value(el, 'phone'), login: value(el, 'login'), password: value(el, 'password'),
    consent: el.elements.consent.checked,
  }))) : h('p', { class: 'hm-card', text: 'Yangi hisob ochish hozircha yopiq.' });

  const viaTelegram = settings.registration && settings.bot ? card('Yoki Telegram orqali',
    h('p', { text: 'Login va parolsiz: botda rozilik berasiz, raqamingizni ulashasiz — hisob, hisoblagich va API kalit shu zahoti tayyor. Kabinetga keyin botdagi /kabinet havolasi bilan kirasiz.' }),
    h('a', { class: 'hm-btn hm-btn-primary', href: `https://t.me/${settings.bot}?start=royxat`, target: '_blank', rel: 'noopener', text: 'Telegramda ro‘yxatdan o‘tish →' })) : null;

  return [login, register, viaTelegram];
}

/* ---------- Hisoblagichlar ---------- */

function keyBox(key) {
  const example = [
    `curl -X POST ${apiUrl('/api/ingest')} \\`,
    `  -H "Authorization: Bearer ${key}" \\`,
    '  -H "Content-Type: application/json" \\',
    `  -d '[{"ts":"${new Date().toISOString()}","p_w":350,"v_v":221}]'`,
  ].join('\n');
  return h('div', { class: 'kb-key' },
    h('p', null, h('b', { text: 'API kalit faqat hozir ko‘rsatiladi. ' }), 'Uni saqlab oling va hech kimga bermang.'),
    h('code', { class: 'kb-code', text: key }),
    h('details', null, h('summary', { text: 'Yuborish namunasi' }), h('code', { class: 'kb-code', text: example })));
}

function supplyText(supply) {
  return supply.phases >= 2
    ? `Ulanish: ${supply.phases} faza (avtomatik aniqlandi${supply.list?.length ? `: ${supply.list.join(', ')}` : ''})`
    : 'Ulanish: 1 faza';
}

function meterCard(meter) {
  const alerts = meter.snapshot?.alerts ?? [];
  const status = !meter.last_reading_ms
    ? 'Hali ma’lumot kelmagan.'
    : `Oxirgi o‘qish: ${stamp(meter.last_reading_ms)}${meter.snapshot ? ` · ${meter.snapshot.quality.label}` : ''}`;
  const edit = form([deviceFields(meter.devices)], 'Qurilmalarni saqlash', async (el) => {
    await api('meterUpdate', { meter: meter.id, devices: readDevices(el) });
    await show();
    say('Qurilmalar ro‘yxati saqlandi.');
  });

  return card(meter.label,
    h('p', { class: 'hm-sub', text: `ID: ${meter.id}` }),
    h('p', { text: status }),
    meter.snapshot?.supply && h('p', { class: 'hm-sub', text: supplyText(meter.snapshot.supply) }),
    meter.snapshot?.quality.explain && h('p', { class: 'hm-sub', text: meter.snapshot.quality.explain }),
    meter.snapshot && (alerts.length
      ? h('ul', { class: 'hm-alerts' }, alerts.map((a) => h('li', { class: `hm-alert is-${a.level}` },
        h('b', { text: `${ICON[a.level]} ${a.text.title}` }), h('p', { text: a.text.advice }))))
      : h('p', { text: '🟢 Faol signal yo‘q.' })),
    shownKey?.meter === meter.id && keyBox(shownKey.key),
    h('details', null, h('summary', { text: 'Qurilmalar' }), edit),
    h('div', { class: 'kb-actions' },
      button('Yangi API kalit', async () => {
        if (!confirm('Eski kalit darhol ishlamay qoladi. Davom etilsinmi?')) return;
        const { apiKey } = await api('meterKey', { meter: meter.id });
        shownKey = { meter: meter.id, key: apiKey };
        await show();
      }, 'hm-btn-small'),
      button('Hisoblagichni o‘chirish', async () => {
        if (!confirm(`“${meter.label}” va uning barcha o‘qishlari o‘chiriladi. Qaytarib bo‘lmaydi.`)) return;
        await api('meterDelete', { meter: meter.id });
        await show();
        say('Hisoblagich o‘chirildi.');
      }, 'hm-btn-small kb-danger')));
}

function addMeterCard() {
  return card('Hisoblagich qo‘shish', form([
    field('Nomi', { name: 'label', maxlength: 60, placeholder: 'Masalan: uyim' }),
    deviceFields(),
  ], 'Qo‘shish va kalit olish', async (el) => {
    const { id, apiKey } = await api('meterCreate', { label: el.elements.label.value, devices: readDevices(el) });
    shownKey = { meter: id, key: apiKey };
    await show();
  }));
}

/* ---------- Telegram va hisob ---------- */

function telegramCard(account) {
  if (!settings.telegram) return card('Telegram', h('p', { text: 'Telegram bot hali sozlanmagan.' }));
  if (account.linked) {
    return card('Telegram', h('p', { text: '✅ Ulangan: ogohlantirishlar botga yuboriladi.' }),
      button('Uzish', async () => {
        await api('unlink');
        await show();
        say('Telegram uzildi.');
      }, 'hm-btn-small'));
  }
  return card('Telegram',
    h('p', { text: `Botda “Boshlash” tugmasini bosing, rozilik bering va ${account.phone} raqamini ulashing.` }),
    linkUrl
      ? [h('div', { class: 'kb-actions' },
        h('a', { class: 'hm-btn hm-btn-primary', href: linkUrl, target: '_blank', rel: 'noopener', text: 'Botni ochish' }),
        button('Ulanganini tekshirish', async () => {
          await show();
          if (!$('view').dataset.linked) say('Hali ulanmagan. Botdagi qadamlarni tugating.', true);
        })),
      h('p', { class: 'hm-sub', text: 'Havola 15 daqiqa va bir marta ishlaydi. Uni boshqa odamga yubormang.' })]
      : button('Telegramga ulash', async () => {
        linkUrl = (await api('link')).url;
        await show();
      }, 'hm-btn-primary'));
}

function accountView(account) {
  if (account.linked) linkUrl = null;
  $('view').dataset.linked = account.linked ? '1' : '';
  return [
    card(`Salom, ${account.display_name}`,
      h('p', { class: 'hm-sub', text: `Login: ${account.login} · Telefon: ${account.phone}` }),
      h('div', { class: 'kb-actions' },
        button('Yangilash', show, 'hm-btn-small'),
        button('Chiqish', async () => {
          sessionStorage.removeItem(TOKEN);
          linkUrl = shownKey = null;
          await show();
        }, 'hm-btn-small'))),
    telegramCard(account),
    ...account.meters.map(meterCard),
    account.meters.length ? null : addMeterCard(),
    card('Hisobni o‘chirish',
      h('p', { text: 'Hisob, hisoblagich, o‘qishlar va signallar butunlay o‘chiriladi.' }),
      button('Hisobimni o‘chirish', async () => {
        if (!confirm('Hamma ma’lumot o‘chiriladi. Qaytarib bo‘lmaydi. Davom etilsinmi?')) return;
        await api('accountDelete');
        sessionStorage.removeItem(TOKEN);
        linkUrl = shownKey = null;
        await show();
        say('Hisob o‘chirildi.');
      }, 'hm-btn-small kb-danger')),
  ];
}

async function show() {
  let account = null;
  if (sessionStorage.getItem(TOKEN)) {
    try {
      account = await api('me');
    } catch (error) {
      if (error.status !== 401) throw error;
    }
  }
  $('view').replaceChildren(...(account ? accountView(account) : authView()).filter(Boolean));
}

// Botdagi /kabinet havolasi: #kod=... (hash serverga va boshqa saytlarga yuborilmaydi). Darhol manzildan o'chiriladi.
async function codeLogin() {
  const code = new URLSearchParams(location.hash.slice(1)).get('kod');
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const { token } = await api('codeLogin', { code });
    sessionStorage.setItem(TOKEN, token);
  } catch (error) {
    say(error.message, true);
  }
}

async function start() {
  try {
    settings = await api('config');
    await codeLogin();
    await show();
  } catch (error) {
    $('view').replaceChildren(card('Kabinet hozircha ishlamayapti', h('p', { text: error.message }),
      button('Qayta urinish', start), h('p', null, h('a', { href: '/hisoblagich/', text: 'Demo sahifaga o‘tish' }))));
  }
}

const burger = $('hamburger');
burger.addEventListener('click', () => {
  const open = $('nav-menu').classList.toggle('open');
  burger.setAttribute('aria-expanded', String(open));
});

start();
