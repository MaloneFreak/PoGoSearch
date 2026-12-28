import './styles/fonts.css';
import './styles/index.css';
import pokedexData from './data/pokedex.json';
import { LANG_LABELS, LANG_NAMES, SUPPORTED_LANGS, UI_LANGS, baseLang } from './data/keywords.js';
import { t } from './data/i18n.js';
import {
  createEmptyState,
  explainQuery,
  explainTerm,
  parseSearchString,
  serializeQuery,
  tokenizeForHighlight,
} from './core/queryEngine.js';
import { decodeShareHash } from './core/shareCodec.js';
import { gameLangFor, hasStoredPrefs, loadDraft, loadPrefs, saveDraft, savePrefs } from './core/storage.js';
import { esc, warningText } from './ui/common.js';
import { openDialog } from './ui/dialog.js';
import { icon } from './ui/icons.js';
import { createInstaller } from './ui/install.js';
import { buildShareUrl, openSendToPhone } from './ui/shareLink.js';
import { createBuilderView } from './ui/builderView.js';
import { createCsvView } from './ui/csvView.js';
import { createPresetsView } from './ui/presetsView.js';
import { createRaidView } from './ui/raidView.js';
import { createSavedView } from './ui/savedView.js';

const TABS = [
  ['builder', 'sliders'],
  ['csv', 'csv'],
  ['raids', 'swords'],
  ['presets', 'presets'],
  ['saved', 'saved'],
];

const SHARE_HASH = /^#[sq]=/;

const root = document.getElementById('app');
const prefs = loadPrefs();
let activeTab = 'builder';
let query = loadDraft() ?? createEmptyState('storage');
let storedDraft = ''; // last draft written, as JSON
let linkedDraft = ''; // draft that matches the link in the address bar, as JSON
let healthy = false; // false while the page does not reflect the current query
let undoStack = [];
let rawDraft = null; // text being typed in the console, null when not editing
let focusRawInput = false;
let rendering = false;
let explainOpen = false;
let copyFlashTimer = null;
let justCopied = false;
let renderQueued = false;
let pointerPressed = false;

function applyThemeAndLang() {
  document.documentElement.setAttribute('data-theme', prefs.theme);
  document.documentElement.lang = prefs.uiLang === 'pt' ? 'pt-BR' : prefs.uiLang;
  document.title = `PoGoSearch — ${t(prefs.uiLang, 'appTagline')}`;
}

// Toasts and the copy fallback must live inside an open modal: the page behind it is inert.
function topLayerHost() {
  return document.querySelector('dialog[open]') ?? document.body;
}

function showToast(msg) {
  const parent = topLayerHost();
  let host = parent.querySelector(':scope > .toast-container');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-container';
    host.setAttribute('role', 'status');
    parent.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

async function copyText(str, message = 'console.copied') {
  if (!str) return;
  try {
    await navigator.clipboard.writeText(str);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    topLayerHost().appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  showToast(t(prefs.uiLang, message));
}

function toText(state) {
  return serializeQuery(state, prefs.searchLang, pokedexData);
}

function pushUndo() {
  undoStack.push(JSON.parse(JSON.stringify(query)));
  if (undoStack.length > 25) undoStack.shift();
}

// Applies the text typed in the console to the query and leaves edit mode.
function commitRawEdit() {
  if (rawDraft === null) return;
  const text = rawDraft;
  rawDraft = null;
  if (text !== serializeQuery(query, prefs.searchLang, pokedexData)) {
    pushUndo();
    query = parseSearchString(text, 'auto', pokedexData, query.mode).state;
  }
  renderSoon();
}

function startRawEdit() {
  rawDraft = serializeQuery(query, prefs.searchLang, pokedexData);
  focusRawInput = true;
  render();
}

// Keeps the search for the next visit: phones often close the page while the game is open.
function persistDraft(state = query) {
  const draft = JSON.stringify(state);
  if (draft === storedDraft) return;
  storedDraft = draft;
  saveDraft(state);
  // A reload would open the link again and lose what changed since.
  if (SHARE_HASH.test(window.location.hash) && draft !== linkedDraft) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

// Loads the search of a share link (or QR code), if the address has one.
function openLinkedSearch() {
  if (!SHARE_HASH.test(window.location.hash)) return;
  const linked = decodeShareHash(window.location.hash, pokedexData);
  if (!linked) {
    showToast(t(prefs.uiLang, 'console.badLink'));
    return;
  }
  if (query.clauses.length && toText(query) !== toText(linked.state)) pushUndo();
  query = linked.state;
  linkedDraft = JSON.stringify(query);
  rawDraft = null;
  activeTab = 'builder';
  if (SUPPORTED_LANGS.includes(linked.lang) && !hasStoredPrefs()) prefs.searchLang = linked.lang;
  showToast(t(prefs.uiLang, 'console.linkLoaded'));
}

function loadQuery(nextState) {
  pushUndo();
  query.mode = nextState.mode === 'friends' ? 'friends' : 'storage';
  query.clauses = nextState.clauses || [];
  rawDraft = null;
  showToast(t(prefs.uiLang, 'console.loadedToast'));
  render();
}

function setTab(tab) {
  activeTab = tab;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Renders on the next task, and never while a mouse button or finger is down.
// A value committed on blur (mousedown on a chip blurs the input) must not rebuild
// the DOM before mouseup, or the browser drops the click on the chip.
function flushQueuedRender() {
  if (renderQueued && !pointerPressed) render();
}

function renderSoon() {
  renderQueued = true;
  setTimeout(flushQueuedRender, 0);
}

for (const evt of ['pointerdown', 'mousedown']) {
  document.addEventListener(evt, () => (pointerPressed = true), true);
}
for (const evt of ['pointerup', 'mouseup', 'pointercancel', 'dragend']) {
  document.addEventListener(
    evt,
    () => {
      pointerPressed = false;
      setTimeout(flushQueuedRender, 0);
    },
    true
  );
}

/** Language of the search strings and of the species names. */
function setGameLang(lang) {
  prefs.searchLang = lang;
  prefs.syncLang = baseLang(lang) === prefs.uiLang;
  savePrefs(prefs);
}

const ctx = {
  prefs,
  pokedex: pokedexData,
  get query() {
    return query;
  },
  pushUndo() {
    commitRawEdit(); // a view is about to change the query: keep what was typed in the console
    pushUndo();
  },
  onQueryChange: () => render(),
  renderSoon,
  loadQuery,
  setTab,
  copyText,
  toast: showToast,
  setGameLang,
};

const builderView = createBuilderView(ctx);
const csvView = createCsvView(ctx);
const presetsView = createPresetsView(ctx);
const raidView = createRaidView(ctx);
const savedView = createSavedView(ctx);
const installer = createInstaller({ prefs, savePrefs, toast: showToast, copyText, onChange: renderSoon });

function renderHighlighted(str) {
  if (!str) {
    return `<span class="query-placeholder">${esc(t(prefs.uiLang, 'console.emptyHint'))}</span>`;
  }
  return tokenizeForHighlight(str)
    .map((tok) => `<span class="tok-${tok.type}">${esc(tok.text)}</span>`)
    .join('');
}

function renderHeader() {
  const ui = prefs.uiLang;
  return `
    <header class="app-header">
      <div class="header-inner">
        <a class="brand" href="#top" data-action="go-home">
          ${icon('brand', 34)}
          <span>
            <h1 class="brand-title">${esc(t(ui, 'appName'))}</h1>
            <span class="brand-sub">${esc(t(ui, 'appTagline'))}</span>
          </span>
        </a>
        <nav class="desktop-nav" aria-label="Primary">
          ${TABS.map(
            ([id, ic]) =>
              `<button type="button" class="nav-btn ${activeTab === id ? 'active' : ''}" ${activeTab === id ? 'aria-current="page"' : ''} data-action="tab" data-tab="${id}">${icon(ic, 16)}<span>${esc(t(ui, `tabs.${id}`))}</span></button>`
          ).join('')}
        </nav>
        <div class="header-actions">
          ${installer.renderButton()}
          <select class="lang-select" id="ui-lang-select" aria-label="${esc(t(ui, 'uiLangLabel'))}">
            ${UI_LANGS.map((l) => `<option value="${l}" ${prefs.uiLang === l ? 'selected' : ''}>${LANG_LABELS[l]}</option>`).join('')}
          </select>
          <button type="button" class="icon-btn" data-action="toggle-theme" aria-pressed="${prefs.theme === 'dark' ? 'true' : 'false'}" aria-label="${esc(
            t(ui, prefs.theme === 'dark' ? 'themeLight' : 'themeDark')
          )}" title="${esc(
            t(ui, prefs.theme === 'dark' ? 'themeLight' : 'themeDark')
          )}">${icon(prefs.theme === 'dark' ? 'sun' : 'moon', 18)}</button>
        </div>
      </div>
    </header>
  `;
}

function openSaveModal(queryStr) {
  const ui = prefs.uiLang;
  const dialog = openDialog({
    id: 'save-dialog',
    title: t(ui, 'console.savedPromptTitle'),
    uiLang: ui,
    body: `
      <form class="app-dialog-form">
        <div class="app-dialog-preview">${esc(queryStr)}</div>
        <div>
          <label class="field-label" for="save-modal-name">${esc(t(ui, 'console.savedNameLabel'))}</label>
          <input id="save-modal-name" class="input" type="text" maxlength="120" required value="${esc(
            t(ui, 'console.savedPromptDefault')
          )}" placeholder="${esc(t(ui, 'saved.namePlaceholder'))}" />
        </div>
        <div>
          <label class="field-label" for="save-modal-notes">${esc(t(ui, 'console.savedNotesLabel'))}</label>
          <input id="save-modal-notes" class="input" type="text" maxlength="400" placeholder="${esc(
            t(ui, 'saved.notesPlaceholder')
          )}" />
        </div>
        <div class="app-dialog-actions">
          <button type="button" class="btn" data-close>${esc(t(ui, 'console.cancel'))}</button>
          <button type="submit" class="btn btn-primary">${icon('saved', 15)}<span>${esc(t(ui, 'console.save'))}</span></button>
        </div>
      </form>`,
  });

  const nameInp = dialog.querySelector('#save-modal-name');
  const notesInp = dialog.querySelector('#save-modal-notes');
  dialog.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = nameInp.value.trim();
    if (!name) {
      nameInp.focus();
      return;
    }
    const stored = savedView.addSaved(name, notesInp.value, query);
    dialog.close();
    if (stored) showToast(t(prefs.uiLang, 'console.savedSuccess'));
    if (activeTab === 'saved') render();
  });
  nameInp.focus();
  nameInp.select();
}

function renderConsole() {
  const ui = prefs.uiLang;
  const gameLang = prefs.searchLang;
  const queryStr = serializeQuery(query, gameLang, pokedexData);
  const explanations = explainQuery(query, ui, pokedexData, gameLang);
  const editingRaw = rawDraft !== null;
  const parsedCheck = queryStr ? parseSearchString(queryStr, gameLang, pokedexData, query.mode) : { warnings: [] };

  const activeChips = [];
  query.clauses.forEach((clause, ci) => {
    clause.terms.forEach((term, ti) => {
      const label = explainTerm(term, ui, pokedexData, gameLang);
      activeChips.push(`
        <span class="active-chip ${term.negated ? 'is-neg' : ''}" title="${esc(t(ui, 'console.toggleNotHint'))}">
          <button type="button" style="border:none;background:transparent;color:inherit;padding:0;font-weight:600;font-size:inherit;" aria-pressed="${term.negated ? 'mixed' : 'true'}" data-action="flip-term" data-ci="${ci}" data-ti="${ti}">${esc(label)}</button>
          <button type="button" class="chip-x" data-action="rm-term" data-ci="${ci}" data-ti="${ti}" aria-label="${esc(t(ui, 'builder.remove'))}">${icon('x', 12)}</button>
        </span>
      `);
    });
  });

  return `
    <section class="query-console" aria-label="Live query console">
      <div class="console-top">
        <div class="mode-pills">
          <button type="button" class="mode-pill ${query.mode === 'storage' ? 'active' : ''}" aria-pressed="${query.mode === 'storage' ? 'true' : 'false'}" data-action="set-mode" data-mode="storage">${esc(t(ui, 'modes.storage'))}</button>
          <button type="button" class="mode-pill ${query.mode === 'friends' ? 'active' : ''}" aria-pressed="${query.mode === 'friends' ? 'true' : 'false'}" data-action="set-mode" data-mode="friends">${esc(t(ui, 'modes.friends'))}</button>
        </div>
        <div class="game-lang-group">
          <span class="game-lang-label">${esc(t(ui, 'gameLangLabel'))}:</span>
          <div class="seg-pills">
            ${SUPPORTED_LANGS.map(
              (l) => `<button type="button" class="seg-btn ${gameLang === l ? 'active' : ''}" aria-pressed="${gameLang === l ? 'true' : 'false'}" title="${esc(LANG_NAMES[l])}" data-action="set-game-lang" data-lang="${l}">${LANG_LABELS[l]}</button>`
            ).join('')}
          </div>
        </div>
      </div>

      <div class="query-output-row">
        <div class="query-display-wrap">
          ${
            editingRaw
              ? `<input id="raw-query-inp" class="query-raw-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${esc(t(ui, 'console.editRaw'))}" value="${esc(rawDraft)}" placeholder="${esc(t(ui, 'console.placeholder'))}" />`
              : `<div class="query-highlight" data-action="start-edit" title="${esc(t(ui, 'console.editRaw'))}">${renderHighlighted(queryStr)}</div>`
          }
        </div>
        <button type="button" class="console-copy-btn ${justCopied ? 'copied' : ''}" data-action="copy-main" ${queryStr ? '' : 'disabled'}>
          ${icon(justCopied ? 'check' : 'copy', 18)}
          <span>${esc(t(ui, justCopied ? 'console.copied' : 'console.copy'))}</span>
        </button>
      </div>

      <div class="console-footer">
        <button type="button" class="console-tool-btn" data-action="${editingRaw ? 'finish-edit' : 'start-edit'}">${icon('edit', 14)}<span>${esc(t(ui, editingRaw ? 'console.doneRaw' : 'console.editRaw'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="undo" ${undoStack.length ? '' : 'disabled'}>${icon('undo', 14)}<span>${esc(t(ui, 'console.undo'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="clear-all" ${queryStr ? '' : 'disabled'}>${icon('trash', 14)}<span>${esc(t(ui, 'console.clear'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="quick-save" ${queryStr ? '' : 'disabled'}>${icon('saved', 14)}<span>${esc(t(ui, 'console.save'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="share" ${queryStr ? '' : 'disabled'}>${icon('share', 14)}<span>${esc(t(ui, 'console.share'))}</span></button>
        <button type="button" class="console-tool-btn console-send-btn" data-action="send-to-phone" ${queryStr ? '' : 'disabled'}>${icon('qr', 14)}<span>${esc(t(ui, 'console.sendToPhone'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="toggle-explain" aria-expanded="${explainOpen && explanations.length ? 'true' : 'false'}" ${explanations.length ? '' : 'disabled'}>${icon('info', 14)}<span>${esc(t(ui, 'console.explanationTitle'))}</span></button>
        <span class="char-badge">${queryStr.length} ${esc(t(ui, 'console.chars'))}</span>
      </div>

      ${
        // The chips show the applied search, not the text being typed, so they hide while editing.
        activeChips.length && !editingRaw
          ? `<div class="active-chips">${activeChips.join('')}</div>`
          : ''
      }

      ${
        explainOpen && explanations.length
          ? `<div class="console-explain">
              <strong style="font-size:0.8rem;color:var(--text-secondary);">${esc(
                t(ui, query.mode === 'friends' ? 'explain.modeFriends' : 'explain.modeStorage')
              )}</strong>
              <p style="margin:4px 0 0;font-size:0.83rem;color:var(--text);">${esc(explanations.join(t(ui, 'explain.andJoin')))}</p>
            </div>`
          : ''
      }

      ${
        parsedCheck.warnings.length
          ? `<div class="console-warnings">
              ${parsedCheck.warnings
                .map((w) => `<div class="warn-banner">${icon('warning', 15)}<span>${esc(warningText(w, ui))}</span></div>`)
                .join('')}
            </div>`
          : ''
      }
    </section>
  `;
}

function renderMobileNav() {
  return `<nav class="mobile-nav" aria-label="Mobile navigation">
    ${TABS.map(
      ([id, ic]) =>
        `<button type="button" class="mobile-nav-btn ${activeTab === id ? 'active' : ''}" ${activeTab === id ? 'aria-current="page"' : ''} data-action="tab" data-tab="${id}">${icon(ic, 20)}<span>${esc(t(prefs.uiLang, `tabs.${id}`))}</span></button>`
    ).join('')}
  </nav>`;
}

// An error in one part of the app must not leave the person with a blank or dead page.
function reportCrash(container, err) {
  console.error(err);
  healthy = false;
  window.showRecovery(container, err); // from src/recovery.js
}

function render() {
  try {
    healthy = true;
    renderPage();
    if (healthy) persistDraft();
  } catch (err) {
    rendering = false;
    reportCrash(root, err);
  }
}

function renderPage() {
  renderQueued = false;
  applyThemeAndLang();
  const ui = prefs.uiLang;

  // Remember which field had focus so the rebuilt DOM can give it back.
  const active = document.activeElement;
  const focusId = active && active.id && root.contains(active) ? active.id : null;
  let selection = null;
  try {
    if (active && active.selectionStart != null) selection = [active.selectionStart, active.selectionEnd];
  } catch {
    selection = null;
  }

  rendering = true;
  root.innerHTML = `
    <div class="app-shell">
      ${renderHeader()}
      <main class="main-wrap">
        ${installer.renderBanner()}
        ${renderConsole()}
        <div id="view-host"></div>
      </main>
      <footer class="app-footer">
        ${esc(t(ui, 'footer.note'))} · <a href="https://github.com/MaloneFreak/PoGoSearch" target="_blank" rel="noopener noreferrer">${esc(t(ui, 'footer.github'))}</a>
      </footer>
      ${renderMobileNav()}
    </div>
  `;

  rendering = false;

  const host = root.querySelector('#view-host');
  try {
    if (activeTab === 'builder') builderView.render(host);
    else if (activeTab === 'csv') csvView.render(host);
    else if (activeTab === 'raids') raidView.render(host);
    else if (activeTab === 'presets') presetsView.render(host);
    else if (activeTab === 'saved') savedView.render(host);
  } catch (err) {
    reportCrash(host, err); // the header, the console and the other tabs keep working
  }

  bindGlobalEvents();

  if (focusId && (!document.activeElement || document.activeElement === document.body)) {
    const el = document.getElementById(focusId);
    if (el) {
      el.focus({ preventScroll: true });
      if (selection) {
        try {
          el.setSelectionRange(selection[0], selection[1]);
        } catch {
          // number inputs do not support selection ranges
        }
      }
    }
  }
}

function bindGlobalEvents() {
  const uiLangSel = root.querySelector('#ui-lang-select');
  if (uiLangSel) {
    uiLangSel.addEventListener('change', (e) => {
      prefs.uiLang = e.target.value;
      if (prefs.syncLang) prefs.searchLang = gameLangFor(prefs.uiLang);
      savePrefs(prefs);
      render();
    });
  }

  const rawInp = root.querySelector('#raw-query-inp');
  if (rawInp) {
    if (focusRawInput) {
      focusRawInput = false;
      rawInp.focus();
      rawInp.setSelectionRange(rawInp.value.length, rawInp.value.length);
    }
    rawInp.addEventListener('input', () => {
      rawDraft = rawInp.value;
    });
    rawInp.addEventListener('blur', () => {
      // Rebuilding the page or switching to another app is not the end of the edit.
      if (rendering || document.activeElement === rawInp) return;
      commitRawEdit();
    });
    rawInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commitRawEdit();
      else if (e.key === 'Escape') {
        rawDraft = null;
        render();
      }
    });
  }

  const actionEls = 'header [data-action], .install-banner [data-action], .query-console [data-action], .mobile-nav [data-action]';
  root.querySelectorAll(actionEls).forEach((el) => {
    el.addEventListener('click', (e) => {
      const act = el.dataset.action;
      commitRawEdit(); // iOS does not blur the text field when a button is tapped
      if (act === 'go-home') {
        e.preventDefault();
        setTab('builder');
      } else if (act === 'tab') {
        setTab(el.dataset.tab);
      } else if (act === 'toggle-theme') {
        prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
        savePrefs(prefs);
        render();
      } else if (act === 'install-pwa') {
        installer.start();
      } else if (act === 'dismiss-install') {
        installer.dismissBanner();
      } else if (act === 'set-mode') {
        if (query.mode === el.dataset.mode) return;
        pushUndo();
        query.mode = el.dataset.mode;
        query.clauses = [];
        render();
      } else if (act === 'set-game-lang') {
        setGameLang(el.dataset.lang);
        render();
      } else if (act === 'copy-main') {
        const str = serializeQuery(query, prefs.searchLang, pokedexData);
        if (!str) return;
        copyText(str);
        justCopied = true;
        clearTimeout(copyFlashTimer);
        copyFlashTimer = setTimeout(() => {
          justCopied = false;
          renderSoon();
        }, 1400);
        render();
      } else if (act === 'start-edit') {
        startRawEdit();
      } else if (act === 'undo') {
        if (!undoStack.length) return;
        query = undoStack.pop();
        render();
      } else if (act === 'clear-all') {
        pushUndo();
        query = createEmptyState(query.mode);
        render();
      } else if (act === 'quick-save') {
        const str = serializeQuery(query, prefs.searchLang, pokedexData);
        if (!str) return;
        openSaveModal(str);
      } else if (act === 'share') {
        const url = buildShareUrl(query, pokedexData);
        if (!url) return;
        window.history.replaceState(null, '', new URL(url).hash);
        linkedDraft = JSON.stringify(query);
        copyText(url, 'console.sharedCopied');
      } else if (act === 'send-to-phone') {
        openSendToPhone({ query, pokedex: pokedexData, prefs, copyText });
      } else if (act === 'toggle-explain') {
        explainOpen = !explainOpen;
        render();
      } else if (act === 'flip-term') {
        pushUndo();
        const ci = Number(el.dataset.ci);
        const ti = Number(el.dataset.ti);
        const term = query.clauses[ci]?.terms[ti];
        if (term) term.negated = !term.negated;
        render();
      } else if (act === 'rm-term') {
        pushUndo();
        const ci = Number(el.dataset.ci);
        const ti = Number(el.dataset.ti);
        const clause = query.clauses[ci];
        if (clause) {
          clause.terms.splice(ti, 1);
          if (!clause.terms.length) query.clauses.splice(ci, 1);
        }
        render();
      }
    });
  });
}

window.addEventListener('hashchange', () => {
  openLinkedSearch();
  render();
});

// The last chance to keep text still being typed: a phone may close a page in the background
// without any other event.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden' || !healthy) return;
  if (rawDraft === null || rawDraft === toText(query)) return;
  persistDraft(parseSearchString(rawDraft, 'auto', pokedexData, query.mode).state);
});

// The service worker is generated at build time (see scripts/serviceWorkerPlugin.mjs).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

openLinkedSearch();
render();
