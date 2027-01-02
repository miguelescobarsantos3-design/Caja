
// Caja 2026 — Service Worker
const SW_VERSION = '20270102-03';
const CACHE_NAME = 'caja-2026-' + SW_VERSION;
// Librerías con versión fija: se guardan para que la app abra completa aun sin señal
const LIBS = 'caja-librerias-v1';
 
// Archivos esenciales que se cachean al instalar
const SHELL = [
  './',
  './index.html',
  './manifest.json'
];
 
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
  );
  self.skipWaiting();
});
 
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Borrar cachés viejos (de versiones anteriores)
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(k => k !== CACHE_NAME && k !== LIBS).map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});
 
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
 
  if (/gstatic\.com\/firebasejs\/|cdnjs\.cloudflare\.com\/ajax\/libs\//.test(req.url)) {
    event.respondWith((async () => {
      const guardado = await caches.match(req.url);
      if (guardado) return guardado;
      try {
        const r = await fetch(req.url, { mode: 'cors' });
        if (r.ok) { const c = await caches.open(LIBS); await c.put(req.url, r.clone()); return r; }
      } catch (e) {}
      return fetch(req);
    })());
    return;
  }

  // Datos de la nube: siempre red, nunca caché
  if (
    req.url.includes('gstatic.com') ||
    req.url.includes('firebase') ||
    req.url.includes('googleapis') ||
    req.url.includes('firestore')
  ) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }
 
  // Navegación principal (index.html): red primero, caché como respaldo
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-store' });
        // Guardar la versión fresca en caché
        if (fresh.ok) { const cache = await caches.open(CACHE_NAME); cache.put('./index.html', fresh.clone()); return fresh; }
        return (await caches.match('./index.html')) || fresh;
      } catch (err) {
        // Sin red: servir del caché
        const cached = await caches.match('./index.html');
        if (cached) return cached;
        return new Response(
          '<!doctype html><meta charset="utf-8"><title>Sin conexión</title><body style="font-family:sans-serif;padding:24px"><h2>Sin conexión</h2><p>Revisa tu internet y vuelve a abrir la app.</p></body>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    })());
    return;
  }
 
  // Todo lo demás: red primero, caché como respaldo
  event.respondWith(fetch(req).catch(() => caches.match(req)));
});
