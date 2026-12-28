import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const VERSION_PLACEHOLDER = '__CACHE_VERSION__';
const URLS_PLACEHOLDER = 'self.__PRECACHE_URLS__';

/**
 * Files the page needs to run offline. The manifest and the icons stay out: the browser reads them
 * to install the app, and an old or missing cached copy makes the install fail. The text reader for
 * screenshots stays out too: it is large, and only who uses it should download it.
 */
export function isPrecached(path) {
  return !path.startsWith('ocr/') && path !== 'sw.js' && path !== 'manifest.webmanifest' && path !== 'favicon.svg' && !path.startsWith('icons/') && !path.endsWith('.map');
}

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

/**
 * Fills the service worker template with the files to precache and a cache version.
 * The version is a hash of every file's path and content, so it changes on any deploy
 * that changes the app and stays the same otherwise.
 * @param {string} template service worker source with the two placeholders
 * @param {{ path: string, content: string | Buffer }[]} files paths relative to the site root
 */
export function renderServiceWorker(template, files) {
  if (!template.includes(VERSION_PLACEHOLDER) || !template.includes(URLS_PLACEHOLDER)) {
    throw new Error('Service worker template is missing its placeholders');
  }
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
  const hash = createHash('sha256');
  for (const file of sorted) {
    hash.update(file.path);
    hash.update(file.content);
  }
  const version = hash.digest('hex').slice(0, 12);
  const urls = ['./', ...sorted.map((file) => `./${file.path}`)];
  return {
    version,
    urls,
    source: template.replace(VERSION_PLACEHOLDER, version).replace(URLS_PLACEHOLDER, JSON.stringify(urls, null, 2)),
  };
}

/** Vite plugin: writes dist/sw.js after the build, precaching the files the app needs offline. */
export function serviceWorkerPlugin({ template = 'src/sw.js' } = {}) {
  let config;
  return {
    name: 'pogosearch-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(resolved) {
      config = resolved;
    },
    writeBundle(options) {
      const outDir = options.dir || resolve(config.root, config.build.outDir);
      const files = listFiles(outDir)
        .map((full) => ({ full, path: relative(outDir, full).split(sep).join('/') }))
        .filter(({ path }) => isPrecached(path))
        .map(({ full, path }) => ({ path, content: readFileSync(full) }));
      const { source } = renderServiceWorker(readFileSync(resolve(config.root, template), 'utf8'), files);
      writeFileSync(join(outDir, 'sw.js'), source);
    },
  };
}
