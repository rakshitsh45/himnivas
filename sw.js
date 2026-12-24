const CACHE_NAME = 'himnivas-v46';
const STATIC_ASSETS = [
  './',
  './index.html',
  './pricing.html',
  './pricing.css?v=3',
  './pricing.js?v=4',
  './about.html',
  './contact.html',
  './privacy.html',
  './terms.html',
  './styles.css?v=25',
  './theme.css?v=15',
  './config.js?v=9',
  './app.js?v=35',
  './india-locations.json',
  './india-institutes.json',
  './map-style.json?v=2',
  './manifest.json',
  './favicon.ico',
  './favicon-48x48.png',
  './favicon-96x96.png',
  './favicon-192x192.png',
  './icon-512x512.png',
  './icon-maskable-192x192.png',
  './icon-maskable-512x512.png',
  './icon.svg',
  './icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin) {
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/uploads/') ||
      url.pathname.startsWith('/.well-known/')
    ) return;
    // Network-first bypassing stale HTTP cache so new releases load immediately
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request).then((cached) => {
            if (cached) return cached;
            if (event.request.mode === 'navigate') {
              return caches.match('./index.html').then((shell) => shell || caches.match('./'));
            }
            return undefined;
          })
        )
    );
  }
});
