/* Academic Study Record — Subpath-Safe Service Worker (PWA Offline Support)
 * Works seamlessly at `/` or `/academic-record/` by resolving all URLs against self.registration.scope.
 */
'use strict';

const CACHE_NAME = 'study-record-v10';

const PRECACHE_PATHS = [
  './',
  './index.html',
  './beconfin.html',
  './mfin.html',
  './mdasc.html',
  './mase.html',
  './analytics.html',
  './search.html',
  './site.webmanifest?v=5',
  './favicon.ico?v=5',
  './shared/study-styles.css',
  './shared/study-mobile.css',
  './shared/hub.css?v=8',
  './shared/degree-app.js',
  './shared/analytics-app.js?v=8',
  './shared/hub-shell.js',
  './fonts/JetBrainsMono-Variable.woff2',
  './fonts/JetBrainsMono-Variable-Italic.woff2',
  './icons/apple-touch-icon.png?v=5',
  './icons/favicon-32.png?v=5',
  './icons/icon-192.png?v=5',
  './icons/icon-512.png?v=5',
  './icons/icon-maskable-512.png?v=5',
  './icons/icon.svg?v=5',
  './icons/icon-maskable.svg?v=5'
];

function resolveScoped(relPath) {
  return new URL(relPath, self.registration.scope).toString();
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      const urls = PRECACHE_PATHS.map(resolveScoped);
      await Promise.all(
        urls.map(url =>
          cache.add(url).catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k.startsWith('study-record-') && k !== CACHE_NAME)
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const scopeUrl = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  const isHtml =
    req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html') ||
    url.pathname.endsWith('.html') ||
    url.pathname === scopeUrl.pathname;

  if (isHtml) {
    // Network-first for HTML so published updates arrive right away, offline falls back to cache
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true })
            .then(cached => cached || caches.match(resolveScoped('./index.html')))
        )
    );
    return;
  }

  // Cache-first with background revalidate for static assets (CSS, JS, fonts, icons, manifest)
  event.respondWith(
    caches.match(req).then(cached => {
      const fetchPromise = fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
