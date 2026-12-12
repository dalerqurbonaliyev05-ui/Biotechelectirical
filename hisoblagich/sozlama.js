// Hisoblagich serveri (Cloudflare Worker) manzili. Sayt Vercel'da, server Cloudflare'da.
// Deploy'dan keyin wrangler bergan manzilni shu yerga yozing, masalan:
//   export const HM_API = 'https://hisoblagich-api.<sizning-subdomen>.workers.dev';
// Bu manzil ochiq bo'lishi mumkin: unda kalit yo'q, kirish API kalit / sessiya bilan.
export const HM_API = '';

/** Server manzili + yo'l. HM_API bo'sh bo'lsa, server hali ulanmagan. */
export const apiUrl = (path) => `${HM_API.replace(/\/+$/, '')}${path}`;
export const serverReady = () => HM_API !== '';
