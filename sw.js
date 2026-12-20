const CACHE_PREFIX = 'roi-toolkit-snapshot-';
const DEFAULT_CACHE = 'roi-toolkit-snapshot-v12';
let activeCacheName = null;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/browserconfig.xml',
  '/favicon.png',
  '/favicon.ico',
  '/tools/styles.css',
  '/tools/roi-advisor-agent.html',
  '/tools/sow-roi-estimator.html',
  '/tools/process-finops-advisor.html',
  '/tools/value-funnel-estimator.html',
  '/tools/playbook.html',
  '/src/core/roi-engine.js',
  '/src/agent/llm-client.js',
  '/src/agent/doc-extractor.js',
  '/src/agent/advisor-agent.js',
  '/src/pwa/pwa-client.js',
  '/src/ui/glossary.js',
  '/src/ui/print-memo.js',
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
  if (snapshots.includes(DEFAULT_CACHE)) {
    activeCacheName = DEFAULT_CACHE;
    return DEFAULT_CACHE;
  }
  const latest = snapshots.find((k) => k !== DEFAULT_CACHE);
  if (latest) {
    activeCacheName = latest;
    return latest;
  }
  activeCacheName = DEFAULT_CACHE;
  return DEFAULT_CACHE;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(DEFAULT_CACHE).then((cache) =>
      cache.addAll(PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' })))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = activeCacheName && activeCacheName.startsWith(CACHE_PREFIX)
      ? activeCacheName
      : DEFAULT_CACHE;
    activeCacheName = keep;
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
      if (cacheName === DEFAULT_CACHE) {
        try {
          const fresh = await fetch(request, { cache: 'no-cache' });
          if (fresh && fresh.ok && fresh.type === 'basic') {
            cache.put(normalizedPath, fresh.clone());
            return fresh;
          }
        } catch (_netErr) {
          // Offline — fall through to cache
        }
      }
      const cachedPage =
        (await cache.match(normalizedPath, { ignoreSearch: true })) ||
        (await cache.match(url.pathname, { ignoreSearch: true })) ||
        (await cache.match('/index.html'));
      if (cachedPage) {
        if (cachedPage.redirected) {
          return new Response(cachedPage.body, {
            status: cachedPage.status,
            statusText: cachedPage.statusText,
            headers: cachedPage.headers
          });
        }
        return cachedPage;
      }
    } else {
      if (cacheName === DEFAULT_CACHE && /\.(?:js|css|html|md|json)$/i.test(url.pathname)) {
        try {
          const freshAsset = await fetch(request, { cache: 'no-cache' });
          if (freshAsset && freshAsset.ok && freshAsset.type === 'basic') {
            cache.put(url.pathname, freshAsset.clone());
            return freshAsset;
          }
        } catch (_assetErr) {
          // Offline — fall through to cache
        }
      }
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
