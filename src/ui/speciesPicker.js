import { getSpeciesLabel, localizeSpeciesName, searchSpecies } from '../core/queryEngine.js';
import { esc } from './common.js';

function renderOptions(text, pokedex, nameLang) {
  return searchSpecies(text, pokedex)
    .map(
      (sp) => `<button type="button" class="ac-item" data-species="${sp.id}">
        <span>${esc(getSpeciesLabel(sp, nameLang, text))}</span><span class="ac-meta">#${sp.id}</span>
      </button>`
    )
    .join('');
}

/**
 * Text field that suggests species while the person types, in any language or by number.
 * The names show in `nameLang`, the language of the person's game.
 */
export function renderSpeciesPicker({ id, text, open, placeholder, label = '', pokedex, nameLang, cleanText = (v) => v }) {
  const options = open ? renderOptions(cleanText(text), pokedex, nameLang) : '';
  return `<div class="autocomplete-wrap">
    <input id="${id}" class="input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(placeholder)}" ${label ? `aria-label="${esc(label)}"` : ''} value="${esc(localizeSpeciesName(text, nameLang, pokedex))}" />
    <div class="ac-list" id="${id}-list" ${options ? '' : 'hidden'}>${options}</div>
  </div>`;
}

export function bindSpeciesPicker(container, { id, pokedex, nameLang, cleanText = (v) => v, onInput, onPick, onEnter }) {
  const input = container.querySelector(`#${id}`);
  const list = container.querySelector(`#${id}-list`);
  if (!input || !list) return;
  input.addEventListener('input', () => {
    onInput(input.value);
    list.innerHTML = renderOptions(cleanText(input.value), pokedex, nameLang);
    list.hidden = !list.innerHTML;
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (input.value.trim()) onEnter(input.value.trim());
    } else if (e.key === 'Escape') {
      list.hidden = true;
    }
  });
  list.addEventListener('click', (e) => {
    const item = e.target.closest('[data-species]');
    if (item) onPick(pokedex.find((sp) => sp.id === Number(item.dataset.species)));
  });
}
