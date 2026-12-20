import { PRESETS } from '../data/presets.js';
import { LANG_LABELS, SUPPORTED_LANGS } from '../data/keywords.js';
import { t } from '../data/i18n.js';
import { normalizeText, serializeQuery, translateSearchString } from '../core/queryEngine.js';
import { icon } from './icons.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PRESET_CATS = ['all', 'cleanup', 'pvp', 'ivs', 'trading', 'evolution', 'battles', 'collection', 'friends'];

export function createPresetsView(ctx) {
  const local = {
    search: '',
    category: 'all',
    inputStr: '4*&shiny&!shadow&fire',
    targetLang: ctx.prefs.searchLang,
  };

  function renderWarningText(w, uiLang) {
    if (w.code === 'spaceAfterBang') return t(uiLang, 'warnings.spaceAfterBang');
    if (w.code === 'parens') return t(uiLang, 'warnings.parens');
    if (w.code === 'shortcut') return t(uiLang, 'warnings.shortcut', { word: w.word });
    return w.code;
  }

  function render(container) {
    const uiLang = ctx.prefs.uiLang;
    const gameLang = ctx.prefs.searchLang;
    const q = normalizeText(local.search);

    const visiblePresets = PRESETS.filter((p) => {
      if (local.category !== 'all' && p.category !== local.category) return false;
      if (!q) return true;
      const title = normalizeText(t(uiLang, `presets.items.${p.id}.title`));
      const desc = normalizeText(t(uiLang, `presets.items.${p.id}.desc`));
      return title.includes(q) || desc.includes(q);
    });

    const tr = translateSearchString(local.inputStr, local.targetLang, 'auto', ctx.pokedex);

    container.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">${esc(t(uiLang, 'presets.translatorTitle'))}</h2>
        <p class="section-sub">${esc(t(uiLang, 'presets.translatorDesc'))}</p>
      </div>
      <div class="panel-card">
        <div class="translator-grid">
          <div>
            <div class="row-inline" style="justify-content:space-between;margin-bottom:6px;">
              <label class="field-label" style="margin:0;" for="tr-input">${esc(t(uiLang, 'presets.detectedLabel'))}: <strong>${esc(
                t(uiLang, `presets.langNames.${tr.detectedLang}`)
              )}</strong></label>
            </div>
            <textarea id="tr-input" class="textarea" placeholder="${esc(t(uiLang, 'presets.inputPlaceholder'))}">${esc(local.inputStr)}</textarea>
          </div>
          <div>
            <div class="row-inline" style="justify-content:space-between;margin-bottom:6px;">
              <span class="field-label" style="margin:0;">${esc(t(uiLang, 'presets.targetLabel'))}</span>
              <div class="seg-pills">
                ${SUPPORTED_LANGS.map(
                  (l) => `<button type="button" class="seg-btn ${local.targetLang === l ? 'active' : ''}" aria-pressed="${local.targetLang === l ? 'true' : 'false'}" data-action="tr-lang" data-lang="${l}">${LANG_LABELS[l]}</button>`
                ).join('')}
              </div>
            </div>
            <textarea id="tr-output" class="textarea" readonly>${esc(tr.output)}</textarea>
            <div class="row-inline" style="margin-top:8px;">
              <button type="button" class="btn btn-primary btn-sm" data-action="tr-copy" ${tr.output ? '' : 'disabled'}>${icon('copy', 14)}<span>${esc(t(uiLang, 'presets.copy'))}</span></button>
              <button type="button" class="btn btn-sm" data-action="tr-open" ${tr.output ? '' : 'disabled'}>${esc(t(uiLang, 'presets.openInBuilder'))}</button>
            </div>
          </div>
        </div>
        ${
          tr.warnings.length
            ? `<div class="console-warnings" style="margin-top:12px;">
                ${tr.warnings
                  .map((w) => `<div class="warn-banner">${icon('warning', 16)}<span>${esc(renderWarningText(w, uiLang))}</span></div>`)
                  .join('')}
              </div>`
            : ''
        }
      </div>

      <div class="section-head" style="margin-top:24px;">
        <h2 class="section-title">${esc(t(uiLang, 'presets.title'))}</h2>
        <p class="section-sub">${esc(t(uiLang, 'presets.subtitle'))}</p>
      </div>
      <div class="builder-toolbar">
        <div class="search-box">
          <span class="ico-left">${icon('search', 16)}</span>
          <input id="preset-search" class="input" type="search" placeholder="${esc(t(uiLang, 'presets.searchPlaceholder'))}" value="${esc(local.search)}" />
        </div>
      </div>
      <div class="cat-jump-bar" style="margin-bottom:14px;">
        ${PRESET_CATS.map(
          (c) => `<button type="button" class="jump-pill" aria-pressed="${local.category === c ? 'true' : 'false'}" style="${
            local.category === c ? 'background:var(--accent);color:var(--accent-text);border-color:var(--accent);' : ''
          }" data-action="preset-cat" data-cat="${c}">${esc(t(uiLang, `presets.cats.${c}`))}</button>`
        ).join('')}
      </div>
      <div class="preset-grid">
        ${visiblePresets
          .map((p) => {
            const str = serializeQuery({ mode: p.mode, clauses: p.clauses }, gameLang, ctx.pokedex);
            return `<article class="preset-card">
              <div class="preset-head">
                <div class="preset-icon">${icon(p.icon, 18)}</div>
                <div>
                  <h3 class="preset-title">${esc(t(uiLang, `presets.items.${p.id}.title`))}</h3>
                  <span class="badge">${esc(t(uiLang, `presets.cats.${p.category}`))}</span>
                </div>
              </div>
              <p class="preset-desc">${esc(t(uiLang, `presets.items.${p.id}.desc`))}</p>
              <div class="preset-code">${esc(str)}</div>
              <div class="row-inline">
                <button type="button" class="btn btn-primary btn-sm" data-action="copy-preset" data-id="${p.id}">${icon('copy', 14)}<span>${esc(t(uiLang, 'presets.copy'))}</span></button>
                <button type="button" class="btn btn-sm" data-action="load-preset" data-id="${p.id}">${esc(t(uiLang, 'presets.load'))}</button>
              </div>
            </article>`;
          })
          .join('')}
      </div>
    `;

    const trInput = container.querySelector('#tr-input');
    if (trInput) {
      trInput.addEventListener('input', (e) => {
        local.inputStr = e.target.value;
        const pos = e.target.selectionStart;
        render(container);
        const again = container.querySelector('#tr-input');
        if (again) {
          again.focus();
          again.setSelectionRange(pos, pos);
        }
      });
    }

    const ps = container.querySelector('#preset-search');
    if (ps) {
      ps.addEventListener('input', (e) => {
        local.search = e.target.value;
        const pos = e.target.selectionStart;
        render(container);
        const again = container.querySelector('#preset-search');
        if (again) {
          again.focus();
          again.setSelectionRange(pos, pos);
        }
      });
    }

    container.querySelectorAll('[data-action]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.dataset.action;
        if (act === 'tr-lang') {
          local.targetLang = el.dataset.lang;
          render(container);
        } else if (act === 'tr-copy') {
          ctx.copyText(tr.output);
        } else if (act === 'tr-open') {
          ctx.loadQuery(tr.state);
          ctx.setTab('builder');
        } else if (act === 'preset-cat') {
          local.category = el.dataset.cat;
          render(container);
        } else if (act === 'copy-preset') {
          const p = PRESETS.find((x) => x.id === el.dataset.id);
          if (!p) return;
          ctx.copyText(serializeQuery({ mode: p.mode, clauses: p.clauses }, gameLang, ctx.pokedex));
        } else if (act === 'load-preset') {
          const p = PRESETS.find((x) => x.id === el.dataset.id);
          if (!p) return;
          ctx.loadQuery({ mode: p.mode, clauses: JSON.parse(JSON.stringify(p.clauses)) });
          ctx.setTab('builder');
        }
      });
    });
  }

  return { render };
}
