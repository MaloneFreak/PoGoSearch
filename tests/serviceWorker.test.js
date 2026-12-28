import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPrecached, renderServiceWorker } from '../scripts/serviceWorkerPlugin.mjs';

const template = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');

describe('service worker build', () => {
  it('precaches the site root and every built file, in a stable order', () => {
    const { urls, source } = renderServiceWorker(template, [
      { path: 'index.html', content: '<html></html>' },
      { path: 'assets/index-abc.js', content: 'console.log(1)' },
    ]);
    expect(urls).toEqual(['./', './assets/index-abc.js', './index.html']);
    expect(source).toContain('"./assets/index-abc.js"');
    expect(source).not.toContain('__CACHE_VERSION__');
    expect(source).not.toContain('self.__PRECACHE_URLS__');
  });

  it('changes the cache version only when a file changes', () => {
    const files = [{ path: 'index.html', content: 'a' }];
    const first = renderServiceWorker(template, files).version;
    expect(renderServiceWorker(template, [...files]).version).toBe(first);
    expect(renderServiceWorker(template, [{ path: 'index.html', content: 'b' }]).version).not.toBe(first);
  });

  it('only deletes caches that carry its own prefix', () => {
    expect(template).toContain("key.startsWith(CACHE_PREFIX)");
  });

  it('refuses a template without placeholders', () => {
    expect(() => renderServiceWorker('self.addEventListener("fetch", () => {})', [])).toThrow();
  });

  it('does not make everyone download the text reader for screenshots', () => {
    expect(isPrecached('ocr/eng.traineddata.gz')).toBe(false);
  });

  it('leaves out of the cache what the browser needs fresh to install the app', () => {
    expect(['manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'sw.js'].filter(isPrecached)).toEqual([]);
    expect(['index.html', 'assets/index-abc.js', 'assets/inter.woff2'].filter(isPrecached)).toHaveLength(3);
  });
});

describe('service worker at runtime', () => {
  const ORIGIN = 'https://example.com/app/';
  afterEach(() => vi.useRealTimers());

  // Runs the built worker against fake browser APIs and returns its event handlers.
  function startWorker({ cached = {}, network = async () => 'network', cacheFails = false } = {}) {
    const { source } = renderServiceWorker(template, [
      { path: 'index.html', content: 'a' },
      { path: 'assets/index-abc.js', content: 'b' },
    ]);
    const handlers = {};
    const added = [];
    const cache = {
      addAll: async (requests) => added.push(...requests),
      match: async (key) => cached[typeof key === 'string' ? new URL(key, ORIGIN).href : key.url],
    };
    const caches = {
      open: async () => {
        if (cacheFails) throw new Error('storage error');
        return cache;
      },
      keys: async () => [],
    };
    const self = {
      location: { href: `${ORIGIN}sw.js` },
      addEventListener: (type, handler) => (handlers[type] = handler),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    };
    class FakeRequest {
      constructor(url, init) {
        this.url = new URL(url, ORIGIN).href;
        this.cache = init.cache;
      }
    }
    new Function('self', 'caches', 'fetch', 'Request', 'Response', source)(self, caches, network, FakeRequest, {
      error: () => 'network error',
    });
    const request = (path, mode = 'no-cors') => {
      let response = null;
      handlers.fetch({
        request: { method: 'GET', mode, url: new URL(path, ORIGIN).href },
        respondWith: (promise) => (response = promise),
      });
      return response;
    };
    return { handlers, added, request };
  }

  it('skips the HTTP cache when it stores a new build', async () => {
    const { handlers, added } = startWorker();
    let done;
    handlers.install({ waitUntil: (promise) => (done = promise) });
    await done;
    expect(added.map((r) => r.url)).toContain(`${ORIGIN}assets/index-abc.js`);
    expect(added.every((r) => r.cache === 'reload')).toBe(true);
  });

  it('does not touch the manifest, the icons or other sites', () => {
    const { request } = startWorker();
    expect(request('manifest.webmanifest')).toBeNull();
    expect(request('icons/icon-192.png')).toBeNull();
    expect(request('https://other.example/file.js')).toBeNull();
  });

  it('answers assets from the cache and falls back to the network when the cache fails', async () => {
    const cached = { [`${ORIGIN}assets/index-abc.js`]: 'cached' };
    expect(await startWorker({ cached }).request('assets/index-abc.js')).toBe('cached');
    expect(await startWorker({ cached, cacheFails: true }).request('assets/index-abc.js')).toBe('network');
  });

  it('opens the cached page when offline', async () => {
    const network = async () => {
      throw new Error('offline');
    };
    const cached = { [`${ORIGIN}index.html`]: 'cached page' };
    expect(await startWorker({ cached, network }).request('./', 'navigate')).toBe('cached page');
    expect(await startWorker({ network }).request('./', 'navigate')).toBe('network error');
  });

  it('opens the page from the network when it answers in time', async () => {
    const cached = { [`${ORIGIN}index.html`]: 'cached page' };
    expect(await startWorker({ cached }).request('./', 'navigate')).toBe('network');
  });

  it('opens the cached page when the signal is weak or the server fails', async () => {
    const cached = { [`${ORIGIN}index.html`]: 'cached page' };
    vi.useFakeTimers();
    const slow = startWorker({ cached, network: () => new Promise(() => {}) }).request('./', 'navigate');
    await vi.advanceTimersByTimeAsync(2000);
    expect(await slow).toBe('cached page');
    expect(await startWorker({ cached, network: async () => ({ status: 503 }) }).request('./', 'navigate')).toBe('cached page');
  });

  it('keeps waiting for a slow network when there is no cached page', async () => {
    vi.useFakeTimers();
    const network = () => new Promise((resolve) => setTimeout(resolve, 9000, 'late page'));
    const page = startWorker({ network }).request('./', 'navigate');
    await vi.advanceTimersByTimeAsync(9000);
    expect(await page).toBe('late page');
  });
});
