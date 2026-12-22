import { t } from '../data/i18n.js';

/** Escapes text for HTML content and double-quoted attributes. */
export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Text for a warning returned by parseSearchString. */
export function warningText(warning, uiLang) {
  return t(uiLang, `warnings.${warning.code}`, { word: warning.word });
}
