// Do'kon: mahsulotlar ro'yxati, buyurtma (Google Sheets'ga + D1 zaxira) va admin amallari.
//   POST /api/dokon {action}          — list, order (ochiq); adminList, productSave, productDelete, orders (admin)
//   GET  /api/dokon/rasm/<id>?v=<ver> — mahsulot rasmi (uzoq kesh)
import { HttpError, json, readJson, sha256, normalizePhone, clientIp, failure } from './hm/util.mjs';
import { limit } from './hm/account.mjs';

const PHOTO_MAX = 300 * 1024; // base64 uzunligi
const PHOTO_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const parse = (s, fallback) => {
  try { return JSON.parse(s); } catch { return fallback; }
};

export function createShopStore(DB, { now = Date.now } = {}) {
  const st = (sql, ...args) => DB.prepare(sql).bind(...args.map((x) => (x === undefined ? null : x)));
  const row = (p) => ({
    id: p.id, name: p.name, price: p.price_uzs, summary: p.summary, specs: parse(p.specs, []),
    photo: p.photo_type ? `/api/dokon/rasm/${p.id}?v=${p.photo_v}` : null,
    active: Boolean(p.active), sort: p.sort, test: Boolean(p.is_test),
  });
  const COLS = 'id, name, price_uzs, summary, specs, photo_type, photo_v, active, sort, is_test';
  return {
    async products({ all = false } = {}) {
      const { results } = await st(`SELECT ${COLS} FROM hm_products ${all ? '' : 'WHERE active = 1'} ORDER BY sort, id`).all();
      return results.map(row);
    },
    async product(id) {
      const p = await st(`SELECT ${COLS} FROM hm_products WHERE id = ?`, id).first();
      return p ? row(p) : null;
    },
    async photo(id) {
      return st('SELECT photo, photo_type, photo_v FROM hm_products WHERE id = ? AND photo IS NOT NULL', id).first();
    },
    async save(p) {
      const t = now();
      if (p.id) {
        const photoSql = p.photo === undefined ? '' : ', photo = ?, photo_type = ?, photo_v = photo_v + 1';
        const photoArgs = p.photo === undefined ? [] : [p.photo?.data ?? null, p.photo?.type ?? null];
        const done = await st(`UPDATE hm_products SET name = ?, price_uzs = ?, summary = ?, specs = ?, active = ?, sort = ?, is_test = 0,
                               updated_ms = ?${photoSql} WHERE id = ? RETURNING id`,
        p.name, p.price, p.summary, JSON.stringify(p.specs), p.active ? 1 : 0, p.sort, t, ...photoArgs, p.id).first();
        return done?.id ?? null;
      }
      const made = await st(`INSERT INTO hm_products (name, price_uzs, summary, specs, active, sort, photo, photo_type, photo_v, updated_ms)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?) RETURNING id`,
      p.name, p.price, p.summary, JSON.stringify(p.specs), p.active ? 1 : 0, p.sort, p.photo?.data ?? null, p.photo?.type ?? null, t).first();
      return made.id;
    },
    async remove(id) {
      return (await st('DELETE FROM hm_products WHERE id = ?', id).run()).meta.changes > 0;
    },
    async addOrder(o) {
      const made = await st(`INSERT INTO hm_orders (created_ms, product_id, product_name, qty, name, phone, telegram, email, note)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, created_ms`,
      now(), o.productId, o.productName, o.qty, o.name, o.phone, o.telegram, o.email, o.note).first();
      return made;
    },
    async markSheets(id, ok, error) {
      await st('UPDATE hm_orders SET sheets_ok = ?, sheets_error = ? WHERE id = ?', ok ? 1 : 0, error, id).run();
    },
    async orders(limitN = 100) {
      const { results } = await st('SELECT * FROM hm_orders ORDER BY id DESC LIMIT ?', limitN).all();
      return results;
    },
    async cleanup() {
      // Buyurtmaning asosiy nusxasi Sheets'da: bazada shaxsiy ma'lumot 180 kundan ortiq saqlanmaydi.
      await st('DELETE FROM hm_orders WHERE created_ms < ?', now() - 180 * 86400000).run();
    },
  };
}

/** Google Apps Script veb-ilovasiga yuboradi (tools/google-sheets.gs). Xato bo'lsa buyurtma baribir saqlanadi. */
export async function sendToSheets(config, order, fetchFn = fetch) {
  if (!config.sheetsUrl || !config.sheetsSecret) return { ok: false, error: 'Sheets sozlanmagan' };
  try {
    const response = await fetchFn(config.sheetsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: config.sheetsSecret, order }),
      redirect: 'follow', // Apps Script javobni script.googleusercontent.com ga yo'naltiradi
    });
    const body = await response.json().catch(() => null);
    return response.ok && body?.ok ? { ok: true } : { ok: false, error: `Sheets javobi ${response.status}` };
  } catch (error) {
    return { ok: false, error: `Sheets: ${error?.name ?? 'xato'}` };
  }
}

function cleanProduct(body) {
  const name = text(body.name, 80);
  if (!name) throw new HttpError(400, 'Mahsulot nomini kiriting');
  const price = body.price === null || body.price === '' || body.price === undefined ? null : Number(body.price);
  if (price !== null && !(Number.isInteger(price) && price >= 0 && price <= 1e10)) throw new HttpError(400, 'Narx butun son (so‘m) bo‘lsin');
  if (!Array.isArray(body.specs) || body.specs.length > 20) throw new HttpError(400, 'Xususiyatlar ro‘yxati noto‘g‘ri');
  const specs = body.specs.map((s) => [text(s?.[0], 40), text(s?.[1], 120)]).filter(([k, v]) => k && v);
  let photo;
  if (body.photo === null) photo = null; // rasmni olib tashlash
  else if (body.photo !== undefined) {
    const type = text(body.photo?.type, 20);
    const data = typeof body.photo?.data === 'string' ? body.photo.data : '';
    if (!PHOTO_TYPES.has(type)) throw new HttpError(400, 'Rasm WebP, JPEG yoki PNG bo‘lsin');
    if (!data || data.length > PHOTO_MAX || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw new HttpError(400, 'Rasm 300 KB dan kichik bo‘lsin');
    photo = { type, data };
  }
  return {
    id: body.id == null ? null : Number(body.id),
    name, price, specs, photo,
    summary: text(body.summary, 400),
    active: body.active !== false,
    sort: Number.isInteger(Number(body.sort)) ? Number(body.sort) : 0,
  };
}

function cleanOrder(body) {
  if (text(body.website, 100)) throw new HttpError(400, 'Buyurtma qabul qilinmadi'); // bot tuzog'i (ko'rinmas maydon)
  const name = text(body.name, 80);
  const phone = normalizePhone(body.phone);
  const telegram = text(body.telegram, 40).replace(/^@/, '');
  const email = text(body.email, 120);
  const qty = Number(body.qty ?? 1);
  if (!name) throw new HttpError(400, 'Ismingizni kiriting');
  if (!phone) throw new HttpError(400, 'Telefon raqamini to‘g‘ri kiriting');
  if (telegram && !/^[A-Za-z0-9_]{4,32}$/.test(telegram)) throw new HttpError(400, 'Telegram username noto‘g‘ri');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email noto‘g‘ri');
  if (!(Number.isInteger(qty) && qty >= 1 && qty <= 100)) throw new HttpError(400, 'Soni 1–100');
  return { name, phone, telegram: telegram || null, email: email || null, qty, note: text(body.note, 500) || null };
}

async function requireAdmin(request, { auth, db, config }) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const userId = token ? await auth.getUserId(token) : null;
  const account = userId ? await db.rpc('hm_account', { p_user: userId }) : null;
  if (!account) throw new HttpError(401, 'Qaytadan kiring');
  if (!config.admins?.includes(account.login)) throw new HttpError(403, 'Bu bo‘lim faqat admin uchun');
  return account;
}

const PUBLIC = {
  async list(_, { shop }) {
    return { products: (await shop.products()).map(({ active, sort, ...p }) => p) };
  },

  async order(body, { shop, db, config, ip, fetchFn, waitUntil }) {
    const order = cleanOrder(body);
    const product = await shop.product(Number(body.product));
    if (!product?.active) throw new HttpError(404, 'Mahsulot topilmadi');
    await limit(db, `order:${sha256(ip)}`, 5, 3600);
    await limit(db, 'order:all', 200, 86400);
    const saved = await shop.addOrder({ ...order, productId: product.id, productName: product.name });
    const row = {
      id: saved.id, vaqt: new Date(saved.created_ms).toISOString(), mahsulot: product.name, narx: product.price, soni: order.qty,
      ism: order.name, telefon: order.phone, telegram: order.telegram ? `@${order.telegram}` : '', email: order.email ?? '', izoh: order.note ?? '',
    };
    const push = sendToSheets(config, row, fetchFn).then((r) => shop.markSheets(saved.id, r.ok, r.error ?? null));
    // Cloudflare'da javob kutmasdan yuboriladi; sinovda (waitUntil yo'q) oxirigacha kutiladi.
    if (waitUntil) waitUntil(push);
    else await push;
    return { ok: true, id: saved.id };
  },
};

const ADMIN = {
  async adminList(_, { shop }) {
    return { products: await shop.products({ all: true }) };
  },
  async productSave(body, { shop }) {
    const id = await shop.save(cleanProduct(body));
    if (!id) throw new HttpError(404, 'Mahsulot topilmadi');
    return { ok: true, id };
  },
  async productDelete(body, { shop }) {
    if (!await shop.remove(Number(body.id))) throw new HttpError(404, 'Mahsulot topilmadi');
    return { ok: true };
  },
  async orders(_, { shop }) {
    return { orders: await shop.orders() };
  },
};

export async function handleShop(request, deps) {
  try {
    const { pathname } = new URL(request.url);
    const image = pathname.match(/^\/api\/dokon\/rasm\/(\d{1,9})$/);
    if (image) {
      if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, 'Faqat GET');
      const p = await deps.shop.photo(Number(image[1]));
      if (!p) return new Response('topilmadi', { status: 404 });
      const bytes = Uint8Array.from(atob(p.photo), (c) => c.charCodeAt(0));
      return new Response(bytes, {
        headers: {
          'Content-Type': p.photo_type,
          'Cache-Control': 'public, max-age=31536000, immutable', // manzilda ?v= bor: rasm almashsa manzil ham o'zgaradi
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'cross-origin',
        },
      });
    }
    if (request.method !== 'POST') throw new HttpError(405, 'Faqat POST');
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw new HttpError(415, 'JSON kerak');
    const body = await readJson(request, 512 * 1024);
    const action = typeof body?.action === 'string' ? body.action : '';
    if (Object.hasOwn(PUBLIC, action)) return json(await PUBLIC[action](body, { ...deps, ip: clientIp(request) }));
    if (!Object.hasOwn(ADMIN, action)) throw new HttpError(400, 'Noma’lum amal');
    await requireAdmin(request, deps);
    return json(await ADMIN[action](body, deps));
  } catch (error) {
    return failure(error, deps.log);
  }
}
