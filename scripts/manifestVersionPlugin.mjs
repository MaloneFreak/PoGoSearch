import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const MANIFEST_HREF = './manifest.webmanifest';

/**
 * Address of the manifest with a content hash. Without a readable manifest Chrome refuses to
 * install the app, so a phone must never be stuck with a stale or broken copy of it.
 */
export function getManifestHref(manifest) {
  const version = createHash('sha256').update(manifest).digest('hex').slice(0, 8);
  return `${MANIFEST_HREF}?v=${version}`;
}

/** Puts the versioned address in the manifest link of the page. */
export function versionManifestLink(html, manifest) {
  const link = `href="${MANIFEST_HREF}"`;
  if (!html.includes(link)) throw new Error('index.html has no link to the manifest');
  return html.replace(link, `href="${getManifestHref(manifest)}"`);
}

/** Vite plugin: versions the manifest link and gives its address to the app as __MANIFEST_HREF__. */
export function manifestVersionPlugin({ path = 'public/manifest.webmanifest' } = {}) {
  return {
    name: 'pogosearch-manifest-version',
    config: () => ({ define: { __MANIFEST_HREF__: JSON.stringify(getManifestHref(readFileSync(path))) } }),
    transformIndexHtml: {
      order: 'post',
      handler: (html) => versionManifestLink(html, readFileSync(path)),
    },
  };
}
