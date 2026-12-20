import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderServiceWorker } from '../scripts/serviceWorkerPlugin.mjs';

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
});
