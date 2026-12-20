import { t } from '../data/i18n.js';
import { serializeQuery } from '../core/queryEngine.js';
import { loadSavedQueries, saveSavedQueries, validateImportedSaved } from '../core/storage.js';
import { icon } from './icons.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createSavedView(ctx) {
  let savedList = loadSavedQueries();

  function addSaved(name, notes, state) {
    const item = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      notes: notes.trim(),
      state: JSON.parse(JSON.stringify(state)),
      createdAt: new Date().toISOString(),
    };
    savedList = [item, ...savedList];
    saveSavedQueries(savedList);
  }

  function render(container) {
    const uiLang = ctx.prefs.uiLang;
    const gameLang = ctx.prefs.searchLang;
    const currentStr = serializeQuery(ctx.query, gameLang, ctx.pokedex);

    container.innerHTML = `
      <div class="section-head">
        <div class="row-inline" style="justify-content:space-between;">
          <div>
            <h2 class="section-title">${esc(t(uiLang, 'saved.title'))}</h2>
            <p class="section-sub">${esc(t(uiLang, 'saved.subtitle'))}</p>
          </div>
          <div class="row-inline">
            <input type="file" id="saved-import-file" accept=".json,application/json" hidden />
            <button type="button" class="btn btn-sm" data-action="export-json" ${savedList.length ? '' : 'disabled'}>${icon('download', 14)}<span>${esc(t(uiLang, 'saved.exportJson'))}</span></button>
            <button type="button" class="btn btn-sm" data-action="import-json">${icon('upload', 14)}<span>${esc(t(uiLang, 'saved.importJson'))}</span></button>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <h3 style="font-family:var(--font-display);margin:0 0 10px;font-size:0.98rem;">${esc(t(uiLang, 'saved.saveCurrentTitle'))}</h3>
        <div class="row-inline">
          <input id="save-name-inp" class="input" style="flex:1;min-width:180px;" placeholder="${esc(t(uiLang, 'saved.namePlaceholder'))}" />
          <input id="save-notes-inp" class="input" style="flex:1;min-width:180px;" placeholder="${esc(t(uiLang, 'saved.notesPlaceholder'))}" />
          <button type="button" class="btn btn-primary" data-action="save-now" ${currentStr ? '' : 'disabled'}>${icon('saved', 16)}<span>${esc(t(uiLang, 'saved.saveBtn'))}</span></button>
        </div>
      </div>

      <div class="saved-list">
        ${
          savedList.length
            ? savedList
                .map((item) => {
                  const str = serializeQuery(item.state, gameLang, ctx.pokedex);
                  const dateLabel = new Date(item.createdAt).toLocaleDateString(
                    uiLang === 'pt' ? 'pt-BR' : uiLang === 'de' ? 'de-DE' : 'en-US'
                  );
                  return `<article class="saved-card">
                    <div class="saved-head">
                      <div>
                        <h3 class="saved-title">${esc(item.name)}</h3>
                        <span class="saved-meta">${esc(t(uiLang, `modes.${item.state.mode}`))} · ${esc(dateLabel)}</span>
                        ${item.notes ? `<p class="preset-desc" style="margin-top:4px;">${esc(item.notes)}</p>` : ''}
                      </div>
                      <button type="button" class="icon-btn" data-action="del-saved" data-id="${item.id}" title="${esc(t(uiLang, 'saved.delete'))}">${icon('trash', 16)}</button>
                    </div>
                    <div class="preset-code">${esc(str)}</div>
                    <div class="row-inline">
                      <button type="button" class="btn btn-primary btn-sm" data-action="copy-saved" data-id="${item.id}">${icon('copy', 14)}<span>${esc(t(uiLang, 'saved.copy'))}</span></button>
                      <button type="button" class="btn btn-sm" data-action="load-saved" data-id="${item.id}">${esc(t(uiLang, 'saved.load'))}</button>
                    </div>
                  </article>`;
                })
                .join('')
            : `<div class="empty-state">${icon('saved', 32)}<p>${esc(t(uiLang, 'saved.empty'))}</p></div>`
        }
      </div>
    `;

    const importFile = container.querySelector('#saved-import-file');
    if (importFile) {
      importFile.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          const valid = validateImportedSaved(parsed);
          if (!valid) throw new Error('invalid');
          savedList = [...valid, ...savedList];
          saveSavedQueries(savedList);
          ctx.toast(t(uiLang, 'saved.importOk'));
          render(container);
        } catch {
          ctx.toast(t(uiLang, 'saved.importErr'));
        }
      });
    }

    container.querySelectorAll('[data-action]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.dataset.action;
        if (act === 'save-now') {
          const name = container.querySelector('#save-name-inp')?.value || t(uiLang, 'console.savedPromptDefault');
          const notes = container.querySelector('#save-notes-inp')?.value || '';
          addSaved(name, notes, ctx.query);
          ctx.toast(t(uiLang, 'console.savedSuccess'));
          render(container);
        } else if (act === 'del-saved') {
          savedList = savedList.filter((i) => i.id !== el.dataset.id);
          saveSavedQueries(savedList);
          render(container);
        } else if (act === 'copy-saved') {
          const item = savedList.find((i) => i.id === el.dataset.id);
          if (!item) return;
          ctx.copyText(serializeQuery(item.state, gameLang, ctx.pokedex));
        } else if (act === 'load-saved') {
          const item = savedList.find((i) => i.id === el.dataset.id);
          if (!item) return;
          ctx.loadQuery(JSON.parse(JSON.stringify(item.state)));
          ctx.setTab('builder');
        } else if (act === 'export-json') {
          const blob = new Blob([JSON.stringify(savedList, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'pogosearch_saved.json';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } else if (act === 'import-json') {
          importFile?.click();
        }
      });
    });
  }

  return { render, addSaved };
}
