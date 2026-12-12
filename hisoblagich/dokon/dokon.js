// Do'kon sahifasi: mahsulotlar serverdan (/api/dokon), buyurtma forma orqali.
// Sahifada hech qanday kalit yo'q: server manzili ochiq, buyurtma Google Sheets'ga serverning o'zidan yuboriladi.
import { h, $ } from '/hisoblagich/ui/dom.js';
import { apiUrl, serverReady } from '/hisoblagich/sozlama.js';

const som = (n) => (n == null ? 'Narxi kelishiladi' : `${n.toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m`);

async function shop(action, body = {}) {
  if (!serverReady()) throw new Error('Do‘kon serveri hali ulanmagan. Tez orada ishga tushadi.');
  let response;
  try {
    response = await fetch(apiUrl('/api/dokon'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new Error('Internet aloqasini tekshiring.');
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  throw new Error(data?.error ?? 'Server hozircha ishlamayapti.');
}

function say(box, text, isError = false) {
  box.textContent = text ?? '';
  box.hidden = !text;
  box.classList.toggle('is-error', isError);
}

let chosen = null;

/** Mahsulot nomidan taxminiy rasm: korxona, rozetka yoki uy to'plami. */
function fallbackPhoto(name = '') {
  const n = name.toLowerCase();
  if (n.includes('korxona') || n.includes('3 faza') || n.includes('uch faza')) return '/hisoblagich/dokon/rasm/korxona.svg';
  if (n.includes('rozetka')) return '/hisoblagich/dokon/rasm/rozetka.svg';
  return '/hisoblagich/dokon/rasm/uy.svg';
}

function productCard(p) {
  // Admin rasm yuklamagan bo'lsa — to'plam turiga mos taxminiy rasm (dokon/rasm/*.svg).
  const photo = p.photo
    ? h('img', { src: apiUrl(p.photo), alt: p.name, loading: 'lazy', width: 400, height: 300 })
    : h('img', { src: fallbackPhoto(p.name), alt: `${p.name} — taxminiy ko‘rinish`, loading: 'lazy', width: 400, height: 300 });
  const order = h('button', { type: 'button', class: 'hm-btn hm-btn-primary', text: 'Buyurtma berish' });
  order.addEventListener('click', () => openOrder(p));
  return h('article', { class: 'hm-card dk-card' },
    h('div', { class: 'dk-photo' }, photo),
    p.test && h('span', { class: 'dk-test', text: 'Sinov mahsuloti' }),
    h('h2', { text: p.name }),
    h('p', { class: 'dk-price', text: som(p.price) }),
    p.summary && h('p', { class: 'hm-sub', text: p.summary }),
    p.specs.length > 0 && h('dl', { class: 'dk-specs' }, p.specs.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])),
    order);
}

function openOrder(p) {
  chosen = p;
  $('order-product').textContent = `${p.name} — ${som(p.price)}`;
  say($('order-message'));
  $('order').showModal();
  $('order-form').elements.name.focus();
}

async function sendOrder(event) {
  event.preventDefault();
  const form = $('order-form');
  const box = $('order-message');
  const f = form.elements;
  if (!f.name.value.trim() || !f.phone.value.trim()) return say(box, 'Ism va telefon raqamini kiriting.', true);
  const send = $('order-send');
  send.disabled = true;
  say(box);
  try {
    const { id } = await shop('order', {
      product: chosen.id, name: f.name.value, phone: f.phone.value, telegram: f.telegram.value,
      email: f.email.value, qty: Number(f.qty.value), note: f.note.value, website: f.website.value,
    });
    form.reset();
    $('order').close();
    say($('message'), `Rahmat! Buyurtmangiz qabul qilindi (№ ${id}). Tez orada siz bilan bog‘lanamiz.`);
    $('message').scrollIntoView({ block: 'nearest' });
  } catch (error) {
    say(box, error.message, true);
  } finally {
    send.disabled = false;
  }
}

async function main() {
  $('order-form').addEventListener('submit', sendOrder);
  $('order-close').addEventListener('click', () => $('order').close());
  const list = $('products');
  try {
    const { products } = await shop('list');
    list.replaceChildren(...(products.length ? products.map(productCard) : [h('p', { class: 'hm-card', text: 'Hozircha mahsulot yo‘q.' })]));
  } catch (error) {
    list.replaceChildren(h('p', { class: 'hm-card', text: error.message }));
  }
}

main();
