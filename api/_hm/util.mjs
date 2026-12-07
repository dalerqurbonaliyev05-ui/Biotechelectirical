// Umumiy yordamchilar (server). `_` bilan boshlangan papka Vercel'da alohida funksiya bo'lmaydi.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const sha256 = (text) => createHash('sha256').update(String(text)).digest('hex');
export const randomToken = (bytes = 24) => randomBytes(bytes).toString('base64url');

/** Javob vaqtidan sirni taxmin qilib bo'lmasin. */
export const safeEqual = (a, b) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

/** E.164 ko'rinishi. 9 xonali mahalliy raqamga +998 qo'shiladi. Noto'g'ri bo'lsa null. */
export function normalizePhone(input) {
  const text = String(input ?? '').trim();
  if (!/^\+?[\d\s()-]+$/.test(text)) return null;
  let digits = text.replace(/\D/g, '');
  if (digits.length === 9 && !text.startsWith('+')) digits = `998${digits}`;
  if (digits.startsWith('998') ? digits.length !== 12 : digits.length < 10 || digits.length > 15) return null;
  return `+${digits}`;
}

/** Ko'rsatish va loglar uchun: raqam hech qachon to'liq chiqmaydi. */
export const maskPhone = (phone) => (phone ? `${phone.slice(0, 4)} ${phone.slice(4, 6)} *** ** ${phone.slice(-2)}` : '');

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function readJson(request, maxBytes) {
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'So‘rov juda katta');
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'JSON noto‘g‘ri');
  }
}

export const clientIp = (request) => request.headers.get('x-real-ip')
  ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim()
  ?? 'nomalum';

/** Xatoni foydalanuvchiga tushunarli javobga aylantiradi; tafsilot (sir, raqam) tashqariga chiqmaydi. */
export function failure(error, log = console.error) {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  log('hm:', error?.name, error?.message);
  return json({ error: 'Serverda xatolik. Birozdan keyin urinib ko‘ring.' }, 500);
}
