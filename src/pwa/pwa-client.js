(function () {
  'use strict';

  var CACHE_PREFIX = 'roi-toolkit-snapshot-';
  var INSTALLED_SHA_KEY = 'roi_pwa_installed_sha';
  var RELOADED_SHA_KEY = 'roi_pwa_reloaded_sha';
  var UPDATER_URL = 'http://127.0.0.1:8765/latest';
  var HOURLY_MS = 3600000;

  var BASELINE_PATHS = [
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

  var scriptEl = document.currentScript;
  var scriptSrc = (scriptEl && scriptEl.getAttribute('src')) || '';
  var basePrefix = scriptSrc.indexOf('../') === 0 ? '../' : '';

  var deferredPrompt = null;
  var syncInFlight = false;

  function isHttpOrigin() {
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  function isStandaloneMode() {
    return Boolean(
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function setSyncBadge(text, stateClass) {
    var badge = document.getElementById('pwaSyncBadge');
    if (!badge) return;
    var label = text || 'Offline Ready';
    badge.title = label;
    badge.setAttribute('aria-label', label);
    badge.textContent = '';
    var textEl = document.getElementById('pwaSyncText');
    if (textEl) textEl.textContent = label;
    var dotClass = stateClass === 'pwa-sync-ok' ? 'pwa-dot-ok' : 'pwa-dot-muted';
    badge.className = 'pwa-status-dot ' + dotClass;
  }

  function showInstallHelp(message) {
    var existing = document.getElementById('pwaInstallNotice');
    if (existing) existing.remove();

    var box = document.createElement('div');
    box.id = 'pwaInstallNotice';
    box.className = 'pwa-notice no-print';

    var textSpan = document.createElement('span');
    textSpan.textContent = message;

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pwa-notice-close';
    closeBtn.textContent = 'Dismiss';
    closeBtn.addEventListener('click', function () {
      box.remove();
    });

    box.appendChild(textSpan);
    box.appendChild(closeBtn);

    var container = document.querySelector('main.container') || document.body;
    container.insertBefore(box, container.firstChild);
  }

  function decodeBase64ToBytes(b64) {
    var bin = window.atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  async function seedBaselineCache(targetCache) {
    var existingKeys = await caches.keys();
    var prevName = existingKeys.find(function (k) {
      return k.indexOf(CACHE_PREFIX) === 0 && k !== targetCache._name;
    });
    var prevCache = prevName ? await caches.open(prevName) : null;

    await Promise.all(BASELINE_PATHS.map(async function (path) {
      try {
        if (prevCache) {
          var prevRes = await prevCache.match(path);
          if (prevRes) {
            await targetCache.put(path, prevRes.clone());
            return;
          }
        }
        var netRes = await fetch(path, { cache: 'no-store' });
        if (netRes && netRes.ok) {
          await targetCache.put(path, netRes.clone());
        }
      } catch (_err) {
        // Ignore missing optional assets during baseline seed
      }
    }));
  }

  async function applySnapshotUpdate(payload) {
    var cacheName = CACHE_PREFIX + payload.sha;
    var cache = await caches.open(cacheName);
    cache._name = cacheName;

    await seedBaselineCache(cache);

    var files = Array.isArray(payload.files) ? payload.files : [];
    for (var i = 0; i < files.length; i++) {
      var item = files[i];
      if (!item || !item.path || typeof item.body !== 'string') continue;
      var bytes = decodeBase64ToBytes(item.body);
      var response = new Response(bytes, {
        status: 200,
        statusText: 'OK',
        headers: {
          'Content-Type': item.type || 'application/octet-stream',
          'Cache-Control': 'no-cache'
        }
      });
      await cache.put(item.path, response.clone());
      if (item.path === '/index.html') {
        await cache.put('/', response.clone());
      }
    }

    var allKeys = await caches.keys();
    await Promise.all(
      allKeys
        .filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== cacheName; })
        .map(function (k) { return caches.delete(k); })
    );

    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'ACTIVATE_SNAPSHOT',
        cacheName: cacheName
      });
    }

    try {
      localStorage.setItem(INSTALLED_SHA_KEY, payload.sha);
    } catch (_e) {
      // Ignore storage quota errors
    }
  }

  async function checkForUpdates() {
    if (!isHttpOrigin() || !('caches' in window) || syncInFlight) return;
    if (window.location.hostname !== '127.0.0.1' && window.location.hostname !== 'localhost') {
      setSyncBadge('Offline Ready', 'pwa-sync-muted');
      return;
    }
    syncInFlight = true;
    try {
      var response = await fetch(UPDATER_URL, { cache: 'no-store' });
      if (!response || !response.ok) {
        setSyncBadge('Cached', 'pwa-sync-muted');
        return;
      }
      var payload = await response.json();
      if (!payload || !payload.sha) return;

      var installedSha = null;
      try {
        installedSha = localStorage.getItem(INSTALLED_SHA_KEY);
      } catch (_e) {
        installedSha = null;
      }

      var expectedCacheName = CACHE_PREFIX + payload.sha;
      var cacheExists = await caches.has(expectedCacheName);

      if (installedSha === payload.sha && cacheExists) {
        setSyncBadge('Synced ' + payload.sha.slice(0, 7), 'pwa-sync-ok');
        return;
      }

      await applySnapshotUpdate(payload);
      setSyncBadge('Updated ' + payload.sha.slice(0, 7), 'pwa-sync-ok');

      var alreadyReloaded = null;
      try {
        alreadyReloaded = sessionStorage.getItem(RELOADED_SHA_KEY);
      } catch (_e2) {
        alreadyReloaded = null;
      }

      if (alreadyReloaded !== payload.sha) {
        try {
          sessionStorage.setItem(RELOADED_SHA_KEY, payload.sha);
        } catch (_e3) {
          // Ignore storage error
        }
        window.location.reload();
      }
    } catch (_err) {
      // Updater unreachable: keep last installed copy silently
      setSyncBadge('Offline Ready', 'pwa-sync-muted');
    } finally {
      syncInFlight = false;
    }
  }

  function initInstallUi() {
    var btn = document.getElementById('btnInstallApp');
    if (!btn) return;

    if (isStandaloneMode()) {
      btn.classList.add('hidden');
      return;
    }

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
      btn.classList.remove('hidden');
      btn.textContent = 'Install App';
    });

    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      btn.classList.add('hidden');
      showInstallHelp('App installed. Launch anytime from your desktop or browser Apps menu.');
    });

    btn.addEventListener('click', async function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try {
          var choice = await deferredPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            btn.classList.add('hidden');
          }
        } catch (_e) {
          // Ignore prompt errors
        }
        deferredPrompt = null;
        return;
      }

      if (!isHttpOrigin()) {
        showInstallHelp('Opened via file:// — run "python3 scripts/serve-app.py --port 8080" and open http://127.0.0.1:8080/ to install as a browser app.');
      } else {
        showInstallHelp('To install: click the Install icon in the address bar, or open browser menu → Apps → "Install this site as an app" (Safari: File → Add to Dock).');
      }
    });
  }

  async function registerServiceWorker() {
    if (!isHttpOrigin() || !('serviceWorker' in navigator)) {
      setSyncBadge(isHttpOrigin() ? 'No SW' : 'file:// mode', 'pwa-sync-muted');
      return;
    }
    try {
      var swUrl = basePrefix + 'sw.js';
      var scope = basePrefix || './';
      await navigator.serviceWorker.register(swUrl, { scope: scope });
    } catch (_err) {
      // Non-fatal in restricted environments
    }
  }

  function init() {
    initInstallUi();
    registerServiceWorker();
    checkForUpdates();

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        checkForUpdates();
      }
    });
    window.setInterval(checkForUpdates, HOURLY_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
