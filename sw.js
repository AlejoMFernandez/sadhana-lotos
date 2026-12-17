// Service worker: permite instalar la tarjeta y recibir los avisos (Web Push).
const C = 'sadhana-lotos-v3';
const BASE = ['/', '/css/app.css?v=2', '/css/tarjeta.css?v=3', '/js/app.js?v=3', '/js/api.js', '/js/sonido.js?v=2', '/js/qrcode.js?v=1', '/img/logo.webp', '/img/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(BASE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: u.pathname === '/' })));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (er) { d = { cuerpo: e.data && e.data.text() }; }
  const titulo = d.titulo || 'Sadhana';
  e.waitUntil(Promise.all([
    self.registration.showNotification(titulo, {
      body: d.cuerpo || '',
      icon: '/img/icon-192.png',
      badge: '/img/badge-96.png',
      tag: d.tag || 'sadhana',
      renotify: true,
      data: { url: d.url || '/' }
    }),
    // si la tarjeta está abierta, que se actualice al toque
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage({ tipo: 'aviso' })))
  ]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if (new URL(c.url).origin === self.location.origin && 'focus' in c) { c.navigate && c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
