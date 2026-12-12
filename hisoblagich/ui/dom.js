// Kichik DOM yordamchilari. Matn doim textContent orqali qo'yiladi (innerHTML ishlatilmaydi).
const SVG_NS = 'http://www.w3.org/2000/svg';

function fill(el, props, children) {
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'text') el.textContent = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child != null && child !== false) el.append(child);
  }
  return el;
}

export const h = (tag, props, ...children) => fill(document.createElement(tag), props, children);
export const s = (tag, props, ...children) => fill(document.createElementNS(SVG_NS, tag), props, children);

export const $ = (id) => document.getElementById(id);

/** Faqat ma'lumot o'zgarganda qayta chizadi (fokus va ekran o'quvchi bezovta bo'lmasin). */
export function patch(el, signature, build) {
  if (el.dataset.sig === signature) return;
  el.dataset.sig = signature;
  el.replaceChildren(...[build()].flat().filter(Boolean));
}

/* Toshkent vaqti (UTC+5) — brauzer vaqt zonasiga bog'liq emas. */
const local = (ms) => new Date(ms + 5 * 3600000);
const two = (n) => String(n).padStart(2, '0');
export const hhmm = (ms) => `${two(local(ms).getUTCHours())}:${two(local(ms).getUTCMinutes())}`;
export const ddmm = (ms) => `${two(local(ms).getUTCDate())}.${two(local(ms).getUTCMonth() + 1)}`;
export const stamp = (ms) => `${ddmm(ms)} ${hhmm(ms)}`;
