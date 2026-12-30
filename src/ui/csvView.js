import { LANG_NAMES, REGION_LIST, SUPPORTED_LANGS, baseLang } from '../data/keywords.js';
import { t } from '../data/i18n.js';
import {
  CSV_PARSER_VERSION,
  SAMPLE_POKEDEX_CSV,
  buildDuplicateCleanupQuery,
  buildMissingShinyQuery,
  buildOwnedSpeciesQuery,
  buildSelectedRowsQuery,
  buildTradeWishlistQuery,
  detectCSVFormat,
  getDisplayName,
  getTemplateCSV,
  getTradeWishlistIds,
  normalizeCollection,
  parseCSVText,
} from '../core/csvParser.js';
import { getSpeciesIndex, normalizeText, serializeQuery } from '../core/queryEngine.js';
import { loadStoredCsv, saveStoredCsv } from '../core/storage.js';
import { exportCollectionCsv } from '../core/typedPokemon.js';
import { createCandyCard } from './candyCard.js';
import { esc } from './common.js';
import { icon } from './icons.js';
import { createRegisterForm } from './registerForm.js';
import { createScreenshotForm } from './screenshotForm.js';
import { buildShareUrl, shareNatively } from './shareLink.js';

function downloadText(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const MAPPABLE_FIELDS = [
  'dex', 'name', 'nickname', 'cp', 'hp', 'atk', 'def', 'sta',
  'ivPct', 'caught', 'shiny', 'lucky', 'shadow', 'purified', 'favorite', 'form', 'tags',
];

const PAGE_SIZE = 30;

export function createCsvView(ctx) {
  const namesById = new Map(getSpeciesIndex(ctx.pokedex).entries.map(({ sp, names }) => [sp.id, names]));
  const stored = loadStoredCsv();
  const local = {
    fileName: stored?.fileName || '',
    delimiter: stored?.delimiter || ',',
    headers: stored?.headers || [],
    rows: stored?.rows || [],
    format: stored?.format || '',
    mapping: stored?.mapping || {},
    manualMapping: Boolean(stored?.manualMapping),
    collection: null,
    mapperOpen: false,
    ownedFamily: false,
    wishKind: 'species', // species | shiny
    wishRegion: 'all',
    wishLang: '', // '' follows the game language of this device
    shinyRegion: 'all',
    shinyOwnedOnly: false,
    tableSearch: '',
    tableFilter: 'all', // all | caught | missing | shiny
    selectedRowIds: new Set(),
    page: 0,
    error: '',
  };

  if (local.rows.length && local.headers.length) {
    // Re-run format & column detection when loading a CSV cached by an older parser version
    if (stored?.parserVersion !== CSV_PARSER_VERSION && !local.manualMapping) {
      const detected = detectCSVFormat(local.headers, local.rows);
      local.format = detected.format;
      local.mapping = detected.mapping;
      persistCsv();
    }
  }

  const register = createRegisterForm(ctx, {
    onChange() {
      local.selectedRowIds.clear();
      updateCollection();
    },
  });
  const screenshots = createScreenshotForm(ctx, {
    getEntries: () => local.collection?.entries ?? [],
    onAdd: register.addAll,
  });
  const candyCard = createCandyCard(ctx, { getCollection: () => local.collection });
  updateCollection();

  /** Joins the CSV with the Pokémon typed in the app. There is no collection while both are empty. */
  function updateCollection() {
    const hasAny = local.rows.length > 0 || register.list.length > 0;
    local.collection = hasAny ? normalizeCollection(local.rows, local.mapping, ctx.pokedex, register.list) : null;
  }

  function persistCsv() {
    const { fileName, delimiter, headers, rows, format, mapping, manualMapping } = local;
    return saveStoredCsv({
      fileName, delimiter, headers, rows, format, mapping, manualMapping, parserVersion: CSV_PARSER_VERSION,
    });
  }

  function applyCsvText(text, fileName) {
    const parsed = parseCSVText(text);
    if (!parsed.headers.length || !parsed.rows.length) {
      local.error = 'emptyCsvError';
      return;
    }
    const detected = detectCSVFormat(parsed.headers, parsed.rows);
    local.error = '';
    local.fileName = fileName;
    local.delimiter = parsed.delimiter;
    local.headers = parsed.headers;
    local.rows = parsed.rows;
    local.format = detected.format;
    local.mapping = detected.mapping;
    local.manualMapping = false;
    updateCollection();
    local.selectedRowIds.clear();
    local.page = 0;
    if (!persistCsv()) ctx.toast(t(ctx.prefs.uiLang, 'csv.notPersisted'));
  }

  function clearCsv() {
    local.fileName = '';
    local.headers = [];
    local.rows = [];
    local.format = '';
    local.mapping = {};
    local.manualMapping = false;
    updateCollection();
    local.selectedRowIds.clear();
    local.page = 0;
    local.error = '';
    saveStoredCsv(null);
  }

  function getFilteredRows() {
    if (!local.collection) return [];
    const q = normalizeText(local.tableSearch).replace(/^#/, '');
    return local.collection.entries.filter((e) => {
      if (local.tableFilter === 'caught' && !e.caught) return false;
      if (local.tableFilter === 'missing' && e.caught) return false;
      if (local.tableFilter === 'shiny' && !e.shiny) return false;
      if (q) {
        const names = e.species ? namesById.get(e.species.id) : [normalizeText(e.nameEn)];
        const match =
          String(e.dex || '').includes(q) ||
          names.some((name) => name.includes(q)) ||
          normalizeText(e.nickname).includes(q);
        if (!match) return false;
      }
      return true;
    });
  }

  function renderRegionOptions(selected, uiLang) {
    return [
      `<option value="all">${esc(t(uiLang, 'csv.allRegions'))}</option>`,
      ...REGION_LIST.map(
        (r) => `<option value="${r}" ${selected === r ? 'selected' : ''}>${esc(t(uiLang, `regions.${r}`))}</option>`
      ),
    ].join('');
  }

  // ---- Trade wish list: a search for a friend, in the friend's game language ----

  const getWishOptions = () => ({
    kind: local.collection.stats.hasShinyData ? local.wishKind : 'species',
    region: local.wishRegion,
  });
  const getWishLang = () => local.wishLang || ctx.prefs.searchLang;
  const getWishQuery = () => buildTradeWishlistQuery(local.collection, ctx.pokedex, getWishOptions());

  function getWishMessage() {
    // Without an explicit choice the link carries no language: the friend's phone picks its own.
    const link = buildShareUrl(getWishQuery(), ctx.pokedex, local.wishLang);
    return t(baseLang(getWishLang()), 'csv.wish.message', { link });
  }

  function renderWishCard(uiLang) {
    const { kind, region } = getWishOptions();
    const wishLang = getWishLang();
    const count = getTradeWishlistIds(local.collection, ctx.pokedex, { kind, region }).length;
    const str = serializeQuery(getWishQuery(), wishLang, ctx.pokedex);
    const disabled = str ? '' : 'disabled';
    const kindButton = (value, label) =>
      `<button type="button" class="seg-btn ${kind === value ? 'active' : ''}" aria-pressed="${kind === value}" data-action="wish-kind" data-val="${value}">${esc(t(uiLang, label))}</button>`;
    return `
      <section class="smart-card wish-card" id="wish-card">
        <div class="wish-head">
          <span class="wish-icon">${icon('gift', 20)}</span>
          <div>
            <h3>${esc(t(uiLang, 'csv.wish.title'))}</h3>
            <p>${esc(t(uiLang, 'csv.wish.desc'))}</p>
          </div>
        </div>
        <div class="wish-options">
          ${
            local.collection.stats.hasShinyData
              ? `<div class="seg-pills">${kindButton('species', 'csv.wish.kindSpecies')}${kindButton('shiny', 'csv.wish.kindShiny')}</div>`
              : ''
          }
          <div>
            <label class="field-label" for="wish-region">${esc(t(uiLang, 'csv.wish.regionLabel'))}</label>
            <select class="select" id="wish-region">${renderRegionOptions(region, uiLang)}</select>
          </div>
          <div>
            <label class="field-label" for="wish-lang">${esc(t(uiLang, 'csv.wish.langLabel'))}</label>
            <select class="select" id="wish-lang">${SUPPORTED_LANGS.map(
              (l) => `<option value="${l}" ${wishLang === l ? 'selected' : ''}>${esc(LANG_NAMES[l])}</option>`
            ).join('')}</select>
          </div>
        </div>
        <div class="smart-preview">${esc(str || t(uiLang, 'csv.wish.done'))}</div>
        <div class="row-inline">
          <button type="button" class="btn btn-primary" data-action="wish-copy" ${disabled}>${icon('copy', 15)}<span>${esc(t(uiLang, 'csv.copyString'))}</span></button>
          <button type="button" class="btn" data-action="wish-send" ${disabled}>${icon('share', 15)}<span>${esc(
            t(uiLang, navigator.share ? 'csv.wish.sendLink' : 'csv.wish.copyLink')
          )}</span></button>
          <button type="button" class="btn" data-action="send-smart" data-kind="wish" ${disabled}>${esc(t(uiLang, 'csv.sendToBuilder'))}</button>
          <span class="badge">${esc(t(uiLang, 'csv.wish.count', { n: count }))}</span>
        </div>
        <p class="field-hint">${esc(t(uiLang, 'csv.wish.note'))}</p>
      </section>`;
  }

  /** Only Pokémon typed in the app can be edited. */
  function renderEditButton(entry, uiLang) {
    const label = esc(`${t(uiLang, 'csv.register.edit')}: ${getDisplayName(entry, ctx.prefs.searchLang)}`);
    return `<button type="button" class="icon-btn row-edit" data-action="edit-typed" data-id="${entry.typedId}" title="${label}" aria-label="${label}">${icon('edit', 14)}</button>`;
  }

  function render(container) {
    const uiLang = ctx.prefs.uiLang;
    const gameLang = ctx.prefs.searchLang;

    const dropzone = `
      <div class="section-head">
        <h2 class="section-title">${esc(t(uiLang, 'csv.title'))}</h2>
        <p class="section-sub">${esc(t(uiLang, 'csv.subtitle'))}</p>
      </div>
      ${register.render()}
      ${screenshots.render()}
      ${
        local.collection
          ? renderWishCard(uiLang)
          : `<div class="tip-note wish-tip">${icon('gift', 16)}<span>${esc(t(uiLang, 'csv.wish.intro'))}</span></div>`
      }
      ${candyCard.render()}
      <div class="dropzone" id="csv-dropzone">
        <div class="drop-icon">${icon('upload', 24)}</div>
        <p class="drop-title">${esc(t(uiLang, 'csv.dropTitle'))}</p>
        <p class="drop-sub">${esc(t(uiLang, 'csv.dropSub'))}</p>
        <input type="file" id="csv-file-input" accept=".csv,.tsv,text/csv,text/plain" hidden />
        <div class="drop-actions">
          <button type="button" class="btn btn-primary" data-action="pick-csv">${icon('upload', 16)}<span>${esc(t(uiLang, 'csv.pickFile'))}</span></button>
          <button type="button" class="btn" data-action="load-demo">${icon('sparkles', 16)}<span>${esc(t(uiLang, 'csv.loadDemo'))}</span></button>
          <button type="button" class="btn btn-sm" data-action="dl-simple">${icon('download', 14)}<span>${esc(t(uiLang, 'csv.dlSimple'))}</span></button>
          <button type="button" class="btn btn-sm" data-action="dl-genie">${icon('download', 14)}<span>${esc(t(uiLang, 'csv.dlGenie'))}</span></button>
          ${local.rows.length ? `<button type="button" class="btn btn-danger btn-sm" data-action="clear-csv">${icon('trash', 14)}<span>${esc(t(uiLang, 'csv.clearData'))}</span></button>` : ''}
        </div>
        ${local.error ? `<div class="warn-banner" style="margin-top:12px;justify-content:center;">${icon('warning', 16)}<span>${esc(t(uiLang, `csv.${local.error}`))}</span></div>` : ''}
      </div>
    `;

    let body = dropzone;

    if (local.collection) {
      const col = local.collection;
      const st = col.stats;
      const ownedQuery = buildOwnedSpeciesQuery(col, ctx.pokedex, { useFamily: local.ownedFamily });
      const ownedStr = serializeQuery(ownedQuery, gameLang, ctx.pokedex);

      const shinyQuery = buildMissingShinyQuery(col, ctx.pokedex, {
        region: local.shinyRegion,
        ownedOnly: local.shinyOwnedOnly,
      });
      const shinyStr = serializeQuery(shinyQuery, gameLang, ctx.pokedex);

      const dupQuery = buildDuplicateCleanupQuery(col);
      const dupStr = serializeQuery(dupQuery, gameLang, ctx.pokedex);

      const filtered = getFilteredRows();
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (local.page >= totalPages) local.page = totalPages - 1;
      const sliceStart = local.page * PAGE_SIZE;
      const pageRows = filtered.slice(sliceStart, sliceStart + PAGE_SIZE);

      const filePanel = `
        <div class="panel-card">
          <div class="row-inline" style="justify-content:space-between;">
            <div class="row-inline">
              <span class="badge badge-teal">${esc(t(uiLang, 'csv.formatDetected'))}: ${esc(
                t(uiLang, `csv.formats.${local.format}`)
              )}</span>
              <span class="badge">${esc(local.fileName)} · ${st.totalRows} ${esc(t(uiLang, 'csv.rowsLoaded'))}</span>
              <span class="badge">delim: ${local.delimiter === '\t' ? 'TAB' : esc(local.delimiter)}</span>
            </div>
            <button type="button" class="btn btn-sm" data-action="toggle-mapper" aria-expanded="${local.mapperOpen ? 'true' : 'false'}">${esc(t(uiLang, 'csv.columnMapper'))} ${icon('chevronDown', 14)}</button>
          </div>
          ${
            local.mapperOpen
              ? `<div class="mapper-grid">
                  ${MAPPABLE_FIELDS.map(
                    (f) => `<div>
                      <label class="field-label" for="map-${f}">${esc(t(uiLang, `csv.fields.${f}`))}</label>
                      <select class="select" id="map-${f}" data-map-field="${f}">
                        <option value="-1">${esc(t(uiLang, 'csv.unmapped'))}</option>
                        ${local.headers
                          .map(
                            (h, idx) => `<option value="${idx}" ${local.mapping[f] === idx ? 'selected' : ''}>${esc(h)}</option>`
                          )
                          .join('')}
                      </select>
                    </div>`
                  ).join('')}
                </div>`
              : ''
          }
        </div>`;

      body += `
        ${local.rows.length ? filePanel : ''}

        <div class="kpi-strip">
          <div class="kpi-card"><div class="kpi-val">${st.totalRows}</div><div class="kpi-lbl">${esc(t(uiLang, 'csv.stats.entries'))}</div></div>
          <div class="kpi-card"><div class="kpi-val">${st.uniqueSpecies}<span style="font-size:0.78rem;color:var(--text-muted)">/1025</span></div><div class="kpi-lbl">${esc(t(uiLang, 'csv.stats.unique'))}</div></div>
          <div class="kpi-card" ${st.hasShinyData ? '' : `title="${esc(t(uiLang, 'csv.noShinyColHint'))}"`}><div class="kpi-val">${st.hasShinyData ? st.shinyCount : '<span style="color:var(--text-muted)">—</span>'}</div><div class="kpi-lbl">${esc(t(uiLang, 'csv.stats.shinies'))}${st.hasShinyData ? '' : ` <span style="font-weight:500;opacity:.8">(${esc(t(uiLang, 'csv.noShinyColShort'))})</span>`}</div></div>
          <div class="kpi-card"><div class="kpi-val">${st.hundoCount}</div><div class="kpi-lbl">${esc(t(uiLang, 'csv.stats.hundos'))}</div></div>
          <div class="kpi-card"><div class="kpi-val">${st.shadowCount}</div><div class="kpi-lbl">${esc(t(uiLang, 'csv.stats.shadows'))}</div></div>
          <div class="kpi-card"><div class="kpi-val">${st.duplicateCount}</div><div class="kpi-lbl">${esc(t(uiLang, 'csv.stats.duplicates'))}</div></div>
        </div>

        <h3 class="section-title" style="font-size:1.05rem;margin-bottom:10px;">${esc(t(uiLang, 'csv.smartTitle'))}</h3>
        <div class="smart-grid">
          <div class="smart-card">
            <div class="row-inline" style="justify-content:space-between;">
              <h3>${esc(t(uiLang, 'csv.ownedTitle'))}</h3>
              <div class="seg-pills">
                <button type="button" class="seg-btn ${!local.ownedFamily ? 'active' : ''}" aria-pressed="${!local.ownedFamily ? 'true' : 'false'}" data-action="owned-mode" data-fam="0">${esc(t(uiLang, 'csv.dexMode'))}</button>
                <button type="button" class="seg-btn ${local.ownedFamily ? 'active' : ''}" aria-pressed="${local.ownedFamily ? 'true' : 'false'}" data-action="owned-mode" data-fam="1">${esc(t(uiLang, 'csv.familyMode'))}</button>
              </div>
            </div>
            <p>${esc(t(uiLang, 'csv.ownedDesc'))}</p>
            <div class="smart-preview">${esc(ownedStr || '—')}</div>
            <div class="row-inline">
              <button type="button" class="btn btn-primary btn-sm" data-action="copy-smart" data-kind="owned" ${ownedStr ? '' : 'disabled'}>${icon('copy', 14)}<span>${esc(t(uiLang, 'csv.copyString'))}</span></button>
              <button type="button" class="btn btn-sm" data-action="send-smart" data-kind="owned" ${ownedStr ? '' : 'disabled'}>${esc(t(uiLang, 'csv.sendToBuilder'))}</button>
              <button type="button" class="btn btn-sm" data-action="combine-smart" data-kind="owned" ${ownedStr ? '' : 'disabled'}>+ ${esc(t(uiLang, 'csv.combineBuilder'))}</button>
            </div>
          </div>

          <div class="smart-card">
            <div class="row-inline" style="justify-content:space-between;">
              <h3>${esc(t(uiLang, 'csv.missingShinyTitle'))}</h3>
              <select class="select" style="width:auto;padding:4px 8px;font-size:0.78rem;" id="shiny-region-sel" ${st.hasShinyData ? '' : 'disabled'}>${renderRegionOptions(local.shinyRegion, uiLang)}</select>
            </div>
            <p>${esc(st.hasShinyData ? t(uiLang, 'csv.missingShinyDesc') : t(uiLang, 'csv.noShinyColHint'))}</p>
            ${
              st.hasShinyData
                ? `<label class="toggle-check"><input type="checkbox" id="shiny-owned-only" ${local.shinyOwnedOnly ? 'checked' : ''} /> ${esc(t(uiLang, 'csv.ownedOnlyToggle'))}</label>
                   <div class="smart-preview">${esc(shinyStr || '—')}</div>
                   <div class="row-inline">
                     <button type="button" class="btn btn-primary btn-sm" data-action="copy-smart" data-kind="missingShiny" ${shinyStr ? '' : 'disabled'}>${icon('copy', 14)}<span>${esc(t(uiLang, 'csv.copyString'))}</span></button>
                     <button type="button" class="btn btn-sm" data-action="send-smart" data-kind="missingShiny" ${shinyStr ? '' : 'disabled'}>${esc(t(uiLang, 'csv.sendToBuilder'))}</button>
                   </div>`
                : `<div class="smart-preview">—</div>
                   <div class="row-inline">
                     <button type="button" class="btn btn-primary btn-sm" data-action="copy-smart" data-kind="missingShiny" disabled>${icon('copy', 14)}<span>${esc(t(uiLang, 'csv.copyString'))}</span></button>
                     <button type="button" class="btn btn-sm" data-action="send-smart" data-kind="missingShiny" disabled>${esc(t(uiLang, 'csv.sendToBuilder'))}</button>
                   </div>`
            }
          </div>

          <div class="smart-card">
            <h3>${esc(t(uiLang, 'csv.dupTitle'))}</h3>
            <p>${esc(t(uiLang, 'csv.dupDesc'))}</p>
            <div class="smart-preview">${esc(dupStr || '—')}</div>
            <div class="row-inline">
              <button type="button" class="btn btn-primary btn-sm" data-action="copy-smart" data-kind="dups" ${dupStr ? '' : 'disabled'}>${icon('copy', 14)}<span>${esc(t(uiLang, 'csv.copyString'))}</span></button>
              <button type="button" class="btn btn-sm" data-action="send-smart" data-kind="dups" ${dupStr ? '' : 'disabled'}>${esc(t(uiLang, 'csv.sendToBuilder'))}</button>
            </div>
          </div>
        </div>

        <div class="panel-card">
          <div class="row-inline" style="justify-content:space-between;margin-bottom:10px;">
            <h3 style="font-family:var(--font-display);margin:0;font-size:1rem;">${esc(t(uiLang, 'csv.tableTitle'))}</h3>
            <div class="seg-pills">
              ${['all', 'caught', 'missing', 'shiny']
                .map(
                  (f) => `<button type="button" class="seg-btn ${local.tableFilter === f ? 'active' : ''}" aria-pressed="${local.tableFilter === f ? 'true' : 'false'}" data-action="tbl-filter" data-val="${f}">${esc(
                    t(uiLang, `csv.filter${f[0].toUpperCase() + f.slice(1)}`)
                  )}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="row-inline" style="margin-bottom:10px;">
            <div class="search-box">
              <span class="ico-left">${icon('search', 16)}</span>
              <input id="csv-tbl-search" class="input" type="search" placeholder="${esc(t(uiLang, 'csv.searchRowsPlaceholder'))}" value="${esc(local.tableSearch)}" />
            </div>
            <button type="button" class="btn btn-sm" data-action="select-visible">${esc(t(uiLang, 'csv.selectVisible'))}</button>
            <button type="button" class="btn btn-sm" data-action="export-csv">${icon('download', 14)}<span>${esc(t(uiLang, 'csv.exportCsv'))}</span></button>
            ${
              local.selectedRowIds.size > 0
                ? `<button type="button" class="btn btn-sm" data-action="clear-sel">${esc(t(uiLang, 'csv.clearSelection'))} (${local.selectedRowIds.size})</button>
                   <button type="button" class="btn btn-primary btn-sm" data-action="gen-selected" data-mode="dex">${esc(t(uiLang, 'csv.genSelectedLabel'))} (Dex)</button>
                   <button type="button" class="btn btn-sm" data-action="gen-selected" data-mode="family">${esc(t(uiLang, 'csv.familyMode'))}</button>
                   <button type="button" class="btn btn-sm" data-action="gen-selected" data-mode="cpExact">${esc(t(uiLang, 'csv.modeExactCp'))}</button>`
                : ''
            }
          </div>

          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:36px;"></th>
                  <th>${esc(t(uiLang, 'csv.colDex'))}</th>
                  <th>${esc(t(uiLang, 'csv.colName'))}</th>
                  <th>${esc(t(uiLang, 'csv.colCp'))}</th>
                  <th>${esc(t(uiLang, 'csv.colIv'))}</th>
                  <th>${esc(t(uiLang, 'csv.colStatus'))}</th>
                </tr>
              </thead>
              <tbody>
                ${
                  pageRows.length
                    ? pageRows
                        .map((e) => {
                          const checked = local.selectedRowIds.has(e.rowIdx);
                          const hasTripleIv = e.atk !== null && e.def !== null && e.sta !== null;
                          const ivTxt =
                            e.ivPct !== null
                              ? `${e.ivPct.toFixed(1)}%${hasTripleIv ? ` (${e.atk}/${e.def}/${e.sta})` : ''}`
                              : '—';
                          const badges = [];
                          if (e.shiny) badges.push(`<span class="badge badge-amber">★ ${esc(t(uiLang, 'keywords.shiny'))}</span>`);
                          if (e.lucky) badges.push(`<span class="badge badge-amber">${esc(t(uiLang, 'keywords.lucky'))}</span>`);
                          if (e.shadow) badges.push(`<span class="badge badge-red">${esc(t(uiLang, 'keywords.shadow'))}</span>`);
                          if (e.purified) badges.push(`<span class="badge badge-blue">${esc(t(uiLang, 'keywords.purified'))}</span>`);
                          if (!e.caught) badges.push(`<span class="badge">${esc(t(uiLang, 'csv.filterMissing'))}</span>`);
                          return `<tr>
                            <td><input type="checkbox" data-sel-row="${e.rowIdx}" aria-label="${esc(getDisplayName(e, gameLang))}" ${checked ? 'checked' : ''} /></td>
                            <td style="font-family:var(--font-mono);">#${e.dex || '?'}</td>
                            <td><strong>${esc(getDisplayName(e, gameLang))}</strong>${e.nickname ? ` <span style="color:var(--text-muted);font-size:0.78rem;">(${esc(e.nickname)})</span>` : ''}${e.typedId ? renderEditButton(e, uiLang) : ''}</td>
                            <td style="font-family:var(--font-mono);">${e.cp || '—'}</td>
                            <td style="font-family:var(--font-mono);">${esc(ivTxt)}</td>
                            <td><div class="row-inline" style="gap:4px;">${badges.join('') || '<span class="badge badge-teal">OK</span>'}</div></td>
                          </tr>`;
                        })
                        .join('')
                    : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:20px;">${esc(t(uiLang, 'csv.noRowsMatch'))}</td></tr>`
                }
              </tbody>
            </table>
          </div>
          <div class="row-inline" style="justify-content:space-between;margin-top:10px;">
            <span class="field-hint" style="margin:0;">${esc(t(uiLang, 'csv.showingRows'))} ${filtered.length ? sliceStart + 1 : 0}–${Math.min(
              sliceStart + PAGE_SIZE,
              filtered.length
            )} ${esc(t(uiLang, 'csv.ofRows'))} ${filtered.length}</span>
            <div class="row-inline">
              <button type="button" class="btn btn-sm" data-action="prev-page" ${local.page === 0 ? 'disabled' : ''}>${icon('chevronLeft', 14)}<span>${esc(t(uiLang, 'csv.prevPage'))}</span></button>
              <button type="button" class="btn btn-sm" data-action="next-page" ${local.page >= totalPages - 1 ? 'disabled' : ''}><span>${esc(t(uiLang, 'csv.nextPage'))}</span>${icon('chevronRight', 14)}</button>
            </div>
          </div>
        </div>
      `;
    }

    container.innerHTML = body;

    const redraw = (focusId) => {
      render(container);
      if (focusId) container.querySelector(`#${focusId}`)?.focus();
    };
    register.bind(container, redraw);
    screenshots.bind(container, redraw);
    candyCard.bind(container, redraw);

    // File picker & drag/drop
    const fileInput = container.querySelector('#csv-file-input');
    const dz = container.querySelector('#csv-dropzone');
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        applyCsvText(text, file.name);
        render(container);
      });
    }
    if (dz) {
      ['dragenter', 'dragover'].forEach((evt) =>
        dz.addEventListener(evt, (e) => {
          e.preventDefault();
          dz.classList.add('drag-over');
        })
      );
      ['dragleave', 'drop'].forEach((evt) =>
        dz.addEventListener(evt, (e) => {
          e.preventDefault();
          dz.classList.remove('drag-over');
        })
      );
      dz.addEventListener('drop', async (e) => {
        const file = e.dataTransfer?.files?.[0];
        if (!file) return;
        const text = await file.text();
        applyCsvText(text, file.name);
        render(container);
      });
    }

    // Mapper selects
    container.querySelectorAll('[data-map-field]').forEach((sel) => {
      sel.addEventListener('change', () => {
        local.mapping[sel.dataset.mapField] = Number(sel.value);
        local.manualMapping = true;
        updateCollection();
        persistCsv();
        render(container);
      });
    });

    container.querySelector('#wish-region')?.addEventListener('change', (e) => {
      local.wishRegion = e.target.value;
      render(container);
    });
    container.querySelector('#wish-lang')?.addEventListener('change', (e) => {
      local.wishLang = e.target.value;
      render(container);
    });
    container.querySelector('#shiny-region-sel')?.addEventListener('change', (e) => {
      local.shinyRegion = e.target.value;
      render(container);
    });
    container.querySelector('#shiny-owned-only')?.addEventListener('change', (e) => {
      local.shinyOwnedOnly = e.target.checked;
      render(container);
    });

    const tblSearch = container.querySelector('#csv-tbl-search');
    if (tblSearch) {
      tblSearch.addEventListener('input', (e) => {
        local.tableSearch = e.target.value;
        local.page = 0;
        const pos = e.target.selectionStart;
        render(container);
        const again = container.querySelector('#csv-tbl-search');
        if (again) {
          again.focus();
          again.setSelectionRange(pos, pos);
        }
      });
    }

    container.querySelectorAll('[data-sel-row]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.dataset.selRow);
        if (cb.checked) local.selectedRowIds.add(idx);
        else local.selectedRowIds.delete(idx);
        render(container);
      });
    });

    function getSmartQueryByKind(kind) {
      if (!local.collection) return { mode: 'storage', clauses: [] };
      if (kind === 'owned') return buildOwnedSpeciesQuery(local.collection, ctx.pokedex, { useFamily: local.ownedFamily });
      if (kind === 'wish') return getWishQuery();
      if (kind === 'candy') return candyCard.getQuery();
      if (kind === 'missingShiny') {
        return buildMissingShinyQuery(local.collection, ctx.pokedex, {
          region: local.shinyRegion,
          ownedOnly: local.shinyOwnedOnly,
        });
      }
      if (kind === 'dups') return buildDuplicateCleanupQuery(local.collection);
      return { mode: 'storage', clauses: [] };
    }

    container.querySelectorAll('[data-action]').forEach((el) => {
      el.addEventListener('click', async () => {
        const act = el.dataset.action;
        if (act === 'pick-csv') fileInput?.click();
        else if (act === 'load-demo') {
          applyCsvText(SAMPLE_POKEDEX_CSV, 'demo_pokedex.csv');
          render(container);
        } else if (act === 'dl-simple') {
          downloadText(`pogosearch_pokedex_template_${uiLang}.csv`, getTemplateCSV('simple', uiLang));
        } else if (act === 'dl-genie') {
          downloadText('pogosearch_pokegenie_sample.csv', getTemplateCSV('pokegenie', uiLang));
        } else if (act === 'edit-typed') {
          register.startEdit(Number(el.dataset.id));
          render(container);
          container.querySelector('#register-form').scrollIntoView({ block: 'center' });
        } else if (act === 'export-csv') {
          downloadText('pogosearch_collection.csv', `\uFEFF${exportCollectionCsv(local.collection.entries, gameLang)}`); // the mark tells Excel it is UTF-8
        } else if (act === 'clear-csv') {
          clearCsv();
          render(container);
        } else if (act === 'toggle-mapper') {
          local.mapperOpen = !local.mapperOpen;
          render(container);
        } else if (act === 'owned-mode') {
          local.ownedFamily = el.dataset.fam === '1';
          render(container);
        } else if (act === 'wish-kind') {
          local.wishKind = el.dataset.val;
          render(container);
        } else if (act === 'wish-copy') {
          ctx.copyText(serializeQuery(getWishQuery(), getWishLang(), ctx.pokedex));
        } else if (act === 'wish-send') {
          const text = getWishMessage();
          if (!(await shareNatively({ text }))) ctx.copyText(text);
        } else if (act === 'copy-smart') {
          const str = serializeQuery(getSmartQueryByKind(el.dataset.kind), gameLang, ctx.pokedex);
          ctx.copyText(str);
        } else if (act === 'send-smart') {
          ctx.loadQuery(getSmartQueryByKind(el.dataset.kind));
          ctx.setTab('builder');
        } else if (act === 'combine-smart') {
          const extra = getSmartQueryByKind(el.dataset.kind);
          ctx.pushUndo();
          if (ctx.query.mode !== 'storage') {
            // Friend List filters mean nothing in the Pokémon storage.
            ctx.query.mode = 'storage';
            ctx.query.clauses = [];
          }
          ctx.query.clauses.push(...extra.clauses);
          ctx.onQueryChange();
          ctx.setTab('builder');
        } else if (act === 'tbl-filter') {
          local.tableFilter = el.dataset.val;
          local.page = 0;
          render(container);
        } else if (act === 'select-visible') {
          getFilteredRows().forEach((r) => local.selectedRowIds.add(r.rowIdx));
          render(container);
        } else if (act === 'clear-sel') {
          local.selectedRowIds.clear();
          render(container);
        } else if (act === 'gen-selected') {
          const chosen = local.collection.entries.filter((e) => local.selectedRowIds.has(e.rowIdx));
          const q = buildSelectedRowsQuery(chosen, ctx.pokedex, { mode: el.dataset.mode });
          ctx.loadQuery(q);
          ctx.setTab('builder');
        } else if (act === 'prev-page') {
          if (local.page > 0) local.page--;
          render(container);
        } else if (act === 'next-page') {
          local.page++;
          render(container);
        }
      });
    });
  }

  return { render };
}
