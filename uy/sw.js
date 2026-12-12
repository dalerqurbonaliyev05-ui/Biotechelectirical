// «Uy» service worker — FAQAT /uy/ doirasi (asosiy sayt va boshqa bo‘limlar keshiga tegmaydi).
// Strategiya: tarmoq birinchi (yangi deploy darhol ko‘rinadi), tarmoq yo‘q/sust bo‘lsa — kesh (sinfda internet sust bo‘lsa ishlasin).
// O‘rnatishda: sahifa, uslublar, yig‘ilgan JS (build/manifest.json), house.json, barcha sxemalar, nazariya namunasi oldindan keshlanadi.
const KESH = 'uy-v3';
const ASOSIY = ['./', 'index.html', 'uy.css', 'vendor/lab-v1/lab.css', 'house.json', 'schemes/royxat.json', 'theory/namuna.json', 'manifest.webmanifest', 'ikonka/uy-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(KESH);
    const fayllar = [...ASOSIY];
    try { const m = await (await fetch('build/manifest.json', { cache: 'no-cache' })).json(); fayllar.push('build/manifest.json', ...Object.keys(m.chiqishlar || {}).map((f) => `build/${f}`)); } catch (err) { /* keyin keshlanadi */ }
    try { const r = await (await fetch('schemes/royxat.json', { cache: 'no-cache' })).json(); fayllar.push(...(r.sxemalar || []).map((id) => `schemes/${id}.json`)); } catch (err) { /* keyin keshlanadi */ }
    await Promise.all(fayllar.map((f) => c.add(new Request(f, { cache: 'no-cache' })).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('uy-') && k !== KESH) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(KESH);
    try {
      const tarmoq = await Promise.race([fetch(r), new Promise((_, rad) => setTimeout(() => rad(new Error('sekin')), 6000))]);
      if (tarmoq.ok) c.put(r, tarmoq.clone());
      return tarmoq;
    } catch (err) {
      const k = await c.match(r, { ignoreSearch: r.mode === 'navigate' });
      if (k) return k;
      throw err;
    }
  })());
});
