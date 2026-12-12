// Do'kon admin paneli. Kirish — kabinet logini (/api/hm), huquq serverda tekshiriladi (HM_ADMINS).
// Sahifada kalit yo'q: admin bo'lmagan foydalanuvchi bu sahifani ochsa ham server 403 qaytaradi.
import { h, $, stamp } from '/hisoblagich/ui/dom.js';
import { apiUrl, serverReady } from '/hisoblagich/sozlama.js';

const TOKEN = 'hm_token'; // kabinet bilan bir xil sessiya, faqat shu varaqda
const PHOTO_PX = 900;
const PHOTO_MAX = 300 * 1024;

async function call(path, action, body = {}) {
  if (!serverReady()) throw new Error('Server hali ulanmagan (hisoblagich/sozlama.js → HM_API).');
  const token = sessionStorage.getItem(TOKEN);
  let response;
  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new Error('Internet aloqasini tekshiring.');
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  if (response.status === 401) sessionStorage.removeItem(TOKEN);
  throw Object.assign(new Error(data?.error ?? 'Server hozircha ishlamayapti.'), { status: response.status });
}
const shop = (action, body) => call('/api/dokon', action, body);

function say(text, isError = false) {
  const box = $('message');
  box.textContent = text ?? '';
  box.hidden = !text;
  box.classList.toggle('is-error', isError);
  if (text) box.scrollIntoView({ block: 'nearest' });
}

async function run(control, work) {
  say();
  if (control) control.disabled = true;
  try {
    await work();
  } catch (error) {
    say(error.message, true);
    if (error.status === 401) await show();
  } finally {
    if (control) control.disabled = false;
  }
}

const button = (text, onClick, extra = '') => {
  const el = h('button', { type: 'button', class: `hm-btn ${extra}`, text });
  el.addEventListener('click', () => run(el, onClick));
  return el;
};
const input = (label, props) => h('label', null, label, h('input', { type: 'text', ...props }));
const card = (title, ...children) => h('section', { class: 'hm-card' }, h('h2', { text: title }), ...children);
const som = (n) => (n == null ? 'kelishiladi' : `${n.toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m`);

/* ---------- Kirish ---------- */

function loginView() {
  const submit = h('button', { type: 'submit', class: 'hm-btn hm-btn-primary', text: 'Kirish' });
  const form = h('form', { class: 'kb-form' },
    input('Login', { name: 'login', autocomplete: 'username', required: true }),
    h('label', null, 'Parol', h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true })),
    submit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(submit, async () => {
      const { token } = await call('/api/hm', 'login', { login: form.elements.login.value, password: form.elements.password.value });
      sessionStorage.setItem(TOKEN, token);
      await show();
    });
  });
  return card('Kirish', h('p', { class: 'hm-muted', text: 'Kabinetdagi login va parolingiz.' }), form);
}

/* ---------- Rasm: brauzerda kichraytiriladi (WebP, eni ≤ 900 px) ---------- */

async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale),
  });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    for (const type of ['image/webp', 'image/jpeg']) {
      const url = canvas.toDataURL(type, quality);
      const [head, data] = url.split(',');
      const actual = head.slice(5, head.indexOf(';'));
      if (data.length <= PHOTO_MAX && (actual === 'image/webp' || actual === 'image/jpeg')) return { type: actual, data, url };
    }
  }
  throw new Error('Rasm juda katta. Kichikroq rasm tanlang.');
}

/* ---------- Mahsulot tahriri ---------- */

function specRow([k, v] = ['', '']) {
  const row = h('div', { class: 'dk-spec' },
    input('Xususiyat', { value: k, maxlength: 40, 'data-k': '' }),
    input('Qiymati', { value: v, maxlength: 120, 'data-v': '' }));
  const del = h('button', { type: 'button', class: 'hm-btn hm-btn-small', text: 'O‘chirish' });
  del.addEventListener('click', () => row.remove());
  row.append(del);
  return row;
}

function editor(p = { name: '', price: null, summary: '', specs: [], active: true, sort: 0 }) {
  let photo; // undefined — o'zgarmaydi, null — olib tashlanadi, {type, data} — yangi
  const specs = h('div', { class: 'kb-form' }, p.specs.map(specRow));
  const preview = h('img', { class: 'dk-preview', alt: 'Rasm', hidden: !p.photo, src: p.photo ? apiUrl(p.photo) : null });
  const file = h('input', { type: 'file', accept: 'image/*' });
  file.addEventListener('change', () => run(file, async () => {
    if (!file.files[0]) return;
    photo = await shrink(file.files[0]);
    preview.src = photo.url;
    preview.hidden = false;
  }));
  const addSpec = h('button', { type: 'button', class: 'hm-btn hm-btn-small', text: '+ Xususiyat' });
  addSpec.addEventListener('click', () => specs.append(specRow()));
  const removePhoto = h('button', { type: 'button', class: 'hm-btn hm-btn-small', text: 'Rasmni olib tashlash' });
  removePhoto.addEventListener('click', () => { photo = null; preview.hidden = true; });

  const submit = h('button', { type: 'submit', class: 'hm-btn hm-btn-primary', text: 'Saqlash' });
  const form = h('form', { class: 'kb-form' },
    input('Nomi', { name: 'name', value: p.name, maxlength: 80, required: true }),
    h('label', null, 'Narxi, so‘m (bo‘sh — «kelishiladi»)', h('input', { type: 'number', name: 'price', min: 0, step: 1, value: p.price ?? '' })),
    h('label', null, 'Qisqa tavsif', h('textarea', { name: 'summary', rows: 3, maxlength: 400, text: p.summary })),
    h('h3', { text: 'Xususiyatlar' }), specs, addSpec,
    h('h3', { text: 'Rasm' }), preview, h('div', { class: 'kb-actions' }, file, removePhoto),
    h('label', null, 'Tartib raqami (kichigi oldinda)', h('input', { type: 'number', name: 'sort', step: 1, value: p.sort })),
    h('label', { class: 'kb-check' }, h('input', { type: 'checkbox', name: 'active', checked: p.active }), 'Saytda ko‘rinsin'),
    h('div', { class: 'kb-actions' }, submit, button('Bekor qilish', show)));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(submit, async () => {
      const f = form.elements;
      await shop('productSave', {
        id: p.id, name: f.name.value, price: f.price.value === '' ? null : Number(f.price.value), summary: f.summary.value,
        specs: [...specs.querySelectorAll('.dk-spec')].map((r) => [r.querySelector('[data-k]').value, r.querySelector('[data-v]').value]),
        sort: Number(f.sort.value) || 0, active: f.active.checked,
        ...(photo !== undefined && { photo: photo && { type: photo.type, data: photo.data } }),
      });
      await show();
      say('Saqlandi.');
    });
  });
  $('view').replaceChildren(card(p.id ? `Tahrirlash: ${p.name}` : 'Yangi mahsulot', form));
  window.scrollTo({ top: 0 });
}

/* ---------- Ro'yxat va buyurtmalar ---------- */

function productRow(p) {
  const thumb = p.photo ? h('img', { src: apiUrl(p.photo), alt: '', loading: 'lazy' }) : h('span', { class: 'dk-thumb', text: '⚡' });
  return h('div', { class: `dk-row${p.active ? '' : ' dk-off'}` }, thumb,
    h('div', null, h('strong', { text: p.name }), h('div', { class: 'hm-muted', text: `${som(p.price)}${p.active ? '' : ' · yashirin'}${p.test ? ' · sinov' : ''}` })),
    h('div', { class: 'kb-actions' },
      button('Tahrirlash', async () => editor(p), 'hm-btn-small'),
      button('O‘chirish', async () => {
        if (!confirm(`«${p.name}» o‘chirilsinmi?`)) return;
        await shop('productDelete', { id: p.id });
        await show();
      }, 'hm-btn-small kb-danger')));
}

function ordersTable(orders) {
  if (!orders.length) return h('p', { class: 'hm-muted', text: 'Hozircha buyurtma yo‘q.' });
  const head = ['№', 'Vaqt', 'Mahsulot', 'Soni', 'Ism', 'Telefon', 'Telegram', 'Email', 'Sheets'];
  return h('div', { class: 'dk-orders' }, h('table', null,
    h('thead', null, h('tr', null, head.map((t) => h('th', { text: t })))),
    h('tbody', null, orders.map((o) => h('tr', null,
      h('td', { text: o.id }), h('td', { text: stamp(o.created_ms) }), h('td', { text: o.product_name }), h('td', { text: o.qty }),
      h('td', { text: o.name }), h('td', { text: o.phone }), h('td', { text: o.telegram ? `@${o.telegram}` : '' }),
      h('td', { text: o.email ?? '' }),
      h('td', o.sheets_ok ? { text: '✓' } : { class: 'dk-bad', text: o.sheets_error ?? 'yo‘q', title: 'Google Sheets’ga yozilmadi' }))))));
}

async function show() {
  if (!sessionStorage.getItem(TOKEN)) {
    $('view').replaceChildren(loginView());
    return;
  }
  try {
    const [{ products }, { orders }] = await Promise.all([shop('adminList'), shop('orders')]);
    $('view').replaceChildren(
      card('Mahsulotlar', products.map(productRow), h('div', { class: 'kb-actions' },
        button('+ Yangi mahsulot', async () => editor(), 'hm-btn-primary'),
        h('a', { class: 'hm-btn', href: '/hisoblagich/dokon/', text: 'Do‘konni ochish' }))),
      card('Oxirgi buyurtmalar', h('p', { class: 'hm-muted', text: 'Asosiy ro‘yxat Google Sheets jadvalida. Bu yerda 180 kunlik zaxira nusxa.' }), ordersTable(orders)),
      h('div', { class: 'kb-actions' }, button('Chiqish', async () => { sessionStorage.removeItem(TOKEN); await show(); })));
  } catch (error) {
    if (error.status === 403) {
      sessionStorage.removeItem(TOKEN);
      $('view').replaceChildren(loginView());
    }
    if (error.status !== 401) say(error.message, true);
    else $('view').replaceChildren(loginView());
  }
}

show();
