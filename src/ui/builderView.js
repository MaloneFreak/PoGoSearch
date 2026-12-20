import {
  ENCOUNTER_KEYS,
  EVOLUTION_KEYS,
  FRIEND_KEYS,
  GENDER_KEYS,
  LEAGUE_CAPS,
  REGION_LIST,
  SIZE_KEYS,
  STARS,
  STATUS_GROUPS,
  TYPE_COLORS,
  TYPE_LIST,
  WILD_EXCLUSIONS,
} from '../data/keywords.js';
import { t } from '../data/i18n.js';
import { compressDexIds, getSpeciesIndex, normalizeText } from '../core/queryEngine.js';
import { icon } from './icons.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createBuilderView(ctx) {
  const local = {
    quickFilter: '',
    openCats: new Set(['species', 'ivs', 'cphp', 'types', 'status', 'friends']),
    typeMode: '', // '' | '<' | '>'
    typeJoin: 'or', // 'or' | 'and'
    moveSlot: '', // '' | '1' | '2' | '3'
    speciesQuery: '',
    speciesFamily: false,
    speciesExclude: false,
    tagWithHash: true,
    acOpen: false,
    // Values typed into inputs that are not in the query yet, keyed by input id.
    // Restored after every render so a re-render never wipes what the user typed.
    drafts: {},
  };

  function getSingleKeywordState(key) {
    const clauses = ctx.query.clauses;
    for (const c of clauses) {
      if (c.terms.length === 1 && c.terms[0].kind === 'keyword' && c.terms[0].key === key) {
        return c.terms[0].negated ? 'exc' : 'inc';
      }
    }
    return '';
  }

  function toggleKeyword(key) {
    ctx.pushUndo();
    const clauses = ctx.query.clauses;
    const idx = clauses.findIndex(
      (c) => c.terms.length === 1 && c.terms[0].kind === 'keyword' && c.terms[0].key === key
    );
    if (idx === -1) {
      clauses.push({ terms: [{ kind: 'keyword', key, negated: false }] });
    } else if (!clauses[idx].terms[0].negated) {
      clauses[idx].terms[0].negated = true;
    } else {
      clauses.splice(idx, 1);
    }
    ctx.onQueryChange();
  }

  function getStarState(star) {
    const starClause = ctx.query.clauses.find(
      (c) => c.terms.length > 0 && c.terms.every((tm) => tm.kind === 'star' && !tm.negated)
    );
    if (starClause && starClause.terms.some((tm) => tm.value === star)) return 'inc';
    const exc = ctx.query.clauses.find(
      (c) => c.terms.length === 1 && c.terms[0].kind === 'star' && c.terms[0].value === star && c.terms[0].negated
    );
    return exc ? 'exc' : '';
  }

  function toggleStar(star) {
    ctx.pushUndo();
    const clauses = ctx.query.clauses;
    const excIdx = clauses.findIndex(
      (c) => c.terms.length === 1 && c.terms[0].kind === 'star' && c.terms[0].value === star && c.terms[0].negated
    );
    const groupIdx = clauses.findIndex(
      (c) => c.terms.length > 0 && c.terms.every((tm) => tm.kind === 'star' && !tm.negated)
    );
    if (excIdx !== -1) {
      clauses.splice(excIdx, 1);
    } else if (groupIdx !== -1 && clauses[groupIdx].terms.some((tm) => tm.value === star)) {
      clauses[groupIdx].terms = clauses[groupIdx].terms.filter((tm) => tm.value !== star);
      if (!clauses[groupIdx].terms.length) clauses.splice(groupIdx, 1);
      clauses.push({ terms: [{ kind: 'star', value: star, negated: true }] });
    } else if (groupIdx !== -1) {
      clauses[groupIdx].terms.push({ kind: 'star', value: star, negated: false });
    } else {
      clauses.push({ terms: [{ kind: 'star', value: star, negated: false }] });
    }
    ctx.onQueryChange();
  }

  function getRegionState(reg) {
    const group = ctx.query.clauses.find(
      (c) => c.terms.length > 0 && c.terms.every((tm) => tm.kind === 'keyword' && REGION_LIST.includes(tm.key) && !tm.negated)
    );
    if (group && group.terms.some((tm) => tm.key === reg)) return 'inc';
    const exc = ctx.query.clauses.find(
      (c) => c.terms.length === 1 && c.terms[0].kind === 'keyword' && c.terms[0].key === reg && c.terms[0].negated
    );
    return exc ? 'exc' : '';
  }

  function toggleRegion(reg) {
    ctx.pushUndo();
    const clauses = ctx.query.clauses;
    const excIdx = clauses.findIndex(
      (c) => c.terms.length === 1 && c.terms[0].kind === 'keyword' && c.terms[0].key === reg && c.terms[0].negated
    );
    const groupIdx = clauses.findIndex(
      (c) => c.terms.length > 0 && c.terms.every((tm) => tm.kind === 'keyword' && REGION_LIST.includes(tm.key) && !tm.negated)
    );
    if (excIdx !== -1) {
      clauses.splice(excIdx, 1);
    } else if (groupIdx !== -1 && clauses[groupIdx].terms.some((tm) => tm.key === reg)) {
      clauses[groupIdx].terms = clauses[groupIdx].terms.filter((tm) => tm.key !== reg);
      if (!clauses[groupIdx].terms.length) clauses.splice(groupIdx, 1);
      clauses.push({ terms: [{ kind: 'keyword', key: reg, negated: true }] });
    } else if (groupIdx !== -1) {
      clauses[groupIdx].terms.push({ kind: 'keyword', key: reg, negated: false });
    } else {
      clauses.push({ terms: [{ kind: 'keyword', key: reg, negated: false }] });
    }
    ctx.onQueryChange();
  }

  function getTypeState(typeKey) {
    const prefix = local.typeMode;
    const exc = ctx.query.clauses.find(
      (c) =>
        c.terms.length === 1 &&
        c.terms[0].kind === 'type' &&
        c.terms[0].key === typeKey &&
        (c.terms[0].prefix || '') === prefix &&
        c.terms[0].negated
    );
    if (exc) return 'exc';
    const inc = ctx.query.clauses.find((c) =>
      c.terms.some(
        (tm) =>
          tm.kind === 'type' &&
          tm.key === typeKey &&
          (tm.prefix || '') === prefix &&
          !tm.negated
      )
    );
    return inc ? 'inc' : '';
  }

  function toggleType(typeKey) {
    ctx.pushUndo();
    const prefix = local.typeMode;
    const clauses = ctx.query.clauses;
    const excIdx = clauses.findIndex(
      (c) =>
        c.terms.length === 1 &&
        c.terms[0].kind === 'type' &&
        c.terms[0].key === typeKey &&
        (c.terms[0].prefix || '') === prefix &&
        c.terms[0].negated
    );
    if (excIdx !== -1) {
      clauses.splice(excIdx, 1);
      ctx.onQueryChange();
      return;
    }

    // Check if currently included
    const incClauseIdx = clauses.findIndex((c) =>
      c.terms.some(
        (tm) => tm.kind === 'type' && tm.key === typeKey && (tm.prefix || '') === prefix && !tm.negated
      )
    );
    if (incClauseIdx !== -1) {
      clauses[incClauseIdx].terms = clauses[incClauseIdx].terms.filter(
        (tm) => !(tm.kind === 'type' && tm.key === typeKey && (tm.prefix || '') === prefix && !tm.negated)
      );
      if (!clauses[incClauseIdx].terms.length) clauses.splice(incClauseIdx, 1);
      clauses.push({ terms: [{ kind: 'type', key: typeKey, prefix, negated: true }] });
      ctx.onQueryChange();
      return;
    }

    // Add as included
    if (local.typeJoin === 'or') {
      const groupIdx = clauses.findIndex(
        (c) =>
          c.terms.length > 0 &&
          c.terms.every((tm) => tm.kind === 'type' && (tm.prefix || '') === prefix && !tm.negated)
      );
      if (groupIdx !== -1) {
        clauses[groupIdx].terms.push({ kind: 'type', key: typeKey, prefix, negated: false });
      } else {
        clauses.push({ terms: [{ kind: 'type', key: typeKey, prefix, negated: false }] });
      }
    } else {
      clauses.push({ terms: [{ kind: 'type', key: typeKey, prefix, negated: false }] });
    }
    ctx.onQueryChange();
  }

  function upsertRangeClause(rangeKey, min, max, negated = false, { deferRender = false } = {}) {
    ctx.pushUndo();
    const clauses = ctx.query.clauses;
    const idx = clauses.findIndex(
      (c) => c.terms.length === 1 && c.terms[0].kind === 'range' && c.terms[0].key === rangeKey && Boolean(c.terms[0].negated) === Boolean(negated)
    );
    const hasMin = min !== '' && min !== null && !Number.isNaN(Number(min));
    const hasMax = max !== '' && max !== null && !Number.isNaN(Number(max));
    const done = deferRender ? ctx.renderSoon : ctx.onQueryChange;
    if (!hasMin && !hasMax) {
      if (idx !== -1) clauses.splice(idx, 1);
      done();
      return;
    }
    const term = {
      kind: 'range',
      key: rangeKey,
      min: hasMin ? Number(min) : null,
      max: hasMax ? Number(max) : null,
      negated,
    };
    if (idx !== -1) clauses[idx].terms = [term];
    else clauses.push({ terms: [term] });
    done();
  }

  // Applies the values of a min/max input pair to the query. Does nothing when the
  // values already match the query, so blur + Apply click do not add two undo steps.
  function commitRangeInputs(rangeKey, minId, maxId, minVal, maxVal, opts) {
    for (const id of [minId, maxId]) if (id) delete local.drafts[id];
    const cur = getRangeValues(rangeKey);
    if (String(cur.min) === String(minVal ?? '').trim() && String(cur.max) === String(maxVal ?? '').trim()) return;
    upsertRangeClause(rangeKey, minVal, maxVal, false, opts);
  }

  function getRangeValues(rangeKey, negated = false) {
    const c = ctx.query.clauses.find(
      (cl) =>
        cl.terms.length === 1 &&
        cl.terms[0].kind === 'range' &&
        cl.terms[0].key === rangeKey &&
        Boolean(cl.terms[0].negated) === Boolean(negated)
    );
    if (!c) return { min: '', max: '' };
    return {
      min: c.terms[0].min ?? '',
      max: c.terms[0].max ?? '',
    };
  }

  function getIvRange(statKey) {
    const c = ctx.query.clauses.find(
      (cl) => cl.terms.length === 1 && cl.terms[0].kind === 'iv' && cl.terms[0].key === statKey && !cl.terms[0].negated
    );
    if (!c) return { min: null, max: null };
    return { min: c.terms[0].min, max: c.terms[0].max };
  }

  function toggleIvValue(statKey, val) {
    ctx.pushUndo();
    const cur = getIvRange(statKey);
    let nextMin = val;
    let nextMax = val;
    if (cur.min === val && cur.max === val) {
      nextMin = null;
      nextMax = null;
    } else if (cur.min !== null && cur.max !== null) {
      if (val >= cur.min && val <= cur.max) {
        if (val === cur.min) nextMin = cur.min + 1;
        else if (val === cur.max) nextMax = cur.max - 1;
        else {
          nextMin = val;
          nextMax = val;
        }
      } else {
        nextMin = Math.min(cur.min, val);
        nextMax = Math.max(cur.max, val);
      }
    }
    const clauses = ctx.query.clauses;
    const idx = clauses.findIndex(
      (cl) => cl.terms.length === 1 && cl.terms[0].kind === 'iv' && cl.terms[0].key === statKey && !cl.terms[0].negated
    );
    if (nextMin === null || nextMax === null || nextMin > nextMax) {
      if (idx !== -1) clauses.splice(idx, 1);
    } else {
      const term = { kind: 'iv', key: statKey, min: nextMin, max: nextMax, negated: false };
      if (idx !== -1) clauses[idx].terms = [term];
      else clauses.push({ terms: [term] });
    }
    ctx.onQueryChange();
  }

  function addSpeciesTerm(name, family, negated) {
    if (!name) return;
    ctx.pushUndo();
    const clauses = ctx.query.clauses;
    if (negated) {
      clauses.push({ terms: [{ kind: 'species', value: name, family, negated: true }] });
    } else {
      const spGroup = clauses.findIndex(
        (c) => c.terms.length > 0 && c.terms.every((tm) => tm.kind === 'species' && !tm.negated)
      );
      if (spGroup !== -1) {
        clauses[spGroup].terms.push({ kind: 'species', value: name, family, negated: false });
      } else {
        clauses.push({ terms: [{ kind: 'species', value: name, family, negated: false }] });
      }
    }
    local.speciesQuery = '';
    local.acOpen = false;
    ctx.onQueryChange();
  }

  function chipAriaPressed(state) {
    if (state === 'inc') return 'true';
    if (state === 'exc') return 'mixed';
    return 'false';
  }

  function chipStateSr(state, uiLang) {
    if (state === 'inc') return `<span class="sr-only"> (${esc(t(uiLang, 'builder.include'))})</span>`;
    if (state === 'exc') return `<span class="sr-only"> (${esc(t(uiLang, 'builder.exclude'))})</span>`;
    return '';
  }

  function getMoveTypeState(typeKey) {
    const slot = local.moveSlot || '';
    for (const c of ctx.query.clauses) {
      if (
        c.terms.length === 1 &&
        c.terms[0].kind === 'move' &&
        c.terms[0].moveType === typeKey &&
        (c.terms[0].slot || '') === slot
      ) {
        return c.terms[0].negated ? 'exc' : 'inc';
      }
    }
    return '';
  }

  function toggleMoveType(typeKey) {
    ctx.pushUndo();
    const slot = local.moveSlot || '';
    const clauses = ctx.query.clauses;
    const idx = clauses.findIndex(
      (c) =>
        c.terms.length === 1 &&
        c.terms[0].kind === 'move' &&
        c.terms[0].moveType === typeKey &&
        (c.terms[0].slot || '') === slot
    );
    if (idx === -1) {
      clauses.push({ terms: [{ kind: 'move', slot, moveType: typeKey, value: typeKey, negated: false }] });
    } else if (!clauses[idx].terms[0].negated) {
      clauses[idx].terms[0].negated = true;
    } else {
      clauses.splice(idx, 1);
    }
    ctx.onQueryChange();
  }

  function filterMatches(uiLang, catId, extraWords = []) {
    const q = normalizeText(local.quickFilter);
    if (!q) return true;
    const title = normalizeText(t(uiLang, `builder.categories.${catId}`));
    if (title.includes(q)) return true;
    return extraWords.some((w) => normalizeText(w).includes(q));
  }

  function renderKeywordChips(keys, uiLang) {
    return `<div class="chip-grid">${keys
      .map((key) => {
        const st = getSingleKeywordState(key);
        const cls = st === 'inc' ? 'state-inc' : st === 'exc' ? 'state-exc' : '';
        const badge = st === 'inc' ? icon('check', 13) : st === 'exc' ? '<span class="chip-bang" aria-hidden="true">!</span>' : '';
        return `<button type="button" class="filter-chip ${cls}" aria-pressed="${chipAriaPressed(st)}" data-action="kw" data-key="${key}">${badge}<span>${esc(
          t(uiLang, `keywords.${key}`)
        )}</span>${chipStateSr(st, uiLang)}</button>`;
      })
      .join('')}</div>`;
  }

  function countTermsInCategory(catId) {
    const clauses = ctx.query.clauses;
    let count = 0;
    for (const c of clauses) {
      for (const tm of c.terms) {
        if (catId === 'species' && (tm.kind === 'species' || tm.kind === 'dex')) count++;
        else if (catId === 'ivs' && (tm.kind === 'star' || tm.kind === 'iv')) count++;
        else if (catId === 'cphp' && tm.kind === 'range' && (tm.key === 'cp' || tm.key === 'hp')) count++;
        else if (catId === 'types' && tm.kind === 'type') count++;
        else if (catId === 'status' && tm.kind === 'keyword' && STATUS_GROUPS.includes(tm.key)) count++;
        else if (catId === 'moves' && (tm.kind === 'move' || (tm.kind === 'keyword' && tm.key === 'adventureeffect'))) count++;
        else if (
          catId === 'max' &&
          ((tm.kind === 'keyword' && (tm.key === 'dynamax' || tm.key === 'gigantamax')) ||
            (tm.kind === 'range' && ['dynamax', 'gigantamax', 'maxmove', 'maxguard', 'maxspirit'].includes(tm.key)))
        )
          count++;
        else if (
          catId === 'evolution' &&
          ((tm.kind === 'keyword' && EVOLUTION_KEYS.includes(tm.key)) || (tm.kind === 'range' && tm.key === 'mega'))
        )
          count++;
        else if (catId === 'encounter' && tm.kind === 'keyword' && ENCOUNTER_KEYS.includes(tm.key)) count++;
        else if (catId === 'regions' && tm.kind === 'keyword' && REGION_LIST.includes(tm.key)) count++;
        else if (
          catId === 'buddy' &&
          tm.kind === 'range' &&
          ['buddy', 'candykm', 'count', 'countcandy', 'countcandyxl'].includes(tm.key)
        )
          count++;
        else if (catId === 'dateDist' && tm.kind === 'range' && ['age', 'year', 'distance'].includes(tm.key)) count++;
        else if (catId === 'sizeGender' && tm.kind === 'keyword' && (GENDER_KEYS.includes(tm.key) || SIZE_KEYS.includes(tm.key)))
          count++;
        else if (catId === 'tags' && tm.kind === 'tag') count++;
        else if (
          catId === 'friends' &&
          ((tm.kind === 'keyword' && FRIEND_KEYS.includes(tm.key)) || (tm.kind === 'range' && tm.key === 'friendlevel'))
        )
          count++;
      }
    }
    return count;
  }

  function renderCategoryCard(id, uiLang, bodyHtml, { span2 = false } = {}) {
    const isOpen = local.openCats.has(id) || Boolean(local.quickFilter.trim());
    const cnt = countTermsInCategory(id);
    return `<section class="cat-card ${isOpen ? 'open' : ''} ${span2 ? 'span-2' : ''}" id="cat-${id}">
      <button type="button" class="cat-head" aria-expanded="${isOpen ? 'true' : 'false'}" data-action="toggle-cat" data-cat="${id}">
        <span class="cat-head-left">
          <span>${esc(t(uiLang, `builder.categories.${id}`))}</span>
          ${cnt ? `<span class="cat-count">${cnt}</span>` : ''}
        </span>
        ${icon('chevronDown', 18, 'cat-chev')}
      </button>
      <div class="cat-body">${bodyHtml}</div>
    </section>`;
  }

  function getAutocompleteMatches(q) {
    const norm = normalizeText(q);
    if (!norm) return [];
    const results = [];
    for (const { sp, en, de } of getSpeciesIndex(ctx.pokedex).entries) {
      const idStr = String(sp.id);
      if (idStr === norm || en.includes(norm) || de.includes(norm)) {
        results.push(sp);
        if (results.length >= 10) break;
      }
    }
    return results;
  }

  function renderFriendsMode(uiLang) {
    const fl = getRangeValues('friendlevel');
    const body = `
      <p class="field-hint">${esc(t(uiLang, 'builder.friends.info'))}</p>
      ${renderKeywordChips(FRIEND_KEYS, uiLang)}
      <div>
        <span class="field-label">${esc(t(uiLang, 'builder.friends.levelLabel'))}</span>
        <div class="range-pair">
          <input class="input" type="number" min="0" max="5" id="fl-min" placeholder="${esc(t(uiLang, 'builder.min'))}" value="${esc(fl.min)}" />
          <span class="range-dash">–</span>
          <input class="input" type="number" min="0" max="5" id="fl-max" placeholder="${esc(t(uiLang, 'builder.max'))}" value="${esc(fl.max)}" />
          <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="friendlevel" data-min="fl-min" data-max="fl-max">${esc(t(uiLang, 'builder.apply'))}</button>
        </div>
        <p class="field-hint">${esc(t(uiLang, 'builder.friends.levelHint'))}</p>
      </div>
    `;
    return `<div class="cat-grid">${renderCategoryCard('friends', uiLang, body, { span2: true })}</div>`;
  }

  function renderStorageMode(uiLang) {
    const cp = getRangeValues('cp');
    const hp = getRangeValues('hp');
    const buddy = getRangeValues('buddy');
    const candykm = getRangeValues('candykm');
    const count = getRangeValues('count');
    const countCandy = getRangeValues('countcandy');
    const countCandyXl = getRangeValues('countcandyxl');
    const age = getRangeValues('age');
    const year = getRangeValues('year');
    const dist = getRangeValues('distance');
    const mega = getRangeValues('mega');
    const dmax = getRangeValues('dynamax');
    const gmax = getRangeValues('gigantamax');

    const cats = [];

    // 1. Species & Dex
    if (filterMatches(uiLang, 'species', ['pokemon', 'dex', 'pokedex', 'family', 'familia', 'familie'])) {
      const acMatches = local.acOpen ? getAutocompleteMatches(local.speciesQuery) : [];
      const body = `
        <div>
          <label class="field-label" for="sp-input">${esc(t(uiLang, 'builder.species.searchLabel'))}</label>
          <div class="row-inline">
            <div class="autocomplete-wrap">
              <input id="sp-input" class="input" type="text" autocomplete="off" placeholder="${esc(
                t(uiLang, 'builder.species.searchPlaceholder')
              )}" value="${esc(local.speciesQuery)}" />
              <div class="ac-list" id="ac-list" ${acMatches.length ? '' : 'hidden'}>
                ${acMatches
                  .map((sp) => {
                    const display = uiLang === 'de' ? `${sp.de} (${sp.en})` : sp.en !== sp.de ? `${sp.en} · ${sp.de}` : sp.en;
                    return `<button type="button" class="ac-item" data-action="pick-species" data-name="${esc(sp.en)}">
                      <span>${esc(display)}</span>
                      <span class="ac-meta">#${sp.id}</span>
                    </button>`;
                  })
                  .join('')}
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-action="add-species">${icon('plus', 15)}<span>${esc(
              t(uiLang, 'builder.species.addSpecies')
            )}</span></button>
          </div>
          <div class="row-inline" style="margin-top:8px;">
            <label class="toggle-check"><input type="checkbox" id="sp-fam" ${local.speciesFamily ? 'checked' : ''} /> ${esc(
              t(uiLang, 'builder.species.familyToggle')
            )}</label>
            <label class="toggle-check"><input type="checkbox" id="sp-exc" ${local.speciesExclude ? 'checked' : ''} /> ${esc(
              t(uiLang, 'builder.species.excludeToggle')
            )}</label>
          </div>
          <p class="field-hint">${esc(t(uiLang, 'builder.species.multiHint'))}</p>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.species.dexRangeLabel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="1" max="1025" id="dex-min" placeholder="${esc(t(uiLang, 'builder.min'))}" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="1" max="1025" id="dex-max" placeholder="${esc(t(uiLang, 'builder.max'))}" />
            <button type="button" class="btn btn-sm" data-action="add-dex-range">${esc(t(uiLang, 'builder.species.addRange'))}</button>
          </div>
          <p class="field-hint">${esc(t(uiLang, 'builder.species.dexHint'))}</p>
        </div>
      `;
      cats.push({ id: 'species', html: renderCategoryCard('species', uiLang, body) });
    }

    // 2. Appraisal & IVs
    if (filterMatches(uiLang, 'ivs', ['iv', 'star', 'estrela', 'stern', 'hundo', 'nundo', 'pvp', 'attack', 'ataque', 'angriff', 'defense', 'defesa', '4*', '3*'])) {
      const ivRows = ['attack', 'defense', 'ivhp']
        .map((statKey) => {
          const cur = getIvRange(statKey);
          const statLabel = t(uiLang, `builder.ivs.${statKey}`);
          const btns = [0, 1, 2, 3, 4]
            .map((v) => {
              const active = cur.min !== null && cur.max !== null && v >= cur.min && v <= cur.max;
              return `<button type="button" class="iv-btn ${active ? 'active' : ''}" aria-pressed="${active ? 'true' : 'false'}" aria-label="${esc(statLabel)} ${v}" data-action="iv" data-stat="${statKey}" data-val="${v}">${v}</button>`;
            })
            .join('');
          return `<div class="iv-row"><span class="iv-stat-name">${esc(statLabel)}</span>${btns}</div>`;
        })
        .join('');
      const body = `
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.ivs.starsLabel'))}</span>
          <div class="chip-grid">
            ${STARS.map((s) => {
              const st = getStarState(s);
              const cls = st === 'inc' ? 'state-inc' : st === 'exc' ? 'state-exc' : '';
              const badge = st === 'inc' ? icon('check', 13) : st === 'exc' ? '<span class="chip-bang" aria-hidden="true">!</span>' : '';
              return `<button type="button" class="filter-chip ${cls}" aria-pressed="${chipAriaPressed(st)}" data-action="star" data-star="${s}">${badge}<span>${s}</span>${chipStateSr(st, uiLang)}</button>`;
            }).join('')}
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.ivs.statsLabel'))}</span>
          <div style="display:flex;flex-direction:column;gap:6px;">${ivRows}</div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.ivs.presetsLabel'))}</span>
          <div class="chip-grid">
            <button type="button" class="btn btn-sm" data-action="iv-preset" data-preset="pvp">${esc(t(uiLang, 'builder.ivs.pvpShortcut'))}</button>
            <button type="button" class="btn btn-sm" data-action="iv-preset" data-preset="nundo">${esc(t(uiLang, 'builder.ivs.nundoShortcut'))}</button>
            <button type="button" class="btn btn-sm" data-action="iv-preset" data-preset="hundo">${esc(t(uiLang, 'builder.ivs.hundoShortcut'))}</button>
          </div>
        </div>
      `;
      cats.push({ id: 'ivs', html: renderCategoryCard('ivs', uiLang, body) });
    }

    // 3. CP & HP
    if (filterMatches(uiLang, 'cphp', ['cp', 'pc', 'wp', 'hp', 'ps', 'kp', 'liga', 'league', '1500', '2500'])) {
      const body = `
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.cphp.cpLabel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="10" id="cp-min" placeholder="${esc(t(uiLang, 'builder.min'))}" value="${esc(cp.min)}" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="10" id="cp-max" placeholder="${esc(t(uiLang, 'builder.max'))}" value="${esc(cp.max)}" />
            <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="cp" data-min="cp-min" data-max="cp-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.cphp.leagueCaps'))}</span>
          <div class="chip-grid">
            ${LEAGUE_CAPS.map(
              (cap) => `<button type="button" class="btn btn-sm" data-action="league-cap" data-min="${cap.min ?? ''}" data-max="${cap.max ?? ''}">${esc(
                t(uiLang, `builder.cphp.${cap.id}`)
              )} (${cap.label})</button>`
            ).join('')}
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.cphp.hpLabel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="10" id="hp-min" placeholder="${esc(t(uiLang, 'builder.min'))}" value="${esc(hp.min)}" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="10" id="hp-max" placeholder="${esc(t(uiLang, 'builder.max'))}" value="${esc(hp.max)}" />
            <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="hp" data-min="hp-min" data-max="hp-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
        </div>
      `;
      cats.push({ id: 'cphp', html: renderCategoryCard('cphp', uiLang, body) });
    }

    // 4. Types & Effectiveness
    if (filterMatches(uiLang, 'types', ['tipo', 'type', 'typ', 'fire', 'fogo', 'feuer', 'water', 'agua', 'wasser', 'dragon', 'fraco', 'weak', 'forte', 'strong'])) {
      const body = `
        <div class="row-inline" style="justify-content:space-between;">
          <div class="seg-pills">
            <button type="button" class="seg-btn ${local.typeMode === '' ? 'active' : ''}" aria-pressed="${local.typeMode === '' ? 'true' : 'false'}" data-action="type-mode" data-val="">${esc(t(uiLang, 'builder.types.modeType'))}</button>
            <button type="button" class="seg-btn ${local.typeMode === '<' ? 'active' : ''}" aria-pressed="${local.typeMode === '<' ? 'true' : 'false'}" data-action="type-mode" data-val="<">${esc(t(uiLang, 'builder.types.modeWeak'))}</button>
            <button type="button" class="seg-btn ${local.typeMode === '>' ? 'active' : ''}" aria-pressed="${local.typeMode === '>' ? 'true' : 'false'}" data-action="type-mode" data-val=">">${esc(t(uiLang, 'builder.types.modeStrong'))}</button>
          </div>
          <div class="seg-pills">
            <button type="button" class="seg-btn ${local.typeJoin === 'or' ? 'active' : ''}" aria-pressed="${local.typeJoin === 'or' ? 'true' : 'false'}" data-action="type-join" data-val="or">${esc(t(uiLang, 'builder.joinOr'))}</button>
            <button type="button" class="seg-btn ${local.typeJoin === 'and' ? 'active' : ''}" aria-pressed="${local.typeJoin === 'and' ? 'true' : 'false'}" data-action="type-join" data-val="and">${esc(t(uiLang, 'builder.joinAnd'))}</button>
          </div>
        </div>
        <div class="chip-grid">
          ${TYPE_LIST.map((tk) => {
            const st = getTypeState(tk);
            const cls = st === 'inc' ? 'state-inc' : st === 'exc' ? 'state-exc' : '';
            const badge = st === 'exc' ? '<span class="chip-bang" aria-hidden="true">!</span>' : '';
            const pfx = local.typeMode ? esc(local.typeMode) : '';
            return `<button type="button" class="filter-chip ${cls}" aria-pressed="${chipAriaPressed(st)}" data-action="type" data-type="${tk}">
              <span class="type-dot" style="background:${TYPE_COLORS[tk]}"></span>${badge}<span>${pfx}${esc(
                t(uiLang, `types.${tk}`)
              )}</span>${chipStateSr(st, uiLang)}
            </button>`;
          }).join('')}
        </div>
        <p class="field-hint">${esc(t(uiLang, 'builder.types.note'))}</p>
      `;
      cats.push({ id: 'types', html: renderCategoryCard('types', uiLang, body, { span2: true }) });
    }

    // 5. Special Status
    const statusLabels = STATUS_GROUPS.map((k) => t(uiLang, `keywords.${k}`));
    if (filterMatches(uiLang, 'status', [...STATUS_GROUPS, ...statusLabels])) {
      cats.push({
        id: 'status',
        html: renderCategoryCard('status', uiLang, renderKeywordChips(STATUS_GROUPS, uiLang), { span2: true }),
      });
    }

    // 6. Moves & Slots
    if (filterMatches(uiLang, 'moves', ['ataque', 'move', 'attacke', '@special', 'especial', 'spezial', 'clima', 'weather', 'wetter', 'aventura', 'adventure'])) {
      const advState = getSingleKeywordState('adventureeffect');
      const advCls = advState === 'inc' ? 'state-inc' : advState === 'exc' ? 'state-exc' : '';
      const advBadge = advState === 'inc' ? icon('check', 13) : advState === 'exc' ? '<span class="chip-bang" aria-hidden="true">!</span>' : '';
      const body = `
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.moves.slotLabel'))}</span>
          <div class="seg-pills">
            <button type="button" class="seg-btn ${local.moveSlot === '' ? 'active' : ''}" aria-pressed="${local.moveSlot === '' ? 'true' : 'false'}" data-action="move-slot" data-val="">${esc(t(uiLang, 'builder.moves.slotAny'))}</button>
            <button type="button" class="seg-btn ${local.moveSlot === '1' ? 'active' : ''}" aria-pressed="${local.moveSlot === '1' ? 'true' : 'false'}" data-action="move-slot" data-val="1">${esc(t(uiLang, 'builder.moves.slot1'))}</button>
            <button type="button" class="seg-btn ${local.moveSlot === '2' ? 'active' : ''}" aria-pressed="${local.moveSlot === '2' ? 'true' : 'false'}" data-action="move-slot" data-val="2">${esc(t(uiLang, 'builder.moves.slot2'))}</button>
            <button type="button" class="seg-btn ${local.moveSlot === '3' ? 'active' : ''}" aria-pressed="${local.moveSlot === '3' ? 'true' : 'false'}" data-action="move-slot" data-val="3">${esc(t(uiLang, 'builder.moves.slot3'))}</button>
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.moves.typeLabel'))}</span>
          <div class="chip-grid">
            ${TYPE_LIST.map((tk) => {
              const st = getMoveTypeState(tk);
              const cls = st === 'inc' ? 'state-inc' : st === 'exc' ? 'state-exc' : '';
              const badge = st === 'exc' ? '<span class="chip-bang" aria-hidden="true">!</span>' : '';
              return `<button type="button" class="filter-chip ${cls}" aria-pressed="${chipAriaPressed(st)}" data-action="add-move-type" data-type="${tk}">
              <span class="type-dot" style="background:${TYPE_COLORS[tk]}"></span>${badge}<span>@${local.moveSlot}${esc(t(uiLang, `types.${tk}`))}</span>${chipStateSr(st, uiLang)}
            </button>`;
            }).join('')}
          </div>
        </div>
        <div>
          <label class="field-label" for="move-custom">${esc(t(uiLang, 'builder.moves.customLabel'))}</label>
          <div class="row-inline">
            <input id="move-custom" class="input" style="flex:1;min-width:180px;" placeholder="${esc(
              t(uiLang, 'builder.moves.customPlaceholder')
            )}" />
            <button type="button" class="btn btn-primary btn-sm" data-action="add-move-custom">${esc(t(uiLang, 'builder.add'))}</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="add-move-custom" data-neg="1">! ${esc(t(uiLang, 'builder.exclude'))}</button>
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.moves.flagsLabel'))}</span>
          <div class="chip-grid">
            <button type="button" class="btn btn-sm" data-action="add-move-flag" data-flag="special">${esc(t(uiLang, 'builder.moves.special'))}</button>
            <button type="button" class="btn btn-sm" data-action="add-move-flag" data-flag="weather">${esc(t(uiLang, 'builder.moves.weather'))}</button>
            <button type="button" class="btn btn-sm" data-action="add-move-second" data-neg="1">${esc(t(uiLang, 'builder.moves.hasSecond'))}</button>
            <button type="button" class="btn btn-sm" data-action="add-move-second" data-neg="0">${esc(t(uiLang, 'builder.moves.noSecond'))}</button>
            <button type="button" class="filter-chip ${advCls}" aria-pressed="${chipAriaPressed(advState)}" data-action="kw" data-key="adventureeffect">${advBadge}<span>${esc(t(uiLang, 'builder.moves.adventureEffect'))}</span>${chipStateSr(advState, uiLang)}</button>
          </div>
        </div>
      `;
      cats.push({ id: 'moves', html: renderCategoryCard('moves', uiLang, body, { span2: true }) });
    }

    // 7. Dynamax / Gigantamax & Max Moves
    if (filterMatches(uiLang, 'max', ['dynamax', 'dinamax', 'gigamax', 'gigadynamax', 'maxmove', 'maxguard', 'maxspirit', 'dyna'])) {
      const mm = getRangeValues('maxmove');
      const mg = getRangeValues('maxguard');
      const ms = getRangeValues('maxspirit');
      const body = `
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.maxMoves.formsLabel'))}</span>
          ${renderKeywordChips(['dynamax', 'gigantamax'], uiLang)}
          <div class="row-inline" style="margin-top:8px;">
            <span class="field-hint" style="margin:0;min-width:85px;">${esc(t(uiLang, 'builder.maxMoves.dynamax'))} (1–3)</span>
            <input class="input" style="width:74px;" type="number" min="1" max="3" id="dmax-min" value="${esc(dmax.min)}" placeholder="1" />
            <span class="range-dash">–</span>
            <input class="input" style="width:74px;" type="number" min="1" max="3" id="dmax-max" value="${esc(dmax.max)}" placeholder="3" />
            <button type="button" class="btn btn-sm" data-action="apply-range" data-range="dynamax" data-min="dmax-min" data-max="dmax-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
          <div class="row-inline" style="margin-top:6px;">
            <span class="field-hint" style="margin:0;min-width:85px;">${esc(t(uiLang, 'builder.maxMoves.gigantamax'))} (1–3)</span>
            <input class="input" style="width:74px;" type="number" min="1" max="3" id="gmax-min" value="${esc(gmax.min)}" placeholder="1" />
            <span class="range-dash">–</span>
            <input class="input" style="width:74px;" type="number" min="1" max="3" id="gmax-max" value="${esc(gmax.max)}" placeholder="3" />
            <button type="button" class="btn btn-sm" data-action="apply-range" data-range="gigantamax" data-min="gmax-min" data-max="gmax-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.maxMoves.movesLabel'))}</span>
          ${[
            ['maxmove', mm],
            ['maxguard', mg],
            ['maxspirit', ms],
          ]
            .map(
              ([k, val]) => `<div class="row-inline" style="margin-top:6px;">
                <span class="field-hint" style="margin:0;min-width:110px;font-weight:600;">${esc(t(uiLang, `builder.maxMoves.${k}`))}</span>
                <input class="input" style="width:66px;" type="number" min="1" max="3" id="${k}-min" value="${esc(val.min)}" placeholder="1" />
                <span class="range-dash">–</span>
                <input class="input" style="width:66px;" type="number" min="1" max="3" id="${k}-max" value="${esc(val.max)}" placeholder="3" />
                <button type="button" class="btn btn-sm" data-action="apply-range" data-range="${k}" data-min="${k}-min" data-max="${k}-max">${esc(t(uiLang, 'builder.apply'))}</button>
                <button type="button" class="btn btn-sm" data-action="max-locked" data-range="${k}">${esc(t(uiLang, 'builder.maxMoves.lockedHint'))}</button>
              </div>`
            )
            .join('')}
        </div>
      `;
      cats.push({ id: 'max', html: renderCategoryCard('max', uiLang, body, { span2: true }) });
    }

    // 8. Evolution & Mega
    if (filterMatches(uiLang, 'evolution', ['evoluir', 'evolve', 'entwickeln', 'mega', 'item', 'fusion', 'fusao', 'troca'])) {
      const body = `
        ${renderKeywordChips(EVOLUTION_KEYS, uiLang)}
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.evolution.megaLevel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="0" max="4" id="mega-min" value="${esc(mega.min)}" placeholder="0" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="0" max="4" id="mega-max" value="${esc(mega.max)}" placeholder="4" />
            <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="mega" data-min="mega-min" data-max="mega-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
          <p class="field-hint">${esc(t(uiLang, 'builder.evolution.megaHint'))}</p>
        </div>
      `;
      cats.push({ id: 'evolution', html: renderCategoryCard('evolution', uiLang, body) });
    }

    // 9. Encounter / Origin
    if (filterMatches(uiLang, 'encounter', ['reide', 'raid', 'egg', 'chocado', 'hatched', 'pesquisa', 'rocket', 'gbl', 'lbg', 'troca', 'wild', 'natureza', 'wildnis'])) {
      const body = `
        ${renderKeywordChips(ENCOUNTER_KEYS, uiLang)}
        <div>
          <button type="button" class="btn btn-sm" data-action="wild-macro">${icon('compass', 14)}<span>${esc(t(uiLang, 'builder.wildBtn'))}</span></button>
          <p class="field-hint">${esc(t(uiLang, 'builder.wildHint'))}</p>
        </div>
      `;
      cats.push({ id: 'encounter', html: renderCategoryCard('encounter', uiLang, body) });
    }

    // 10. Regions
    if (filterMatches(uiLang, 'regions', [...REGION_LIST, 'einall', 'regiao', 'region'])) {
      const body = `<div class="chip-grid">${REGION_LIST.map((r) => {
        const st = getRegionState(r);
        const cls = st === 'inc' ? 'state-inc' : st === 'exc' ? 'state-exc' : '';
        const badge = st === 'inc' ? icon('check', 13) : st === 'exc' ? '<span class="chip-bang" aria-hidden="true">!</span>' : '';
        return `<button type="button" class="filter-chip ${cls}" aria-pressed="${chipAriaPressed(st)}" data-action="region" data-region="${r}">${badge}<span>${esc(
          t(uiLang, `regions.${r}`)
        )}</span>${chipStateSr(st, uiLang)}</button>`;
      }).join('')}</div>`;
      cats.push({ id: 'regions', html: renderCategoryCard('regions', uiLang, body) });
    }

    // 11. Buddy, Candy & Count
    if (filterMatches(uiLang, 'buddy', ['buddy', 'companheiro', 'kumpel', 'doce', 'candy', 'bonbon', 'km', 'total', 'count', 'anzahl'])) {
      const body = `
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.buddy.buddyLevel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="0" max="5" id="buddy-min" value="${esc(buddy.min)}" placeholder="0" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="0" max="5" id="buddy-max" value="${esc(buddy.max)}" placeholder="5" />
            <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="buddy" data-min="buddy-min" data-max="buddy-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
          <p class="field-hint">${esc(t(uiLang, 'builder.buddy.buddyHint'))}</p>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.buddy.candyKm'))}</span>
          <div class="chip-grid">
            ${[1, 3, 5, 20]
              .map(
                (km) => `<button type="button" class="btn btn-sm" data-action="candykm-preset" data-km="${km}">${km} km</button>`
              )
              .join('')}
          </div>
          <input type="hidden" id="ckm-min" value="${esc(candykm.min)}" />
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.buddy.countLabel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="1" id="cnt-min" value="${esc(count.min)}" placeholder="2" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="1" id="cnt-max" value="${esc(count.max)}" placeholder="" />
            <button type="button" class="btn btn-sm" data-action="apply-range" data-range="count" data-min="cnt-min" data-max="cnt-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
          <p class="field-hint">${esc(t(uiLang, 'builder.buddy.countHint'))}</p>
        </div>
        <div class="row-inline">
          <div style="flex:1;min-width:140px;">
            <span class="field-label">${esc(t(uiLang, 'builder.buddy.countCandyLabel'))}</span>
            <div class="row-inline">
              <input class="input" style="width:74px;" type="number" min="0" id="cc-min" value="${esc(countCandy.min)}" placeholder="${esc(t(uiLang, 'builder.min'))}" />
              <button type="button" class="btn btn-sm" data-action="apply-range" data-range="countcandy" data-min="cc-min" data-max="">${esc(t(uiLang, 'builder.apply'))}</button>
            </div>
          </div>
          <div style="flex:1;min-width:140px;">
            <span class="field-label">${esc(t(uiLang, 'builder.buddy.countCandyXlLabel'))}</span>
            <div class="row-inline">
              <input class="input" style="width:74px;" type="number" min="0" id="ccxl-min" value="${esc(countCandyXl.min)}" placeholder="${esc(t(uiLang, 'builder.min'))}" />
              <button type="button" class="btn btn-sm" data-action="apply-range" data-range="countcandyxl" data-min="ccxl-min" data-max="">${esc(t(uiLang, 'builder.apply'))}</button>
            </div>
          </div>
        </div>
      `;
      cats.push({ id: 'buddy', html: renderCategoryCard('buddy', uiLang, body) });
    }

    // 12. Age, Year & Distance
    if (filterMatches(uiLang, 'dateDist', ['idade', 'age', 'alter', 'ano', 'year', 'jahr', 'distancia', 'distance', 'entfernung', 'km', '2016'])) {
      const body = `
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.dateDist.ageLabel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="0" id="age-min" value="${esc(age.min)}" placeholder="${esc(t(uiLang, 'builder.min'))}" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="0" id="age-max" value="${esc(age.max)}" placeholder="${esc(t(uiLang, 'builder.max'))}" />
            <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="age" data-min="age-min" data-max="age-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
          <div class="chip-grid" style="margin-top:6px;">
            <button type="button" class="btn btn-sm" data-action="range-preset" data-range="age" data-min="0" data-max="0">${esc(t(uiLang, 'builder.dateDist.ageToday'))}</button>
            <button type="button" class="btn btn-sm" data-action="range-preset" data-range="age" data-min="0" data-max="7">${esc(t(uiLang, 'builder.dateDist.ageWeek'))}</button>
            <button type="button" class="btn btn-sm" data-action="range-preset" data-range="age" data-min="365" data-max="">${esc(t(uiLang, 'builder.dateDist.ageYear'))}</button>
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.dateDist.yearLabel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="2016" max="2030" id="yr-min" value="${esc(year.min)}" placeholder="2016" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="2016" max="2030" id="yr-max" value="${esc(year.max)}" placeholder="2026" />
            <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="year" data-min="yr-min" data-max="yr-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
          <div class="chip-grid" style="margin-top:6px;">
            <button type="button" class="btn btn-sm" data-action="range-preset" data-range="year" data-min="2016" data-max="2019">${esc(t(uiLang, 'builder.dateDist.yearLucky'))}</button>
          </div>
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.dateDist.distLabel'))}</span>
          <div class="range-pair">
            <input class="input" type="number" min="0" id="dist-min" value="${esc(dist.min)}" placeholder="${esc(t(uiLang, 'builder.min'))}" />
            <span class="range-dash">–</span>
            <input class="input" type="number" min="0" id="dist-max" value="${esc(dist.max)}" placeholder="${esc(t(uiLang, 'builder.max'))}" />
            <button type="button" class="btn btn-primary btn-sm" data-action="apply-range" data-range="distance" data-min="dist-min" data-max="dist-max">${esc(t(uiLang, 'builder.apply'))}</button>
          </div>
          <div class="chip-grid" style="margin-top:6px;">
            <button type="button" class="btn btn-sm" data-action="range-preset" data-range="distance" data-min="100" data-max="">${esc(t(uiLang, 'builder.dateDist.dist100'))}</button>
            <button type="button" class="btn btn-sm" data-action="range-preset" data-range="distance" data-min="1000" data-max="">${esc(t(uiLang, 'builder.dateDist.dist1000'))}</button>
          </div>
        </div>
      `;
      cats.push({ id: 'dateDist', html: renderCategoryCard('dateDist', uiLang, body) });
    }

    // 13. Size & Gender
    if (filterMatches(uiLang, 'sizeGender', ['xxs', 'xs', 'xl', 'xxl', 'macho', 'femea', 'male', 'female', 'genero', 'gender', 'tamanho'])) {
      const body = `
        <div>
          <span class="field-label">XXS / XS / XL / XXL</span>
          ${renderKeywordChips(SIZE_KEYS, uiLang)}
        </div>
        <div>
          <span class="field-label">${esc(t(uiLang, 'builder.categories.sizeGender'))}</span>
          ${renderKeywordChips(GENDER_KEYS, uiLang)}
        </div>
      `;
      cats.push({ id: 'sizeGender', html: renderCategoryCard('sizeGender', uiLang, body) });
    }

    // 14. Tags
    if (filterMatches(uiLang, 'tags', ['tag', 'etiqueta', '#'])) {
      const body = `
        <div>
          <label class="field-label" for="tag-input">${esc(t(uiLang, 'builder.tags.customLabel'))}</label>
          <div class="row-inline">
            <input id="tag-input" class="input" style="flex:1;min-width:160px;" placeholder="${esc(t(uiLang, 'builder.tags.customPlaceholder'))}" />
            <button type="button" class="btn btn-primary btn-sm" data-action="add-tag" data-neg="0">${esc(t(uiLang, 'builder.include'))}</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="add-tag" data-neg="1">! ${esc(t(uiLang, 'builder.exclude'))}</button>
          </div>
          <label class="toggle-check" style="margin-top:8px;">
            <input type="checkbox" id="tag-hash" ${local.tagWithHash ? 'checked' : ''} />
            ${esc(t(uiLang, 'builder.tags.withHash'))}
          </label>
        </div>
        <div class="chip-grid">
          <button type="button" class="btn btn-sm" data-action="add-any-tag" data-neg="0">${esc(t(uiLang, 'builder.tags.anyTag'))}</button>
          <button type="button" class="btn btn-sm" data-action="add-any-tag" data-neg="1">${esc(t(uiLang, 'builder.tags.untagged'))}</button>
        </div>
      `;
      cats.push({ id: 'tags', html: renderCategoryCard('tags', uiLang, body) });
    }

    const jumpBar = cats.length
      ? `<div class="cat-jump-bar">${cats
          .map(
            (c) =>
              `<button type="button" class="jump-pill" data-action="jump-cat" data-cat="${c.id}">${esc(
                t(uiLang, `builder.categories.${c.id}`)
              )}</button>`
          )
          .join('')}</div>`
      : '';

    return `
      <div class="builder-toolbar">
        <div class="search-box">
          <span class="ico-left">${icon('search', 16)}</span>
          <input id="builder-qf" class="input" type="search" placeholder="${esc(
            t(uiLang, 'builder.quickFilterPlaceholder')
          )}" value="${esc(local.quickFilter)}" />
        </div>
        <div class="tip-note">${icon('info', 16)}<span>${esc(t(uiLang, 'builder.tipText'))}</span></div>
      </div>
      ${jumpBar}
      <div class="cat-grid">${cats.map((c) => c.html).join('')}</div>
    `;
  }

  function render(container) {
    const uiLang = ctx.prefs.uiLang;
    container.innerHTML =
      ctx.query.mode === 'friends' ? renderFriendsMode(uiLang) : renderStorageMode(uiLang);

    // Keep typed values across renders. The quick filter and species search keep their own state.
    container.querySelectorAll('input.input[id]').forEach((inp) => {
      if (inp.id === 'builder-qf' || inp.id === 'sp-input') return;
      if (local.drafts[inp.id] !== undefined) inp.value = local.drafts[inp.id];
      inp.addEventListener('input', () => {
        local.drafts[inp.id] = inp.value;
      });
    });

    // Range inputs apply themselves when they lose focus or the user presses Enter,
    // so tapping another filter never discards a value that was typed but not applied.
    container.querySelectorAll('[data-action="apply-range"]').forEach((btn) => {
      const { range, min: minId, max: maxId } = btn.dataset;
      for (const id of [minId, maxId]) {
        const inp = id ? container.querySelector(`#${id}`) : null;
        if (!inp) continue;
        inp.addEventListener('change', () => {
          const minVal = minId ? container.querySelector(`#${minId}`)?.value ?? '' : '';
          const maxVal = maxId ? container.querySelector(`#${maxId}`)?.value ?? '' : '';
          commitRangeInputs(range, minId, maxId, minVal, maxVal, { deferRender: true });
        });
      }
    });

    // Quick filter
    const qf = container.querySelector('#builder-qf');
    if (qf) {
      qf.addEventListener('input', (e) => {
        local.quickFilter = e.target.value;
        const pos = e.target.selectionStart;
        render(container);
        const again = container.querySelector('#builder-qf');
        if (again) {
          again.focus();
          again.setSelectionRange(pos, pos);
        }
      });
    }

    // Species autocomplete input
    const spInput = container.querySelector('#sp-input');
    if (spInput) {
      spInput.addEventListener('input', (e) => {
        local.speciesQuery = e.target.value;
        local.acOpen = local.speciesQuery.trim().length > 0;
        const acList = container.querySelector('#ac-list');
        if (acList) {
          const matches = getAutocompleteMatches(local.speciesQuery);
          if (matches.length) {
            acList.hidden = false;
            acList.innerHTML = matches
              .map((sp) => {
                const display = uiLang === 'de' ? `${sp.de} (${sp.en})` : sp.en !== sp.de ? `${sp.en} · ${sp.de}` : sp.en;
                return `<button type="button" class="ac-item" data-action="pick-species" data-name="${esc(sp.en)}">
                  <span>${esc(display)}</span><span class="ac-meta">#${sp.id}</span>
                </button>`;
              })
              .join('');
          } else {
            acList.hidden = true;
          }
        }
      });
      spInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = spInput.value.trim();
          if (val) addSpeciesTerm(val, local.speciesFamily, local.speciesExclude);
        }
      });
    }

    const spFam = container.querySelector('#sp-fam');
    if (spFam) spFam.addEventListener('change', (e) => (local.speciesFamily = e.target.checked));
    const spExc = container.querySelector('#sp-exc');
    if (spExc) spExc.addEventListener('change', (e) => (local.speciesExclude = e.target.checked));
    const tagHash = container.querySelector('#tag-hash');
    if (tagHash) tagHash.addEventListener('change', (e) => (local.tagWithHash = e.target.checked));

    container.querySelectorAll('[data-action]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.dataset.action;
        if (act === 'toggle-cat') {
          const cid = el.dataset.cat;
          if (local.openCats.has(cid)) local.openCats.delete(cid);
          else local.openCats.add(cid);
          render(container);
        } else if (act === 'jump-cat') {
          const cid = el.dataset.cat;
          local.openCats.add(cid);
          render(container);
          const target = container.querySelector(`#cat-${cid}`);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (act === 'kw') {
          toggleKeyword(el.dataset.key);
        } else if (act === 'star') {
          toggleStar(el.dataset.star);
        } else if (act === 'region') {
          toggleRegion(el.dataset.region);
        } else if (act === 'type-mode') {
          local.typeMode = el.dataset.val;
          render(container);
        } else if (act === 'type-join') {
          local.typeJoin = el.dataset.val;
          render(container);
        } else if (act === 'type') {
          toggleType(el.dataset.type);
        } else if (act === 'move-slot') {
          local.moveSlot = el.dataset.val;
          render(container);
        } else if (act === 'add-move-type') {
          toggleMoveType(el.dataset.type);
        } else if (act === 'add-move-flag') {
          ctx.pushUndo();
          ctx.query.clauses.push({
            terms: [{ kind: 'move', slot: local.moveSlot, moveFlag: el.dataset.flag, value: el.dataset.flag }],
          });
          ctx.onQueryChange();
        } else if (act === 'add-move-second') {
          ctx.pushUndo();
          ctx.query.clauses.push({
            terms: [{ kind: 'move', slot: '', value: '3move', negated: el.dataset.neg === '1' }],
          });
          ctx.onQueryChange();
        } else if (act === 'add-move-custom') {
          const inp = container.querySelector('#move-custom');
          const val = inp ? inp.value.trim() : '';
          if (!val) return;
          ctx.pushUndo();
          delete local.drafts['move-custom'];
          ctx.query.clauses.push({
            terms: [{ kind: 'move', slot: local.moveSlot, value: val, negated: el.dataset.neg === '1' }],
          });
          ctx.onQueryChange();
        } else if (act === 'pick-species') {
          addSpeciesTerm(el.dataset.name, local.speciesFamily, local.speciesExclude);
        } else if (act === 'add-species') {
          const inp = container.querySelector('#sp-input');
          const val = inp ? inp.value.trim() : '';
          if (!val) return;
          addSpeciesTerm(val, local.speciesFamily, local.speciesExclude);
        } else if (act === 'add-dex-range') {
          const minV = container.querySelector('#dex-min')?.value;
          const maxV = container.querySelector('#dex-max')?.value;
          if (!minV && !maxV) return;
          ctx.pushUndo();
          delete local.drafts['dex-min'];
          delete local.drafts['dex-max'];
          const ids = [];
          const lo = minV ? Number(minV) : null;
          const hi = maxV ? Number(maxV) : null;
          if (lo && hi) {
            for (let i = Math.min(lo, hi); i <= Math.max(lo, hi); i++) ids.push(i);
            const ranges = compressDexIds(ids);
            ctx.query.clauses.push({
              terms: ranges.map((r) => ({ kind: 'dex', min: r.min, max: r.max })),
            });
          } else {
            ctx.query.clauses.push({
              terms: [{ kind: 'dex', min: lo, max: hi }],
            });
          }
          ctx.onQueryChange();
        } else if (act === 'iv') {
          toggleIvValue(el.dataset.stat, Number(el.dataset.val));
        } else if (act === 'iv-preset') {
          ctx.pushUndo();
          const p = el.dataset.preset;
          if (p === 'pvp') {
            ctx.query.clauses.push(
              { terms: [{ kind: 'iv', key: 'attack', min: 0, max: 1 }] },
              { terms: [{ kind: 'iv', key: 'defense', min: 3, max: 4 }] },
              { terms: [{ kind: 'iv', key: 'ivhp', min: 3, max: 4 }] }
            );
          } else if (p === 'nundo') {
            ctx.query.clauses.push(
              { terms: [{ kind: 'iv', key: 'attack', min: 0, max: 0 }] },
              { terms: [{ kind: 'iv', key: 'defense', min: 0, max: 0 }] },
              { terms: [{ kind: 'iv', key: 'ivhp', min: 0, max: 0 }] }
            );
          } else if (p === 'hundo') {
            ctx.query.clauses.push({ terms: [{ kind: 'star', value: '4*' }] });
          }
          ctx.onQueryChange();
        } else if (act === 'apply-range') {
          const { range, min: minId, max: maxId } = el.dataset;
          const minVal = minId ? (local.drafts[minId] ?? container.querySelector(`#${minId}`)?.value ?? '') : '';
          const maxVal = maxId ? (local.drafts[maxId] ?? container.querySelector(`#${maxId}`)?.value ?? '') : '';
          commitRangeInputs(range, minId, maxId, minVal, maxVal);
        } else if (act === 'league-cap') {
          upsertRangeClause('cp', el.dataset.min, el.dataset.max, false);
        } else if (act === 'range-preset') {
          upsertRangeClause(el.dataset.range, el.dataset.min, el.dataset.max, false);
        } else if (act === 'candykm-preset') {
          const km = Number(el.dataset.km);
          upsertRangeClause('candykm', km, km, false);
        } else if (act === 'max-locked') {
          upsertRangeClause(el.dataset.range, 1, 3, true);
        } else if (act === 'wild-macro') {
          ctx.pushUndo();
          for (const k of WILD_EXCLUSIONS) {
            if (!ctx.query.clauses.some((c) => c.terms.length === 1 && c.terms[0].kind === 'keyword' && c.terms[0].key === k && c.terms[0].negated)) {
              ctx.query.clauses.push({ terms: [{ kind: 'keyword', key: k, negated: true }] });
            }
          }
          ctx.onQueryChange();
        } else if (act === 'add-tag') {
          const inp = container.querySelector('#tag-input');
          const val = inp ? inp.value.trim() : '';
          if (!val) return;
          ctx.pushUndo();
          delete local.drafts['tag-input'];
          ctx.query.clauses.push({
            terms: [{ kind: 'tag', value: val, noHash: !local.tagWithHash, negated: el.dataset.neg === '1' }],
          });
          ctx.onQueryChange();
        } else if (act === 'add-any-tag') {
          ctx.pushUndo();
          ctx.query.clauses.push({
            terms: [{ kind: 'tag', value: '', noHash: false, negated: el.dataset.neg === '1' }],
          });
          ctx.onQueryChange();
        }
      });
    });

    // Delegate autocomplete clicks dynamically
    container.querySelector('#ac-list')?.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action="pick-species"]');
      if (item) addSpeciesTerm(item.dataset.name, local.speciesFamily, local.speciesExclude);
    });
  }

  return { render };
}
