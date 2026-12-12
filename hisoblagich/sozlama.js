// Hisoblagich serveri (Cloudflare Worker) manzili. Sayt Vercel'da, server Cloudflare'da.
// Deploy'dan keyin wrangler bergan manzilni shu yerga yozing, masalan:
//   export const HM_API = 'https://hisoblagich-api.<sizning-subdomen>.workers.dev';
// Bu manzil ochiq bo'lishi mumkin: unda kalit yo'q, kirish API kalit / sessiya bilan.
export const HM_API = 'https://hisoblagich-api.dalerqurbonaliyev05.workers.dev';
// Telegram bot username'i (@ siz), masalan 'energyvibe_hisob_bot'. Bo'sh bo'lsa Telegram tugmasi ko'rinmaydi.
export const HM_BOT = '';
export const botLink = (start) => (HM_BOT ? `https://t.me/${HM_BOT}${start ? `?start=${start}` : ''}` : null);

/** Server manzili + yo'l. HM_API bo'sh bo'lsa, server hali ulanmagan. */
export const apiUrl = (path) => `${HM_API.replace(/\/+$/, '')}${path}`;
export const serverReady = () => HM_API !== '';
