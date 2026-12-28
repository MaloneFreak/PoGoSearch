import { TYPE_COLORS, TYPE_LIST } from '../data/keywords.js';
import { I18N, t } from '../data/i18n.js';
import { getSpeciesName, searchSpecies, serializeQuery } from '../core/queryEngine.js';
import { fetchRaidList, parseRaidList } from '../core/raidBosses.js';
import { buildCounterQuery, getWeaknesses } from '../core/raidCounters.js';
import { loadRaidList, saveRaidList } from '../core/storage.js';
import { esc } from './common.js';
import { icon } from './icons.js';
import { bindSpeciesPicker, renderSpeciesPicker } from './speciesPicker.js';

const CP_OPTIONS = [null, 1500, 2000, 2500, 3000];
const MAX_TYPES = 2;
const REFRESH_MS = 30 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const LOW_TIER = /^[1-4]$/; // hidden at first: few people need a team for these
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

/** "Dialga (Sombroso)", "Charizard (Mega X)", "Tornadus (Therian Forme)". The name is the one in the game. */
function bossLabel(boss, uiLang, nameLang) {
  if (!boss.species) return boss.name;
  const details = [
    boss.shadow ? t(uiLang, 'keywords.shadow') : '',
    boss.form ? formLabel(boss.form, uiLang) : '',
    boss.detail,
  ].filter(Boolean);
  const name = getSpeciesName(boss.species, nameLang);
  return details.length ? `${name} (${details.join(', ')})` : name;
}

export function createRaidView(ctx) {
  const stored = loadRaidList();
  const now = {
    bosses: parseRaidList(stored?.list, ctx.pokedex),
    savedAt: stored?.savedAt ?? 0,
    nextCheck: (stored?.savedAt ?? 0) + REFRESH_MS,
    loading: false,
    showAll: false,
  };
  const local = {
    bossText: '',
    bossOpen: false,
    boss: null,
    form: '', // '' is the normal form
    raidId: '', // boss picked from the current raids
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
    local.raidId = '';
    local.bossText = getSpeciesName(sp, ctx.prefs.searchLang);
    local.bossOpen = false;
    setTypes([...sp.t]);
  }

  function pickCurrentBoss(boss) {
    if (boss.species) pickBoss(boss.species);
    else {
      local.boss = null;
      local.bossOpen = false;
      local.bossText = boss.name;
    }
    // The Pokédex only lists forms whose types differ from the normal one, so the types tell them apart.
    const sameTypes = ({ t: types }) => types.length === boss.types.length && types.every((type) => boss.types.includes(type));
    local.form = local.boss?.forms?.find(sameTypes)?.f ?? '';
    local.raidId = boss.id;
    setTypes([...boss.types]);
  }

  /** Downloads the current raids when this screen opens and the last copy is old. */
  async function refreshBosses() {
    if (now.loading || Date.now() < now.nextCheck) return;
    now.loading = true;
    try {
      const list = await fetchRaidList();
      const bosses = parseRaidList(list, ctx.pokedex);
      if (!bosses.length) throw new Error('empty raid list');
      Object.assign(now, { bosses, savedAt: Date.now(), nextCheck: Date.now() + REFRESH_MS });
      saveRaidList(list, now.savedAt);
    } catch {
      now.nextCheck = Date.now() + RETRY_MS; // no internet or the source changed: keep the last copy
    }
    now.loading = false;
    if (document.querySelector('.raid-grid')) ctx.renderSoon();
  }

  // People leave the app open on this screen while they play.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && document.querySelector('.raid-grid')) refreshBosses();
  });

  function renderCurrentBosses(uiLang) {
    const visible = now.bosses.filter(({ tier }) => now.showAll || !LOW_TIER.test(tier));
    const hidden = now.bosses.length - visible.length;
    const tiers = [...new Set(visible.map(({ tier }) => tier))];
    const link = (name, url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`;
    const updated = new Date(now.savedAt).toLocaleString(uiLang === 'pt' ? 'pt-BR' : uiLang, { dateStyle: 'short', timeStyle: 'short' });
    return `
      <section class="smart-card raid-now" aria-label="${esc(t(uiLang, 'raids.nowTitle'))}">
        <h3>${esc(t(uiLang, 'raids.nowTitle'))}</h3>
        ${
          now.bosses.length
            ? `${tiers
                .map(
                  (tier) => `<div class="raid-tier">
                    <span class="raid-tier-name">${tier === 'mega' ? esc(t(uiLang, 'raids.forms.mega')) : /^\d$/.test(tier) ? `${tier}★` : esc(tier)}</span>
                    <div class="chip-grid">${visible
                      .filter((boss) => boss.tier === tier)
                      .map(
                        (boss) =>
                          `<button type="button" class="filter-chip ${local.raidId === boss.id ? 'state-inc' : ''}" aria-pressed="${local.raidId === boss.id}" data-action="current-boss" data-boss="${esc(boss.id)}">${boss.types
                            .map((type) => `<span class="type-dot" style="background:${TYPE_COLORS[type]}"></span>`)
                            .join('')}<span>${esc(bossLabel(boss, uiLang, ctx.prefs.searchLang))}</span></button>`
                      )
                      .join('')}</div>
                  </div>`
                )
                .join('')}
              ${
                hidden || now.showAll
                  ? `<div><button type="button" class="btn btn-sm" data-action="toggle-tiers" aria-expanded="${now.showAll}">${esc(
                      t(uiLang, now.showAll ? 'raids.nowLess' : 'raids.nowAll', { n: hidden })
                    )}</button></div>`
                  : ''
              }
              <p class="field-hint">${esc(t(uiLang, 'raids.nowSource'))} ${link('LeekDuck', 'https://leekduck.com/boss/')} via ${link(
                'ScrapedDuck',
                'https://github.com/bigfoott/ScrapedDuck'
              )}. ${esc(t(uiLang, 'raids.nowUpdated', { date: updated }))}</p>`
            : `<p class="field-hint">${esc(t(uiLang, now.loading ? 'raids.nowLoading' : 'raids.nowError'))}</p>`
        }
      </section>`;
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
    refreshBosses();

    container.innerHTML = `
      <div class="section-head">
        <h2 class="section-title">${esc(t(uiLang, 'raids.title'))}</h2>
        <p class="section-sub">${esc(t(uiLang, 'raids.subtitle'))}</p>
      </div>
      ${renderCurrentBosses(uiLang)}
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

        <div class="smart-card" id="raid-result">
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
        if (action === 'current-boss') {
          const boss = now.bosses.find(({ id }) => id === el.dataset.boss);
          if (!boss) return; // a newer list arrived during the tap
          pickCurrentBoss(boss);
          render(container);
          // On a phone the result is below the types of the boss, out of sight.
          container.querySelector('#raid-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          return;
        }
        if (action === 'toggle-tiers') {
          now.showAll = !now.showAll;
        } else if (action === 'form') {
          local.raidId = '';
          local.form = el.dataset.form;
          setTypes([...(local.boss.forms.find(({ f }) => f === local.form)?.t ?? local.boss.t)]);
        } else if (action === 'boss-type') {
          local.raidId = '';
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
