import { t } from '../data/i18n.js';
import { getSpeciesIndex, getSpeciesName } from '../core/queryEngine.js';
import { loadTypedPokemon, saveTypedPokemon } from '../core/storage.js';
import { FLAGS, MAX_CP, MAX_IV, cleanTyped, cleanTypedList, findTypedSpecies, parseQuickLine, putTyped, putTypedList } from '../core/typedPokemon.js';
import { esc } from './common.js';
import { icon } from './icons.js';
import { bindSpeciesPicker, renderSpeciesPicker } from './speciesPicker.js';

const RECENT = 3;
const IV_FIELDS = [['atk', 'csv.fields.atk'], ['def', 'csv.fields.def'], ['sta', 'csv.fields.sta']];
// Suggestions look at the species only, so they stay while the person types the numbers after it.
const withoutNumbers = (text) => text.replace(/\s[\d\s/.-]*$/, '');

/**
 * Form to register Pokémon by typing, and the list behind it.
 * @param {() => void} onChange called after the list changes, before the screen is drawn again
 */
export function createRegisterForm(ctx, { onChange }) {
  const local = { list: readList() ?? [], editingId: 0, open: false, ...emptyFields() };

  function emptyFields() {
    return { text: '', values: { cp: '', atk: '', def: '', sta: '' }, flags: new Set() };
  }

  function readList() {
    const stored = loadTypedPokemon();
    return stored && cleanTypedList(stored, ctx.pokedex);
  }

  // Starts from what is stored: another tab may have registered more since this one opened.
  function changeList(change) {
    local.list = change(readList() ?? local.list);
    if (!saveTypedPokemon(local.list)) ctx.toast(t(ctx.prefs.uiLang, 'saved.storageErr'));
    onChange();
  }

  function reset() {
    Object.assign(local, emptyFields(), { editingId: 0, open: false });
  }

  function startEdit(id) {
    const typed = local.list.find((item) => item.id === id);
    if (!typed) return;
    const species = getSpeciesIndex(ctx.pokedex).byId.get(typed.dex);
    reset();
    local.editingId = id;
    local.text = getSpeciesName(species, ctx.prefs.searchLang);
    for (const key of Object.keys(local.values)) local.values[key] = String(typed[key] ?? '');
    local.flags = new Set(FLAGS.filter((flag) => typed[flag]));
  }

  function describe(typed) {
    const ui = ctx.prefs.uiLang;
    const name = getSpeciesName(getSpeciesIndex(ctx.pokedex).byId.get(typed.dex), ctx.prefs.searchLang);
    return typed.cp ? `${name}, ${t(ui, 'csv.colCp')} ${typed.cp}` : name;
  }

  /** The last ones registered, one tap away from a correction. */
  function renderRecent(ui) {
    if (!local.list.length) return '';
    const label = esc(t(ui, 'csv.register.recent', { n: local.list.length }));
    return `<div>
      <span class="field-label">${label}</span>
      <div class="chip-grid">${local.list
        .slice(0, RECENT)
        .map((typed) => `<button type="button" class="btn btn-sm" data-action="edit-typed" data-id="${typed.id}">${icon('edit', 13)}<span>${esc(describe(typed))}</span></button>`)
        .join('')}</div>
    </div>`;
  }

  function renderNumber(key, label, attrs) {
    return `<div>
      <label class="field-label" for="reg-${key}">${esc(label)}</label>
      <input id="reg-${key}" class="input" type="number" inputmode="numeric" step="1" ${attrs} data-reg="${key}" value="${esc(local.values[key])}" />
    </div>`;
  }

  function render() {
    const ui = ctx.prefs.uiLang;
    const editing = local.editingId > 0;
    return `
      <form class="panel-card register-form" id="register-form" aria-labelledby="register-title">
        <h3 id="register-title">${esc(t(ui, editing ? 'csv.register.editTitle' : 'csv.register.title'))}</h3>
        <div>
          <label class="field-label" for="reg-species">${esc(t(ui, 'csv.register.species'))}</label>
          ${renderSpeciesPicker({
            id: 'reg-species',
            text: local.text,
            open: local.open,
            placeholder: t(ui, 'csv.register.placeholder'),
            pokedex: ctx.pokedex,
            nameLang: ctx.prefs.searchLang,
            cleanText: withoutNumbers,
          })}
        </div>
        <div class="register-numbers">
          ${renderNumber('cp', t(ui, 'csv.colCp'), `min="10" max="${MAX_CP}"`)}
          ${IV_FIELDS.map(([key, label]) => renderNumber(key, t(ui, label), `min="0" max="${MAX_IV}"`)).join('')}
        </div>
        <div class="chip-grid">
          ${FLAGS.map((flag) => {
            const on = local.flags.has(flag);
            return `<button type="button" class="filter-chip ${on ? 'state-inc' : ''}" aria-pressed="${on}" data-reg-flag="${flag}">${on ? icon('check', 13) : ''}<span>${esc(t(ui, `keywords.${flag}`))}</span></button>`;
          }).join('')}
        </div>
        <div class="row-inline">
          <button type="submit" class="btn btn-primary">${icon(editing ? 'check' : 'plus', 15)}<span>${esc(t(ui, editing ? 'csv.register.save' : 'csv.register.add'))}</span></button>
          ${editing ? `<button type="button" class="btn" data-reg-cancel>${esc(t(ui, 'console.cancel'))}</button>
            <button type="button" class="btn btn-danger" data-reg-delete>${icon('trash', 15)}<span>${esc(t(ui, 'saved.delete'))}</span></button>` : ''}
        </div>
        <p class="field-hint">${esc(t(ui, 'csv.register.hint'))}</p>
        ${editing ? '' : renderRecent(ui)}
      </form>`;
  }

  /** @param {(focusId?: string) => void} redraw draws the screen again and focuses a field */
  function bind(container, redraw) {
    const ui = ctx.prefs.uiLang;
    const form = container.querySelector('#register-form');
    const input = form.querySelector('#reg-species');

    function setSpecies(species) {
      local.text = getSpeciesName(species, ctx.prefs.searchLang);
      local.open = false;
      redraw('reg-cp');
    }

    bindSpeciesPicker(form, {
      id: 'reg-species',
      pokedex: ctx.pokedex,
      nameLang: ctx.prefs.searchLang,
      cleanText: withoutNumbers,
      onInput(text) {
        local.text = text;
        local.open = text.trim().length > 0;
        input.setCustomValidity('');
      },
      onPick: setSpecies,
      onEnter(text) {
        // Enter after the name alone goes on to the CP. With the numbers in the line, it registers.
        const species = findTypedSpecies(text, ctx.pokedex);
        if (species && !parseQuickLine(text).cp && !local.values.cp) setSpecies(species);
        else form.requestSubmit();
      },
    });

    form.querySelectorAll('[data-reg]').forEach((field) => {
      field.addEventListener('input', () => {
        local.values[field.dataset.reg] = field.value;
        for (const [key] of IV_FIELDS) form.querySelector(`#reg-${key}`).setCustomValidity('');
      });
    });

    form.querySelectorAll('[data-reg-flag]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const flag = chip.dataset.regFlag;
        if (!local.flags.delete(flag)) local.flags.add(flag);
        if (flag === 'shadow') local.flags.delete('purified');
        if (flag === 'purified') local.flags.delete('shadow');
        local.open = false;
        redraw();
      });
    });

    // The suggestions cover the fields below, so they leave with the focus. Keeping the focus while
    // one of them is pressed lets the click arrive.
    const suggestions = form.querySelector('#reg-species-list');
    suggestions.addEventListener('mousedown', (e) => e.preventDefault());
    input.addEventListener('blur', () => {
      if (!suggestions.isConnected) return; // the screen is being drawn again
      local.open = false;
      suggestions.hidden = true;
    });

    form.querySelector('[data-reg-delete]')?.addEventListener('click', () => {
      const id = local.editingId;
      reset();
      changeList((list) => list.filter((item) => item.id !== id));
      redraw();
    });

    form.querySelector('[data-reg-cancel]')?.addEventListener('click', () => {
      reset();
      redraw();
    });

    form.noValidate = true; // checked below, after a line typed in one go fills the other fields
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const { species: name, ...numbers } = parseQuickLine(input.value);
      for (const [key, value] of Object.entries(numbers)) {
        local.values[key] = value;
        form.querySelector(`#reg-${key}`).value = value;
      }
      const species = findTypedSpecies(name, ctx.pokedex);
      input.setCustomValidity(species ? '' : t(ui, 'csv.register.unknown'));
      for (const [key] of IV_FIELDS) form.querySelector(`#reg-${key}`).setCustomValidity('');
      const emptyIvs = IV_FIELDS.filter(([key]) => local.values[key] === '');
      if (emptyIvs.length && emptyIvs.length < IV_FIELDS.length) {
        form.querySelector(`#reg-${emptyIvs[0][0]}`).setCustomValidity(t(ui, 'csv.register.allIvs'));
      }
      if (!form.reportValidity()) return;

      const flags = Object.fromEntries([...local.flags].map((flag) => [flag, true]));
      const typed = cleanTyped({ ...local.values, ...flags, id: local.editingId, dex: species.id }, ctx.pokedex);
      reset();
      changeList((list) => putTyped(list, typed));
      ctx.toast(t(ui, 'csv.register.done', { name: describe(typed) }));
      redraw('reg-species');
    });
  }

  return {
    render,
    bind,
    startEdit,
    addAll: (typedList) => changeList((list) => putTypedList(list, typedList)),
    get list() {
      return local.list;
    },
  };
}
