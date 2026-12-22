import { encode } from 'uqr';
import { encodeShare } from '../core/shareCodec.js';
import { t } from '../data/i18n.js';
import { esc } from './common.js';
import { openDialog } from './dialog.js';
import { icon } from './icons.js';

// Longer links still fit the QR standard, but the code gets too dense for a phone camera to read
// from a screen.
const MAX_QR_LENGTH = 1200;
const QUIET_ZONE = 4;

/**
 * Link that opens the app with a search ready to copy.
 * @param {string} [gameLang] game language to use if the device that opens it has not chosen one
 */
export function buildShareUrl(query, pokedex, gameLang = '') {
  const encoded = encodeShare(query, pokedex);
  if (!encoded) return '';
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#s=${encoded}${gameLang ? `&l=${gameLang}` : ''}`;
}

/** QR code as SVG, or '' when the text is too long to scan comfortably. */
export function renderQrSvg(text, label = '') {
  if (text.length > MAX_QR_LENGTH) return '';
  const { data, size } = encode(text, { ecc: 'L', border: 0 });
  let path = '';
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
    })
  );
  const full = size + QUIET_ZONE * 2;
  return `<svg class="qr-code" viewBox="0 0 ${full} ${full}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

/** Opens the phone's share sheet. Returns false when the browser has none. */
export async function shareNatively(data) {
  if (!navigator.share) return false;
  try {
    await navigator.share(data);
  } catch (err) {
    if (err.name !== 'AbortError') return false; // AbortError: the person closed the sheet
  }
  return true;
}

/** Dialog with a QR code to open the search on a phone. */
export function openSendToPhone({ query, pokedex, prefs, copyText }) {
  const ui = prefs.uiLang;
  const url = buildShareUrl(query, pokedex, prefs.searchLang);
  if (!url) return;
  const qr = renderQrSvg(url, t(ui, 'phone.alt'));
  const dialog = openDialog({
    id: 'phone-dialog',
    title: t(ui, 'phone.title'),
    uiLang: ui,
    body: `
      <p class="app-dialog-text">${esc(t(ui, qr ? 'phone.text' : 'phone.tooLong'))}</p>
      ${qr}
      <div class="app-dialog-preview">${esc(url)}</div>
      <div class="app-dialog-actions">
        ${navigator.share ? `<button type="button" class="btn" data-share>${icon('share', 15)}<span>${esc(t(ui, 'phone.shareLink'))}</span></button>` : ''}
        <button type="button" class="btn btn-primary" data-copy>${icon('copy', 15)}<span>${esc(t(ui, 'phone.copyLink'))}</span></button>
      </div>`,
  });
  dialog.querySelector('[data-copy]').addEventListener('click', () => copyText(url, 'console.sharedCopied'));
  dialog.querySelector('[data-share]')?.addEventListener('click', () => shareNatively({ url }));
}
