import { TYPE_COLORS, TYPE_LIST } from '../data/keywords.js';
import { I18N, t } from '../data/i18n.js';
import { getSpeciesName, searchSpecies, serializeQuery } from '../core/queryEngine.js';
import { buildCounterQuery, getWeaknesses } from '../core/raidCounters.js';
import { esc } from './common.js';
import { icon } from './icons.js';
import { bindSpeciesPicker, renderSpeciesPicker } from './speciesPicker.js';

const CP_OPTIONS = [null, 1500, 2000, 2500, 3000];
const MAX_TYPES = 2;
// People type "Mega Charizard" or "Shadow Mewtwo", but the Pokédex only has the species name.
const FORM_PREFIX = /^(mega|primal|primitivo|primigenio|proto|shadow|sombroso|oscuro|crypto)[\s-]+(?=\S)/i;
const cleanBossText = (text) => text.trim().replace(FORM_PREFIX, '');

/** "mega" -> translated; "mega-x" -> "Mega X"; "paldea-aqua-breed" -> "Paldea Aqua Breed". */
function formLabel(form, uiLang) {
  const [first, ...rest] = form.split('-');
  const known = I18N[uiLang].raids.forms[first];
  const pretty = (word) => word[0].toUpperCase() + word.slice(1);
  return [known ?? pretty(first), ...rest.map(pretty)].join(' ');
}

export function createRaidView(ctx) {
  const local = {
    bossText: '',
    bossOpen: false,
    boss: null,
    form: '', // '' is the normal form
    types: [],
    skippedTypes: new Set(), // attack types the person took out of the search
    moves: 'both', // 'both' | 'any'
    minCp: null,
    avoidWeak: false,
  };

  function setTypes(types) {
    local.types = types;
    local.skippedTypes.clear();
  }

  function pickBoss(sp) {
    local.boss = sp;
    local.form = '';
    local.bossText = getSpeciesName(sp, ctx.prefs.searchLang);
    local.bossOpen = false;
    setTypes([...sp.t]);
  }

  function getAttackTypes() {
    return getWeaknesses(local.types)
      .map(({ type }) => type)
      .filter((type) => !local.skippedTypes.has(type));
  }

  function buildQuery(attackTypes = getAttackTypes()) {
    return buildCounterQuery({
      attackTypes,
      moves: local.moves,
      minCp: local.minCp,
      avoidWeakTo: local.avoidWeak ? local.types : [],
    });
  }

  function renderPills(options, current, action, uiLabel) {
    return `<div class="seg-pills">${options
      .map((value) => {
        const active = value === current;
        return `<button type="button" class="seg-btn ${active ? 'active' : ''}" aria-pressed="${active}" data-action="${action}" data-val="${value ?? ''}">${esc(uiLabel(value))}</button>`;
      })
      .join('')}</div>`;
  }

  function renderTypeChip(type, { active, action, suffix = '' }, uiLang) {
    return `<button type="button" class="filter-chip ${active ? 'state-inc' : ''}" ${active === undefined ? '' : `aria-pressed="${active}"`} data-action="${action}" data-type="${type}">
      <span class="type-dot" style="background:${TYPE_COLORS[type]}"></span><span>${esc(t(uiLang, `types.${type}`))}${suffix}</span>
    </button>`;
  }

  function renderResult(uiLang) {
    const attackTypes = getAttackTypes();
    const str = serializeQuery(buildQuery(attackTypes), ctx.prefs.searchLang, ctx.pokedex);
    if (!str) return `<div class="empty-state">${icon('swords', 32)}<p>${esc(t(uiLang, 'raids.empty'))}</p></div>`;
    return `
      <h3>${esc(t(uiLang, 'raids.resultLabel'))}</h3>
      <div class="smart-preview smart-preview-full">${esc(str)}</div>
      <div class="row-inline">
        <button type="button" class="btn btn-primary" data-action="copy">${icon('copy', 15)}<span>${esc(t(uiLang, 'csv.copyString'))}</span></button>
        <button type="button" class="btn" data-action="open">${esc(t(uiLang, 'csv.sendToBuilder'))}</button>
      </div>
      ${
        attackTypes.length > 1
          ? `<div>
              <span class="field-label">${esc(t(uiLang, 'raids.copyOnly'))}</span>
              <div class="chip-grid">${attackTypes
                .map((type) => renderTypeChip(type, { action: 'copy-type' }, uiLang))
                .join('')}</div>
            </div>
            <p class="field-hint">${esc(t(uiLang, 'raids.note'))}</p>`
          : ''
      }`;
  }

  function render(container) {
    const uiLang = ctx.prefs.uiLang;
    const weaknesses = getWeaknesses(local.types);
    const forms = local.boss?.forms ?? [];

    container.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">${esc(t(uiLang, 'raids.title'))}</h2>
        <p class="section-sub">${esc(t(uiLang, 'raids.subtitle'))}</p>
      </div>
      <div class="smart-grid raid-grid">
        <div class="smart-card">
          <div>
            <label class="field-label" for="raid-boss">${esc(t(uiLang, 'raids.bossLabel'))}</label>
            ${renderSpeciesPicker({
              id: 'raid-boss',
              text: local.bossText,
              open: local.bossOpen,
              placeholder: t(uiLang, 'raids.bossPlaceholder'),
              pokedex: ctx.pokedex,
              nameLang: ctx.prefs.searchLang,
              cleanText: cleanBossText,
            })}
          </div>
          ${
            forms.length
              ? `<div>
                  <span class="field-label">${esc(t(uiLang, 'raids.formLabel'))}</span>
                  <div class="chip-grid">${['', ...forms.map(({ f }) => f)]
                    .map(
                      (form) =>
                        `<button type="button" class="filter-chip ${local.form === form ? 'state-inc' : ''}" aria-pressed="${local.form === form}" data-action="form" data-form="${form}"><span>${esc(
                          form ? formLabel(form, uiLang) : t(uiLang, 'raids.formNormal')
                        )}</span></button>`
                    )
                    .join('')}</div>
                </div>`
              : ''
          }
          <div>
            <span class="field-label">${esc(t(uiLang, 'raids.typesLabel'))}</span>
            <div class="chip-grid">${TYPE_LIST.map((type) =>
              renderTypeChip(type, { active: local.types.includes(type), action: 'boss-type' }, uiLang)
            ).join('')}</div>
            <p class="field-hint">${esc(t(uiLang, 'raids.typesHint'))}</p>
          </div>
        </div>

        <div class="smart-card">
          ${
            weaknesses.length
              ? `<div>
                  <span class="field-label">${esc(t(uiLang, 'raids.weakLabel'))}</span>
                  <div class="chip-grid">${weaknesses
                    .map(({ type, multiplier }) =>
                      renderTypeChip(
                        type,
                        {
                          active: !local.skippedTypes.has(type),
                          action: 'attack-type',
                          suffix: ` <small class="raid-mult">×${multiplier.toLocaleString(uiLang, { maximumFractionDigits: 2 })}</small>`,
                        },
                        uiLang
                      )
                    )
                    .join('')}</div>
                  <p class="field-hint">${esc(t(uiLang, 'raids.weakHint'))}</p>
                </div>
                <div class="row-inline raid-options">
                  <div>
                    <span class="field-label">${esc(t(uiLang, 'raids.movesLabel'))}</span>
                    ${renderPills(['both', 'any'], local.moves, 'moves', (v) => t(uiLang, v === 'both' ? 'raids.movesBoth' : 'raids.movesAny'))}
                  </div>
                  <div>
                    <span class="field-label">${esc(t(uiLang, 'raids.cpLabel'))}</span>
                    ${renderPills(CP_OPTIONS, local.minCp, 'min-cp', (v) => (v === null ? t(uiLang, 'raids.cpAny') : String(v)))}
                  </div>
                </div>
                <label class="toggle-check"><input type="checkbox" id="raid-avoid" ${local.avoidWeak ? 'checked' : ''} /> ${esc(t(uiLang, 'raids.avoid'))}</label>`
              : ''
          }
          ${renderResult(uiLang)}
        </div>
      </div>
    `;

    bindSpeciesPicker(container, {
      id: 'raid-boss',
      pokedex: ctx.pokedex,
      nameLang: ctx.prefs.searchLang,
      cleanText: cleanBossText,
      onInput(text) {
        local.bossText = text;
        local.bossOpen = text.trim().length > 0;
      },
      onPick(sp) {
        pickBoss(sp);
        render(container);
      },
      onEnter(text) {
        const [first] = searchSpecies(cleanBossText(text), ctx.pokedex, 1);
        if (!first) return;
        pickBoss(first);
        render(container);
      },
    });

    container.querySelector('#raid-avoid')?.addEventListener('change', (e) => {
      local.avoidWeak = e.target.checked;
      render(container);
    });

    container.querySelectorAll('[data-action]').forEach((el) => {
      el.addEventListener('click', () => {
        const { action, type } = el.dataset;
        if (action === 'copy' || action === 'copy-type') {
          const query = buildQuery(action === 'copy' ? undefined : [type]);
          ctx.copyText(serializeQuery(query, ctx.prefs.searchLang, ctx.pokedex));
          return;
        }
        if (action === 'open') {
          ctx.loadQuery(buildQuery());
          ctx.setTab('builder');
          return;
        }
        if (action === 'form') {
          local.form = el.dataset.form;
          setTypes([...(local.boss.forms.find(({ f }) => f === local.form)?.t ?? local.boss.t)]);
        } else if (action === 'boss-type') {
          // Marking a third type replaces the oldest one.
          setTypes(
            local.types.includes(type) ? local.types.filter((x) => x !== type) : [...local.types, type].slice(-MAX_TYPES)
          );
        } else if (action === 'attack-type') {
          if (!local.skippedTypes.delete(type)) local.skippedTypes.add(type);
        } else if (action === 'moves') {
          local.moves = el.dataset.val;
        } else if (action === 'min-cp') {
          local.minCp = el.dataset.val ? Number(el.dataset.val) : null;
        }
        render(container);
      });
    });
  }

  return { render };
}
