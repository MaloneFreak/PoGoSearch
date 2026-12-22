import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { versionManifestLink } from '../scripts/manifestVersionPlugin.mjs';
import { readManifest } from '../src/ui/installCheck.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const manifest = readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8');
const url = 'https://example.com/app/manifest.webmanifest?v=1';
const reply = (body, status = 200) => async () =>
  new Response(body, { status, headers: { 'content-type': 'application/manifest+json' } });

describe('manifest link', () => {
  it('changes address only when the manifest changes', () => {
    const first = versionManifestLink(html, manifest);
    expect(first).toMatch(/href="\.\/manifest\.webmanifest\?v=[0-9a-f]{8}"/);
    expect(versionManifestLink(html, manifest)).toBe(first);
    expect(versionManifestLink(html, `${manifest} `)).not.toBe(first);
  });

  it('refuses a page without the link', () => {
    expect(() => versionManifestLink('<html></html>', manifest)).toThrow();
  });
});

describe('install check', () => {
  it('accepts the real manifest and resolves its icons', async () => {
    const { summary, icons } = await readManifest(url, 'default', reply(manifest));
    expect(summary).toMatch(/^ok HTTP 200/);
    expect(icons).toContain('https://example.com/app/icons/icon-192.png');
  });

  it('reports a missing link, an HTTP error and a page served as the manifest', async () => {
    expect((await readManifest('')).summary).toMatch(/^FAIL/);
    expect((await readManifest(url, 'default', reply('', 404))).summary).toMatch(/^FAIL HTTP 404/);
    expect((await readManifest(url, 'default', reply('<!doctype html>'))).summary).toMatch(/^FAIL not JSON/);
  });
});
