// Red primero, caché de respaldo: siempre se juega con la última versión publicada y, si no hay
// conexión, la app abre igual. No toca nada que no sea de este sitio.
const CACHE = 'aword-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('aword-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : e.request;
    try {
      // no-cache: pregunta siempre al servidor; si no, GitHub Pages deja la copia vieja 10 minutos
      const res = await fetch(e.request, { cache: 'no-cache' });
      if (res.ok) cache.put(key, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await cache.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
