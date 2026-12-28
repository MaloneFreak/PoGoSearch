import { test as base, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES = {
  '.css': 'text/css',
  '.gz': 'application/gzip',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

const raid = (name, tier, ...types) => ({ name, tier, types: types.map((type) => ({ name: type })) });
export const RAIDS = [
  raid('Dedenne wearing Holiday Attire', '1-Star Raids', 'electric', 'fairy'),
  raid('Shadow Lapras', '3-Star Raids', 'water', 'ice'),
  raid('Lugia', '5-Star Raids', 'psychic', 'flying'),
  raid('Mega Charizard X', 'Mega Raids', 'fire', 'dragon'),
  raid('Shadow Dialga', '5-Star Raids', 'steel', 'dragon'),
];

/**
 * Answers the list of current raids, which comes from another site, on the pages opened from now on.
 * `list` null is a failed download. Not context.route: in WebKit it misses the requests of a page
 * that has a service worker, and they reach the real site.
 */
export const serveRaids = (context, list) =>
  context.addInitScript((raids) => {
    const realFetch = window.fetch;
    window.raidDownloads = 0;
    window.fetch = async (url, options) => {
      if (!String(url).startsWith('https://raw.githubusercontent.com/')) return realFetch(url, options);
      window.raidDownloads += 1;
      if (!raids) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(raids));
    };
  }, list);

/**
 * Serves the production build to a single test, which can make the server misbehave:
 * - site.mode: 'ok', 'silent' (weak signal, no answer), 'error' (HTTP 503) or 'offline'
 * - site.missing: files that match this pattern answer 404
 */
async function startSite() {
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('There is no build in dist/. Run "npm run build" first.');
  const site = { mode: 'ok', missing: null };
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const path = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
    const file = join(DIST, path);
    if (site.mode === 'silent') return;
    if (site.mode === 'offline') {
      request.socket.destroy();
    } else if (site.mode === 'error') {
      response.writeHead(503).end('Service unavailable');
    } else if (site.missing?.test(path) || !existsSync(file)) {
      response.writeHead(404).end();
    } else {
      response.writeHead(200, { 'content-type': TYPES[extname(file)] }).end(readFileSync(file));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  site.url = `http://localhost:${server.address().port}/`;
  site.close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return site;
}

export const test = base.extend({
  site: async ({}, use) => {
    const site = await startSite();
    await use(site);
    await site.close();
  },

  baseURL: ({ site }, use) => use(site.url),

  /** Uncaught errors of every page. A test fails if any is left here at the end. */
  pageErrors: [
    async ({ context }, use) => {
      const errors = [];
      context.on('weberror', (webError) => errors.push(webError.error().message));
      await use(errors);
      expect(errors, 'uncaught errors in the page').toEqual([]);
    },
    { auto: true },
  ],

  context: async ({ context }, use) => {
    // Browsers disagree on who may read the clipboard, so keep what the app writes to it.
    await context.addInitScript(() => {
      if (!navigator.clipboard) return; // blank page
      navigator.clipboard.writeText = async (text) => {
        window.copiedText = text;
      };
    });
    await serveRaids(context, RAIDS); // the tests never depend on the real list
    await use(context);
  },
});

export { expect };

/** The search shown in the console at the top. */
export const search = (page) => page.locator('.query-highlight');

export const copied = (page) => page.evaluate(() => window.copiedText);

export const openTab = (page, name) =>
  page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('button', { name }).click();

export const consoleButton = (page, name) =>
  page.getByRole('region', { name: 'Live query console' }).getByRole('button', { name, exact: true });

/** Types a search in the console, without leaving the field. */
export async function typeSearch(page, text) {
  await consoleButton(page, 'Edit raw').click();
  await page.getByRole('textbox', { name: 'Edit raw' }).fill(text);
}

export async function setSearch(page, text) {
  await typeSearch(page, text);
  await page.getByRole('textbox', { name: 'Edit raw' }).press('Enter');
  await expect(search(page)).toHaveText(text);
}
