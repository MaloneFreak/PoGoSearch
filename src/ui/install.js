import { t } from '../data/i18n.js';
import { esc } from './common.js';
import { openDialog } from './dialog.js';
import { icon } from './icons.js';
import { collectInstallReport, hasManifestLink, repairInstall, restoreManifestLink } from './installCheck.js';

/** What the browser tells about the device, to pick the right install steps. */
export function detectPlatform({ userAgent = '', platform = '', maxTouchPoints = 0 } = {}) {
  // iPadOS reports itself as a Mac, but no Mac has a touch screen.
  const ios = /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const android = /Android/i.test(userAgent);
  return {
    ios,
    android,
    mobile: ios || android,
    // Browsers inside other apps (Instagram, Facebook, WebViews...) cannot install web apps.
    inApp: /FBAN|FBAV|Instagram|\bLine\/|musical_ly|TikTok|; wv\)/i.test(userAgent),
  };
}

/**
 * Install button, banner and instructions. Chrome only offers its own install prompt after some
 * use of the page, and iOS never does, so phones always get the button and fall back to steps.
 */
export function createInstaller({ prefs, savePrefs, toast, copyText, onChange }) {
  const device = detectPlatform(navigator);
  const standaloneQuery = window.matchMedia('(display-mode: standalone)');
  let nativePrompt = null;
  let installed = false;
  let promptOffered = false;
  const linkRemoved = !hasManifestLink(); // by an ad blocker, before the page got here

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    nativePrompt = e;
    promptOffered = true;
    document.querySelector('#install-dialog [data-install]')?.removeAttribute('hidden');
    onChange();
  });
  window.addEventListener('appinstalled', () => {
    nativePrompt = null;
    installed = true;
    toast(t(prefs.uiLang, 'install.installed'));
    onChange();
  });

  function isAvailable() {
    const runningAsApp = standaloneQuery.matches || navigator.standalone === true;
    return !runningAsApp && !installed && (nativePrompt !== null || device.mobile);
  }

  function renderButton() {
    if (!isAvailable()) return '';
    const label = esc(t(prefs.uiLang, 'installApp'));
    return `<button type="button" class="install-btn" data-action="install-pwa" title="${label}" aria-label="${label}">${icon('install', 15)}<span>${label}</span></button>`;
  }

  function renderBanner() {
    if (!device.mobile || !isAvailable() || prefs.installBannerDismissed) return '';
    const ui = prefs.uiLang;
    return `
      <aside class="install-banner" aria-label="${esc(t(ui, 'installApp'))}">
        <span class="install-banner-icon">${icon('brand', 36)}</span>
        <div class="install-banner-text">
          <strong>${esc(t(ui, 'install.bannerTitle'))}</strong>
          <span>${esc(t(ui, 'install.bannerText'))}</span>
        </div>
        <div class="install-banner-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="install-pwa">${esc(
            t(ui, nativePrompt ? 'installApp' : 'install.how')
          )}</button>
          <button type="button" class="btn btn-sm" data-action="dismiss-install">${esc(t(ui, 'install.dismiss'))}</button>
        </div>
      </aside>`;
  }

  function openInstructions() {
    const ui = prefs.uiLang;
    const os = device.ios ? 'ios' : 'android';
    const blocked = linkRemoved && device.android;
    const steps = [1, 2, 3].map((n) => `<li>${esc(t(ui, `install.${os}${n}`))}</li>`).join('');
    const dialog = openDialog({
      id: 'install-dialog',
      title: t(ui, `install.${os}Title`),
      uiLang: ui,
      body: `
        ${device.inApp ? `<div class="warn-banner">${icon('warning', 15)}<span>${esc(t(ui, 'install.inApp'))}</span></div>` : ''}
        ${
          blocked
            ? `<div class="install-help">
                <strong>${esc(t(ui, 'install.blockedTitle'))}</strong>
                <p>${esc(t(ui, 'install.blockedText'))}</p>
              </div>`
            : ''
        }
        <ol class="install-steps">${steps}</ol>
        ${
          device.ios
            ? ''
            : `<div class="install-help">
                <strong>${esc(t(ui, 'install.failTitle'))}</strong>
                <p>${esc(t(ui, blocked ? 'install.blockedFailText' : 'install.failText'))}</p>
                <div class="install-help-actions">
                  ${blocked ? '' : `<button type="button" class="btn btn-sm" data-repair>${esc(t(ui, 'install.repair'))}</button>`}
                  <button type="button" class="btn btn-sm" data-report>${esc(t(ui, 'install.report'))}</button>
                </div>
                <pre class="install-report" tabindex="0" hidden></pre>
              </div>`
        }
        <div class="app-dialog-actions">
          <button type="button" class="btn" data-close>${esc(t(ui, 'install.gotIt'))}</button>
          <button type="button" class="btn btn-primary" data-install hidden>${esc(t(ui, 'installApp'))}</button>
        </div>`,
    });
    dialog.querySelector('[data-install]').addEventListener('click', () => {
      dialog.close();
      start();
    });
    dialog.querySelector('[data-repair]')?.addEventListener('click', (e) => repair(e.currentTarget));
    dialog.querySelector('[data-report]')?.addEventListener('click', (e) => showReport(e.currentTarget));
  }

  async function repair(button) {
    button.disabled = true;
    try {
      await repairInstall();
      window.location.reload();
    } catch {
      button.disabled = false;
      toast(t(prefs.uiLang, 'install.repairError'));
    }
  }

  async function showReport(button) {
    const output = button.closest('.install-help').querySelector('.install-report');
    if (output.hidden) {
      button.disabled = true;
      output.textContent = await collectInstallReport({ promptOffered, linkRemoved });
      output.hidden = false;
      button.disabled = false;
    }
    // The browser may refuse a copy that comes long after the tap. The text stays on screen, and
    // another tap copies it right away.
    copyText(output.textContent, 'install.reportCopied');
  }

  async function start() {
    if (!nativePrompt) {
      restoreManifestLink(); // Chrome checks the page again and may offer its prompt after this
      openInstructions();
      return;
    }
    const prompt = nativePrompt;
    nativePrompt = null; // Chrome accepts each prompt only once
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      openInstructions();
    }
    onChange();
  }

  function dismissBanner() {
    prefs.installBannerDismissed = true;
    savePrefs(prefs);
    onChange();
  }

  return { renderButton, renderBanner, start, dismissBanner };
}
