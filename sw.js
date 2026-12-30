// Muestra los avisos y permite abrir la página sin internet (para leer lo privado).
const CAJA = 'nosotros-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const c of await caches.keys()) if (c.startsWith('nosotros-') && c !== CAJA) await caches.delete(c);
  await self.clients.claim();
})()));

// El aviso llega vacío y el texto es siempre el mismo: no cuenta nada a quien mire el celular.
self.addEventListener('push', (e) => e.waitUntil((async () => {
  await self.registration.showNotification('Nosotros', { body: 'Tenés una novedad.', icon: './img/icono-192.png', tag: 'novedad', renotify: true });
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage('novedad');
})()));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [abierta] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (abierta) { abierta.postMessage('novedad'); return abierta.focus(); }
    return self.clients.openWindow('./');
  })());
});

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const caja = await caches.open(CAJA);
    try {
      const r = await fetch(e.request, e.request.mode === 'navigate' ? {} : { cache: 'no-cache' });
      if (r.ok) e.waitUntil(caja.put(e.request, r.clone()));
      return r;
    } catch (x) {
      const g = await caja.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
      if (g) return g;
      throw x;
    }
  })());
});
