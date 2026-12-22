const CACHE_PREFIX = 'pogosearch-'; // same prefix as src/sw.js
const TIMEOUT_MS = 8000;

function getManifestUrl() {
  return document.querySelector('link[rel="manifest"]')?.href ?? '';
}

export function hasManifestLink() {
  return getManifestUrl() !== '';
}

/**
 * Puts back the manifest link when something took it out of the page. The AdGuard filter against
 * mobile app banners does that on almost every site, and Chrome then says that the app cannot be
 * installed. Call it only when the person asks to install, which is what that filter is about.
 */
export function restoreManifestLink() {
  if (hasManifestLink()) return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = __MANIFEST_HREF__; // set at build time by scripts/manifestVersionPlugin.mjs
  document.head.append(link);
}

/** An address nothing has cached yet, so the answer can only come from the server. */
function uncached(url) {
  const fresh = new URL(url);
  fresh.searchParams.set('check', Date.now());
  return fresh.href;
}

/** Requests a file the way Chrome requests the manifest: no cookies, through the service worker. */
function request(url, cache) {
  return fetch(url, { credentials: 'omit', cache, signal: AbortSignal.timeout(TIMEOUT_MS) });
}

function describeError(err) {
  return `${err?.name ?? 'Error'}: ${err?.message ?? err}`;
}

/** Runs one check and turns its result, or its failure, into a report line. */
async function line(label, check) {
  try {
    return `${label}: ${await check()}`;
  } catch (err) {
    return `${label}: FAIL ${describeError(err)}`;
  }
}

/**
 * Reads the manifest and says what came back.
 * @returns {Promise<{ summary: string, icons: string[] }>} icons as absolute URLs
 */
export async function readManifest(url, cache = 'default', send = request) {
  if (!url) return { summary: 'FAIL no manifest link in the page', icons: [] };
  const response = await send(url, cache);
  const text = await response.text();
  const summary = `HTTP ${response.status}, ${response.headers.get('content-type')}, ${text.length} chars`;
  if (!response.ok) return { summary: `FAIL ${summary}`, icons: [] };
  try {
    const icons = (JSON.parse(text).icons ?? []).map((icon) => new URL(icon.src, url).href);
    return { summary: `ok ${summary}, ${icons.length} icons`, icons };
  } catch {
    return { summary: `FAIL not JSON, ${summary}, starts with ${JSON.stringify(text.slice(0, 60))}`, icons: [] };
  }
}

async function describeIcon(url) {
  const response = await request(url, 'default');
  const blob = await response.blob();
  if (!response.ok) return `FAIL HTTP ${response.status}`;
  const image = await createImageBitmap(blob);
  return `ok ${image.width}x${image.height}, ${blob.type}, ${blob.size} bytes`;
}

async function describeBrowser() {
  const data = await navigator.userAgentData?.getHighEntropyValues?.(['fullVersionList', 'platformVersion', 'model']);
  if (!data) return navigator.userAgent;
  const versions = (data.fullVersionList ?? []).map((b) => `${b.brand} ${b.version}`).join(', ');
  return `${versions}; ${data.platform} ${data.platformVersion}; ${data.model}`;
}

async function describeServiceWorker() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return 'none';
  const state = ['installing', 'waiting', 'active'].filter((key) => registration[key]).join('+');
  return `${state}, page controlled: ${Boolean(navigator.serviceWorker.controller)}`;
}

/** Text report of everything Chrome needs to install the app. Has no data from the user's searches. */
export async function collectInstallReport({ promptOffered, linkRemoved }) {
  const url = getManifestUrl();
  let icons = [];
  const lines = await Promise.all([
    line('Browser', describeBrowser),
    line('Page', () => window.location.origin + window.location.pathname),
    line('Install offered by the browser', () => (promptOffered ? 'yes' : 'no')),
    line('Manifest link removed from the page', () => (linkRemoved ? 'yes, put back by the app' : 'no')),
    line('Online', () => navigator.onLine),
    line('Service worker', describeServiceWorker),
    line('Caches', async () => (await caches.keys()).join(', ') || 'none'),
    line('Free storage', async () => {
      const { usage, quota } = await navigator.storage.estimate();
      return `${Math.round((quota - usage) / 1e6)} MB`;
    }),
    line('Manifest link', () => url),
    line('Manifest', async () => {
      const manifest = await readManifest(url);
      icons = manifest.icons;
      return manifest.summary;
    }),
    line('Manifest from the network', async () => (await readManifest(uncached(url), 'no-store')).summary),
  ]);
  const iconLines = await Promise.all(icons.map((icon) => line(icon.split('/').pop(), () => describeIcon(icon))));
  return ['PoGoSearch install check', new Date().toISOString(), ...lines, ...iconLines].join('\n');
}

/**
 * Replaces every copy of the app's files kept by the browser and leaves the saved searches alone.
 * Asks the server first, so nothing is thrown away while the phone is offline.
 */
export async function repairInstall() {
  const url = getManifestUrl();
  const { summary, icons } = await readManifest(uncached(url), 'no-store');
  if (!summary.startsWith('ok')) throw new Error(summary);

  const registration = await navigator.serviceWorker?.getRegistration();
  await registration?.unregister();
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX)).map((name) => caches.delete(name)));

  // "reload" also replaces the copies in the browser's own HTTP cache.
  await Promise.allSettled([url, ...icons].map((file) => request(file, 'reload').then((response) => response.blob())));
}
