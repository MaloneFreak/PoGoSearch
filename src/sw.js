// Service worker template. The build (scripts/serviceWorkerPlugin.mjs) replaces the
// two placeholders below and writes the result to dist/sw.js.
const CACHE_PREFIX = 'pogosearch-';
const PAGE_TIMEOUT_MS = 2000;
const CACHE_NAME = `${CACHE_PREFIX}__CACHE_VERSION__`;
const PRECACHE_URLS = self.__PRECACHE_URLS__;
const PRECACHED = new Set(PRECACHE_URLS.map((url) => new URL(url, self.location.href).href));

function matchCached(key) {
  return caches
    .open(CACHE_NAME)
    .then((cache) => cache.match(key))
    .catch(() => undefined); // broken or cleared storage must not break the page
}

/**
 * Page from the network, or the cached one when the phone is offline, the signal is too weak to
 * answer in time, or the server is failing. Without a cached page it keeps waiting for the network.
 */
async function openPage(request) {
  const network = fetch(request).catch(() => null);
  const timeout = new Promise((resolve) => setTimeout(resolve, PAGE_TIMEOUT_MS, null));
  const response = await Promise.race([network, timeout]);
  if (response && !(response.status >= 500)) return response;
  return (await matchCached('./index.html')) || (await network) || Response.error();
}

// Cache every file of this build up front, so the app opens offline right after the first visit.
// "reload" skips the browser's HTTP cache: GitHub Pages lets it keep files for 10 minutes, which
// would mix files of the previous deploy into the new cache.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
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

  // Pages: network first so a new deploy shows up right away, cached index.html when that fails.
  // The network copy is not cached: it may point to assets that only the next service worker has.
  if (request.mode === 'navigate') {
    event.respondWith(openPage(request));
    return;
  }

  // Assets of this build: their names carry a content hash, so the cached copy is always right.
  // Everything else goes straight to the network. That includes the manifest and the icons, which
  // the browser needs fresh to install the app.
  if (!PRECACHED.has(request.url)) return;
  event.respondWith(matchCached(request).then((cached) => cached || fetch(request)));
});
