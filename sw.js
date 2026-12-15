const CACHE_PREFIX = 'roi-toolkit-snapshot-';
const DEFAULT_CACHE = 'roi-toolkit-snapshot-initial';
let activeCacheName = null;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/browserconfig.xml',
  '/favicon.png',
  '/favicon.ico',
  '/tools/styles.css',
  '/tools/sow-roi-estimator.html',
  '/tools/process-finops-advisor.html',
  '/tools/value-funnel-estimator.html',
  '/src/core/roi-engine.js',
  '/src/pwa/pwa-client.js',
  '/docs/SOLUTION_APPROACH.md',
  '/icons/icon-48.png',
  '/icons/icon-144.png',
  '/icons/icon-150.png',
  '/icons/icon-192.png',
  '/icons/icon-256.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png'
];

async function resolveActiveCacheName() {
  const keys = await caches.keys();
  const snapshots = keys.filter((k) => k.startsWith(CACHE_PREFIX));
  if (activeCacheName && snapshots.includes(activeCacheName)) {
    return activeCacheName;
  }
  const custom = snapshots.find((k) => k !== DEFAULT_CACHE);
  if (custom) {
    activeCacheName = custom;
    return custom;
  }
  activeCacheName = DEFAULT_CACHE;
  return DEFAULT_CACHE;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(DEFAULT_CACHE).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = await resolveActiveCacheName();
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k !== keep)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'ACTIVATE_SNAPSHOT' && typeof data.cacheName === 'string' && data.cacheName.startsWith(CACHE_PREFIX)) {
    activeCacheName = data.cacheName;
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== activeCacheName)
            .map((k) => caches.delete(k))
        )
      )
    );
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept /sw.js
  if (url.pathname === '/sw.js' || url.pathname.endsWith('/sw.js')) return;

  // Never intercept or cache updater requests or cross-origin requests
  if (url.origin !== self.location.origin) return;
  if (url.port === '8765' || url.pathname === '/latest') return;

  event.respondWith((async () => {
    const cacheName = await resolveActiveCacheName();
    const cache = await caches.open(cacheName);

    if (request.mode === 'navigate') {
      const normalizedPath = url.pathname === '/' ? '/index.html' : url.pathname;
      const cachedPage =
        (await cache.match(normalizedPath, { ignoreSearch: true })) ||
        (await cache.match(url.pathname, { ignoreSearch: true })) ||
        (await cache.match('/index.html'));
      if (cachedPage) return cachedPage;
    } else {
      const cachedAsset = await cache.match(url.pathname, { ignoreSearch: true });
      if (cachedAsset) return cachedAsset;
    }

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === 'basic') {
        cache.put(url.pathname, response.clone());
      }
      return response;
    } catch (_err) {
      if (request.mode === 'navigate') {
        const fallback = await cache.match('/index.html');
        if (fallback) return fallback;
      }
      return new Response('Offline — cached snapshot unavailable for this route.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
