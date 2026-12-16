// Service worker mínimo: permite instalar la tarjeta. No guarda datos de la tarjeta.
const C = 'sadhana-lotos-v1';
const BASE = ['/', '/css/app.css?v=1', '/css/tarjeta.css?v=1', '/js/app.js?v=1', '/js/api.js', '/js/qrcode.js?v=1', '/img/logo.webp', '/img/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(BASE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: u.pathname === '/' })));
});
