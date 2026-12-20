import './styles/fonts.css';
import './styles/index.css';
import pokedexData from './data/pokedex.json';
import { LANG_LABELS, SUPPORTED_LANGS } from './data/keywords.js';
import { t } from './data/i18n.js';
import {
  createEmptyState,
  decodeQueryFromHash,
  encodeQueryToHash,
  explainQuery,
  explainTerm,
  parseSearchString,
  serializeQuery,
  tokenizeForHighlight,
} from './core/queryEngine.js';
import { loadPrefs, savePrefs } from './core/storage.js';
import { icon } from './ui/icons.js';
import { createBuilderView } from './ui/builderView.js';
import { createCsvView } from './ui/csvView.js';
import { createPresetsView } from './ui/presetsView.js';
import { createSavedView } from './ui/savedView.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const root = document.getElementById('app');
const prefs = loadPrefs();
let activeTab = 'builder';
let query = decodeQueryFromHash(window.location.hash) || createEmptyState('storage');
let undoStack = [];
let editingRaw = false;
let explainOpen = false;
let deferredInstallPrompt = null;
let copyFlashTimer = null;
let justCopied = false;
let renderQueued = false;
let pointerPressed = false;

function applyThemeAndLang() {
  document.documentElement.setAttribute('data-theme', prefs.theme);
  document.documentElement.lang = prefs.uiLang === 'pt' ? 'pt-BR' : prefs.uiLang;
  document.title = `PoGoSearch — ${t(prefs.uiLang, 'appTagline')}`;
}

function showToast(msg) {
  let host = document.querySelector('.toast-container');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-container';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

async function copyText(str) {
  if (!str) return;
  try {
    await navigator.clipboard.writeText(str);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  showToast(t(prefs.uiLang, 'console.copied'));
}

function pushUndo() {
  undoStack.push(JSON.parse(JSON.stringify(query)));
  if (undoStack.length > 25) undoStack.shift();
}

function loadQuery(nextState) {
  pushUndo();
  query.mode = nextState.mode === 'friends' ? 'friends' : 'storage';
  query.clauses = nextState.clauses || [];
  editingRaw = false;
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

const ctx = {
  prefs,
  pokedex: pokedexData,
  get query() {
    return query;
  },
  pushUndo,
  onQueryChange: () => render(),
  renderSoon,
  loadQuery,
  setTab,
  copyText,
  toast: showToast,
};

const builderView = createBuilderView(ctx);
const csvView = createCsvView(ctx);
const presetsView = createPresetsView(ctx);
const savedView = createSavedView(ctx);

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
  const navItems = [
    ['builder', 'sliders', t(ui, 'tabs.builder')],
    ['csv', 'csv', t(ui, 'tabs.csv')],
    ['presets', 'presets', t(ui, 'tabs.presets')],
    ['saved', 'saved', t(ui, 'tabs.saved')],
  ];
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
          ${navItems
            .map(
              ([id, ic, label]) =>
                `<button type="button" class="nav-btn ${activeTab === id ? 'active' : ''}" ${activeTab === id ? 'aria-current="page"' : ''} data-action="tab" data-tab="${id}">${icon(ic, 16)}<span>${esc(label)}</span></button>`
            )
            .join('')}
        </nav>
        <div class="header-actions">
          ${
            deferredInstallPrompt
              ? `<button type="button" class="install-btn" data-action="install-pwa" title="${esc(t(ui, 'installApp'))}">${icon('install', 15)}<span>${esc(t(ui, 'installApp'))}</span></button>`
              : ''
          }
          <select class="lang-select" id="ui-lang-select" aria-label="${esc(t(ui, 'uiLangLabel'))}">
            ${SUPPORTED_LANGS.map((l) => `<option value="${l}" ${prefs.uiLang === l ? 'selected' : ''}>${LANG_LABELS[l]}</option>`).join('')}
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
  let dialog = document.getElementById('save-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'save-dialog';
    dialog.className = 'save-dialog';
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    document.body.appendChild(dialog);
  }
  const ui = prefs.uiLang;
  dialog.setAttribute('aria-labelledby', 'save-dialog-title');
  dialog.innerHTML = `
    <form class="save-dialog-form" id="save-dialog-form" method="dialog">
      <div class="save-dialog-head">
        <h2 class="save-dialog-title" id="save-dialog-title">${esc(t(ui, 'console.savedPromptTitle'))}</h2>
        <button type="button" class="icon-btn" id="save-dialog-close" aria-label="${esc(t(ui, 'console.cancel'))}">${icon('x', 16)}</button>
      </div>
      <div class="save-dialog-preview">${esc(queryStr)}</div>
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
      <div class="save-dialog-actions">
        <button type="button" class="btn" id="save-dialog-cancel">${esc(t(ui, 'console.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${icon('saved', 15)}<span>${esc(t(ui, 'console.save'))}</span></button>
      </div>
    </form>
  `;

  const closeBtn = dialog.querySelector('#save-dialog-close');
  const cancelBtn = dialog.querySelector('#save-dialog-cancel');
  const form = dialog.querySelector('#save-dialog-form');
  const nameInp = dialog.querySelector('#save-modal-name');
  const notesInp = dialog.querySelector('#save-modal-notes');

  closeBtn?.addEventListener('click', () => dialog.close());
  cancelBtn?.addEventListener('click', () => dialog.close());
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = nameInp?.value.trim();
    if (!name) {
      nameInp?.focus();
      return;
    }
    const notes = notesInp?.value.trim() || '';
    savedView.addSaved(name, notes, query);
    dialog.close();
    showToast(t(prefs.uiLang, 'console.savedSuccess'));
    if (activeTab === 'saved') render();
  });

  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');

  if (nameInp) {
    nameInp.focus();
    nameInp.select();
  }
}

function renderConsole() {
  const ui = prefs.uiLang;
  const gameLang = prefs.searchLang;
  const queryStr = serializeQuery(query, gameLang, pokedexData);
  const explanations = explainQuery(query, ui, pokedexData);
  const parsedCheck = queryStr ? parseSearchString(queryStr, gameLang, pokedexData) : { warnings: [] };

  const activeChips = [];
  query.clauses.forEach((clause, ci) => {
    clause.terms.forEach((term, ti) => {
      const label = explainTerm(term, ui, pokedexData);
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
              (l) => `<button type="button" class="seg-btn ${gameLang === l ? 'active' : ''}" aria-pressed="${gameLang === l ? 'true' : 'false'}" data-action="set-game-lang" data-lang="${l}">${LANG_LABELS[l]}</button>`
            ).join('')}
          </div>
        </div>
      </div>

      <div class="query-output-row">
        <div class="query-display-wrap">
          ${
            editingRaw
              ? `<input id="raw-query-inp" class="query-raw-input" type="text" value="${esc(queryStr)}" placeholder="${esc(t(ui, 'console.placeholder'))}" />`
              : `<div class="query-highlight" data-action="start-edit" title="${esc(t(ui, 'console.editRaw'))}">${renderHighlighted(queryStr)}</div>`
          }
        </div>
        <button type="button" class="console-copy-btn ${justCopied ? 'copied' : ''}" data-action="copy-main" ${queryStr ? '' : 'disabled'}>
          ${icon(justCopied ? 'check' : 'copy', 18)}
          <span>${esc(t(ui, justCopied ? 'console.copied' : 'console.copy'))}</span>
        </button>
      </div>

      <div class="console-footer">
        <button type="button" class="console-tool-btn" data-action="toggle-edit" aria-pressed="${editingRaw ? 'true' : 'false'}">${icon('edit', 14)}<span>${esc(t(ui, editingRaw ? 'console.doneRaw' : 'console.editRaw'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="undo" ${undoStack.length ? '' : 'disabled'}>${icon('undo', 14)}<span>${esc(t(ui, 'console.undo'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="clear-all" ${queryStr ? '' : 'disabled'}>${icon('trash', 14)}<span>${esc(t(ui, 'console.clear'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="quick-save" ${queryStr ? '' : 'disabled'}>${icon('saved', 14)}<span>${esc(t(ui, 'console.save'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="share" ${queryStr ? '' : 'disabled'}>${icon('share', 14)}<span>${esc(t(ui, 'console.share'))}</span></button>
        <button type="button" class="console-tool-btn" data-action="toggle-explain" aria-expanded="${explainOpen && explanations.length ? 'true' : 'false'}" ${explanations.length ? '' : 'disabled'}>${icon('info', 14)}<span>${esc(t(ui, 'console.explanationTitle'))}</span></button>
        <span class="char-badge">${queryStr.length} ${esc(t(ui, 'console.chars'))}</span>
      </div>

      ${
        activeChips.length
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
                .map((w) => {
                  const msg =
                    w.code === 'spaceAfterBang'
                      ? t(ui, 'warnings.spaceAfterBang')
                      : w.code === 'parens'
                        ? t(ui, 'warnings.parens')
                        : t(ui, 'warnings.shortcut', { word: w.word });
                  return `<div class="warn-banner">${icon('warning', 15)}<span>${esc(msg)}</span></div>`;
                })
                .join('')}
            </div>`
          : ''
      }
    </section>
  `;
}

function renderMobileNav() {
  const ui = prefs.uiLang;
  const items = [
    ['builder', 'sliders', t(ui, 'tabs.builder')],
    ['csv', 'csv', t(ui, 'tabs.csv')],
    ['presets', 'presets', t(ui, 'tabs.presets')],
    ['saved', 'saved', t(ui, 'tabs.saved')],
  ];
  return `<nav class="mobile-nav" aria-label="Mobile navigation">
    ${items
      .map(
        ([id, ic, label]) =>
          `<button type="button" class="mobile-nav-btn ${activeTab === id ? 'active' : ''}" ${activeTab === id ? 'aria-current="page"' : ''} data-action="tab" data-tab="${id}">${icon(ic, 20)}<span>${esc(label)}</span></button>`
      )
      .join('')}
  </nav>`;
}

function render() {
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

  root.innerHTML = `
    <div class="app-shell">
      ${renderHeader()}
      <main class="main-wrap">
        ${renderConsole()}
        <div id="view-host"></div>
      </main>
      <footer class="app-footer">
        ${esc(t(ui, 'footer.note'))} · <a href="https://github.com/MaloneFreak/PoGoSearch" target="_blank" rel="noopener noreferrer">${esc(t(ui, 'footer.github'))}</a>
      </footer>
      ${renderMobileNav()}
    </div>
  `;

  const host = root.querySelector('#view-host');
  if (activeTab === 'builder') builderView.render(host);
  else if (activeTab === 'csv') csvView.render(host);
  else if (activeTab === 'presets') presetsView.render(host);
  else if (activeTab === 'saved') savedView.render(host);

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
      if (prefs.syncLang) prefs.searchLang = prefs.uiLang;
      savePrefs(prefs);
      render();
    });
  }

  const rawInp = root.querySelector('#raw-query-inp');
  if (rawInp) {
    rawInp.focus();
    const applyRaw = () => {
      pushUndo();
      const parsed = parseSearchString(rawInp.value, 'auto', pokedexData);
      query = parsed.state;
      editingRaw = false;
      render();
    };
    rawInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyRaw();
      else if (e.key === 'Escape') {
        editingRaw = false;
        render();
      }
    });
  }

  root.querySelectorAll('header [data-action], .query-console [data-action], .mobile-nav [data-action]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const act = el.dataset.action;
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
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          deferredInstallPrompt.userChoice.finally(() => {
            deferredInstallPrompt = null;
            render();
          });
        }
      } else if (act === 'set-mode') {
        pushUndo();
        query.mode = el.dataset.mode;
        query.clauses = [];
        render();
      } else if (act === 'set-game-lang') {
        prefs.searchLang = el.dataset.lang;
        prefs.syncLang = prefs.searchLang === prefs.uiLang;
        savePrefs(prefs);
        render();
      } else if (act === 'copy-main') {
        const str = serializeQuery(query, prefs.searchLang, pokedexData);
        if (!str) return;
        copyText(str);
        justCopied = true;
        clearTimeout(copyFlashTimer);
        copyFlashTimer = setTimeout(() => {
          justCopied = false;
          render();
        }, 1400);
        render();
      } else if (act === 'start-edit') {
        editingRaw = true;
        render();
      } else if (act === 'toggle-edit') {
        if (editingRaw && rawInp) {
          pushUndo();
          query = parseSearchString(rawInp.value, 'auto', pokedexData).state;
          editingRaw = false;
        } else {
          editingRaw = true;
        }
        render();
      } else if (act === 'undo') {
        if (!undoStack.length) return;
        query = undoStack.pop();
        render();
      } else if (act === 'clear-all') {
        pushUndo();
        query = createEmptyState(query.mode);
        editingRaw = false;
        render();
      } else if (act === 'quick-save') {
        const str = serializeQuery(query, prefs.searchLang, pokedexData);
        if (!str) return;
        openSaveModal(str);
      } else if (act === 'share') {
        const encoded = encodeQueryToHash(query);
        if (!encoded) return;
        const url = `${window.location.origin}${window.location.pathname}#q=${encoded}`;
        window.history.replaceState(null, '', `#q=${encoded}`);
        copyText(url);
        showToast(t(prefs.uiLang, 'console.sharedCopied'));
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

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  render();
});

// The service worker is generated at build time (see scripts/serviceWorkerPlugin.mjs).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

render();
