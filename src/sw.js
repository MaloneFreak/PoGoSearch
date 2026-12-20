// Service worker template. The build (scripts/serviceWorkerPlugin.mjs) replaces the
// two placeholders below and writes the result to dist/sw.js.
const CACHE_PREFIX = 'pogosearch-';
const CACHE_NAME = `${CACHE_PREFIX}__CACHE_VERSION__`;
const PRECACHE_URLS = self.__PRECACHE_URLS__;

// Cache every file of this build up front, so the app opens offline right after the first visit.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

// Delete caches from older builds. Only our own prefix: other apps on the same
// github.io origin share this CacheStorage.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: network first so a new deploy shows up right away, cached index.html when offline.
  // The network copy is not cached: it may point to assets that only the next service worker has.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.open(CACHE_NAME).then((cache) => cache.match('./index.html'))
      )
    );
    return;
  }

  // Assets: their names carry a content hash, so the cached copy is always right.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
    )
  );
});
