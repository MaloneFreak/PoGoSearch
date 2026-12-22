import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const MANIFEST_HREF = './manifest.webmanifest';

/**
 * Adds a content hash to the manifest link. Without a readable manifest Chrome refuses to install
 * the app, so a phone must never be stuck with a stale or broken copy kept under the plain address.
 */
export function versionManifestLink(html, manifest) {
  const link = `href="${MANIFEST_HREF}"`;
  if (!html.includes(link)) throw new Error('index.html has no link to the manifest');
  const version = createHash('sha256').update(manifest).digest('hex').slice(0, 8);
  return html.replace(link, `href="${MANIFEST_HREF}?v=${version}"`);
}

/** Vite plugin: versions the manifest link of the built page. */
export function manifestVersionPlugin() {
  let publicDir;
  return {
    name: 'pogosearch-manifest-version',
    apply: 'build',
    configResolved(resolved) {
      publicDir = resolved.publicDir;
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html) => versionManifestLink(html, readFileSync(join(publicDir, 'manifest.webmanifest'))),
    },
  };
}
