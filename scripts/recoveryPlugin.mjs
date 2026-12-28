import { readFileSync } from 'node:fs';
import { PREFS_KEY, RESET_KEYS } from '../src/core/storage.js';
import { I18N } from '../src/data/i18n.js';

const MARKER = '<!-- recovery -->';
const CONFIG_PLACEHOLDER = 'self.__RECOVERY_CONFIG__';

/** Fills the recovery script with its texts and storage keys. */
export function renderRecoveryScript(template) {
  if (!template.includes(CONFIG_PLACEHOLDER)) throw new Error('Recovery script is missing its placeholder');
  const texts = Object.fromEntries(Object.entries(I18N).map(([lang, all]) => [lang, all.recovery]));
  const config = JSON.stringify({ texts, prefsKey: PREFS_KEY, resetKeys: RESET_KEYS });
  const script = template.replace(CONFIG_PLACEHOLDER, () => config);
  if (/<\/script|<!--/i.test(script)) throw new Error('Recovery script would end its own tag');
  return script;
}

/** Puts the recovery script inside the page, where it does not depend on another download. */
export function inlineRecoveryScript(html, template) {
  if (!html.includes(MARKER)) throw new Error('index.html has no place for the recovery script');
  return html.replace(MARKER, () => `<script>\n${renderRecoveryScript(template)}</script>`);
}

/** Vite plugin: inlines src/recovery.js in index.html. */
export function recoveryPlugin({ template = 'src/recovery.js' } = {}) {
  return {
    name: 'pogosearch-recovery',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => inlineRecoveryScript(html, readFileSync(template, 'utf8')),
    },
  };
}
