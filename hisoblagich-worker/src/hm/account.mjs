// POST /api/hm {action, ...} — ro'yxatdan o'tish, kirish, hisoblagichlar, Telegramga ulash.
// Har kim o'zi ro'yxatdan o'tadi (HM_REGISTRATION=open bo'lsa). Email so'ralmaydi: login + parol.
import { CATALOG } from '../../../hisoblagich/engine/catalog.js';
import { HttpError, json, readJson, sha256, randomToken, normalizePhone, maskPhone, clientIp, failure } from './util.mjs';

const LOGIN = /^[a-z0-9_.-]{3,32}$/;
const LINK_TTL_S = 15 * 60;
const email = (login) => `${login}@hm.invalid`; // ro'yxatdan o'tkazib bo'lmaydigan domen: xat yuborilmaydi

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const newKey = () => `hm_${randomToken(32)}`;

export function cleanDevices(input) {
  if (!Array.isArray(input) || input.length > 20) throw new HttpError(400, 'Qurilmalar ro‘yxati noto‘g‘ri');
  const count = {};
  return input.map((d) => {
    const kind = d?.kind;
    if (!Object.hasOwn(CATALOG, kind)) throw new HttpError(400, 'Noma’lum qurilma turi');
    count[kind] = (count[kind] ?? 0) + 1;
    const watts = Number(d.nominalW);
    if (d.nominalW != null && d.nominalW !== '' && !(watts >= 1 && watts <= 20000)) throw new HttpError(400, 'Quvvat 1–20000 Vt bo‘lsin');
    return {
      key: count[kind] === 1 ? kind : `${kind}-${count[kind]}`,
      kind,
      label: text(d.label, 40) || null,
      nominal_w: watts >= 1 ? watts : CATALOG[kind].nominalW,
    };
  });
}

async function limit(db, bucket, max, windowS) {
  if (!await db.rpc('hm_rate_hit', { p_bucket: bucket, p_limit: max, p_window_s: windowS })) {
    throw new HttpError(429, 'Urinishlar juda ko‘p. Keyinroq qayta urining.');
  }
}

const found = (ok) => {
  if (!ok) throw new HttpError(404, 'Hisoblagich topilmadi');
};

const PUBLIC = {
  async config(_, { config }) {
    return { registration: config.registrationOpen, telegram: Boolean(config.botToken && config.botUsername) };
  },

  async register(body, { db, auth, config, ip }) {
    if (!config.registrationOpen) throw new HttpError(403, 'Ro‘yxatdan o‘tish hozircha yopiq');
    const login = text(body.login, 40).toLowerCase();
    const name = text(body.name, 60);
    const phone = normalizePhone(body.phone);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!LOGIN.test(login)) throw new HttpError(400, 'Login: 3–32 ta lotin harfi, raqam, nuqta, chiziqcha');
    if (password.length < 8 || password.length > 72) throw new HttpError(400, 'Parol kamida 8 belgi bo‘lsin');
    if (!name) throw new HttpError(400, 'Ismni kiriting');
    if (!phone?.startsWith('+998')) throw new HttpError(400, 'Telefon raqami +998 bilan, 9 xonali bo‘lsin');
    if (body.consent !== true) throw new HttpError(400, 'Ma’lumotlarni saqlashga rozilik kerak');
    await limit(db, `register:${sha256(ip)}`, 5, 3600);
    await limit(db, 'register:all', 30, 86400);

    const userId = await auth.createUser(email(login), password);
    if (!userId) throw new HttpError(409, 'Bu login band');
    try {
      await db.rpc('hm_owner_create', { p_user: userId, p_login: login, p_name: name, p_phone: phone });
    } catch (error) {
      await auth.deleteUser(userId);
      throw error;
    }
    const session = await auth.signIn(email(login), password);
    return { token: session.token, expiresIn: session.expiresIn };
  },

  async login(body, { db, auth, ip }) {
    const login = text(body.login, 40).toLowerCase();
    const password = typeof body.password === 'string' ? body.password.slice(0, 72) : '';
    if (!LOGIN.test(login) || !password) throw new HttpError(401, 'Login yoki parol noto‘g‘ri');
    await limit(db, `login:${login}`, 10, 900);
    await limit(db, `login-ip:${sha256(ip)}`, 30, 900);
    const session = await auth.signIn(email(login), password);
    if (!session) throw new HttpError(401, 'Login yoki parol noto‘g‘ri');
    return { token: session.token, expiresIn: session.expiresIn };
  },
};

const PRIVATE = {
  async me(_, { account }) {
    return { ...account, phone: maskPhone(account.phone) };
  },

  async meterCreate(body, { db, userId, config }) {
    const label = text(body.label, 60);
    if (!label) throw new HttpError(400, 'Hisoblagich nomini kiriting');
    const key = newKey();
    const result = await db.rpc('hm_meter_create', {
      p_user: userId, p_label: label, p_key_hash: sha256(key), p_devices: cleanDevices(body.devices ?? []),
      p_max_total: config.maxMeters, p_max_own: config.maxPerOwner,
    });
    if (result.error === 'limit_own') throw new HttpError(409, `Bitta hisobda ko‘pi bilan ${config.maxPerOwner} ta hisoblagich`);
    if (result.error === 'limit_total') throw new HttpError(409, 'Tizimda bo‘sh o‘rin qolmagan');
    return { id: result.id, apiKey: key }; // kalit faqat shu javobda ko'rinadi
  },

  async meterUpdate(body, { db, userId }) {
    found(await db.rpc('hm_meter_update', {
      p_user: userId, p_meter: text(body.meter, 40), p_label: text(body.label, 60) || null, p_key_hash: null,
      p_devices: body.devices === undefined ? null : cleanDevices(body.devices),
    }));
    return { ok: true };
  },

  async meterKey(body, { db, userId }) {
    const key = newKey();
    found(await db.rpc('hm_meter_update', {
      p_user: userId, p_meter: text(body.meter, 40), p_label: null, p_key_hash: sha256(key), p_devices: null,
    }));
    return { apiKey: key };
  },

  async meterDelete(body, { db, userId }) {
    found(await db.rpc('hm_meter_delete', { p_user: userId, p_meter: text(body.meter, 40) }));
    return { ok: true };
  },

  async link(_, { db, userId, config }) {
    if (!config.botToken || !config.botUsername) throw new HttpError(503, 'Telegram bot hali sozlanmagan');
    const code = randomToken(24);
    await db.rpc('hm_link_create', { p_user: userId, p_code_hash: sha256(code), p_ttl_s: LINK_TTL_S });
    return { url: `https://t.me/${config.botUsername}?start=${code}`, expiresInS: LINK_TTL_S };
  },

  async unlink(_, { db, userId }) {
    await db.rpc('hm_unlink', { p_user: userId });
    return { ok: true };
  },

  async accountDelete(_, { auth, userId }) {
    await auth.deleteUser(userId); // egasi, hisoblagich va o'qishlar kaskad bilan o'chadi
    return { ok: true };
  },
};

export async function handleAccount(request, deps) {
  try {
    if (request.method !== 'POST') throw new HttpError(405, 'Faqat POST');
    // Boshqa saytdan yuborilgan oddiy forma so'rovlari JSON bo'lmaydi — rad etiladi.
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw new HttpError(415, 'JSON kerak');
    const body = await readJson(request, 16 * 1024);
    const action = typeof body?.action === 'string' ? body.action : '';
    if (Object.hasOwn(PUBLIC, action)) return json(await PUBLIC[action](body, { ...deps, ip: clientIp(request) }));
    if (!Object.hasOwn(PRIVATE, action)) throw new HttpError(400, 'Noma’lum amal');

    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    const userId = token ? await deps.auth.getUserId(token) : null;
    const account = userId ? await deps.db.rpc('hm_account', { p_user: userId }) : null;
    if (!account) throw new HttpError(401, 'Qaytadan kiring');
    return json(await PRIVATE[action](body, { ...deps, userId, account }));
  } catch (error) {
    return failure(error, deps.log);
  }
}
