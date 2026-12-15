/* Rumah Kita v2 — Service Worker (PWA Offline Shell + Network-First Code Updates + Network Pass-Through for Apps Script) */
const CACHE_VERSION = 'rumah-kita-v2.0.5';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/tokens.css',
  './css/app.css',
  './css/production.css',
  './js/config.js',
  './js/storage.js',
  './js/sync.js',
  './js/ui-modals.js',
  './js/app.js',
  './assets/hero-night-house.webp',
  './assets/avatar-wifey.webp',
  './assets/avatar-husband.webp',
  './assets/mascot-bunny.webp',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png',
  './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Jangan pernah cache permintaan POST atau API Google Apps Script / Telegram
  if (req.method !== 'GET' || url.hostname.includes('script.google.com') || url.hostname.includes('script.googleusercontent.com')) {
    return;
  }

  // Untuk font Google: stale-while-revalidate
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(req);
        const fetched = fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || fetched;
      })
    );
    return;
  }

  // Untuk aset aplikasi (same-origin):
  // - Navigasi / HTML / CSS / JS: network-first dengan fallback cache supaya iOS PWA segera terima UI baharu
  // - Imej, ikon & manifest: cache-first + stale-while-revalidate supaya pantas
  if (url.origin === self.location.origin) {
    const isCodeOrDoc =
      req.mode === 'navigate' ||
      req.destination === 'document' ||
      req.destination === 'script' ||
      req.destination === 'style' ||
      /\.(?:html|css|js)(?:\?|$)/i.test(url.pathname) ||
      url.pathname.endsWith('/');

    if (isCodeOrDoc) {
      event.respondWith(
        caches.open(CACHE_VERSION).then(async (cache) => {
          try {
            const netRes = await fetch(req);
            if (netRes && netRes.ok) {
              cache.put(req, netRes.clone());
            }
            return netRes;
          } catch {
            const cached = await cache.match(req);
            if (cached) return cached;
            if (req.mode === 'navigate' || req.destination === 'document') {
              return caches.match('./index.html');
            }
            return new Response('', { status: 503, statusText: 'Offline' });
          }
        })
      );
      return;
    }

    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => null);

        if (cached) {
          return cached;
        }
        const net = await networkPromise;
        return net || caches.match('./index.html');
      })
    );
  }
});
