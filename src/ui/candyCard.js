import { t } from '../data/i18n.js';
import { applyChoices, buildCandySaverQuery, buildHalfwayQuery, getCandyReserves } from '../core/candySaver.js';
import { getDisplayName } from '../core/csvParser.js';
import { getSpeciesIndex, getSpeciesName, serializeQuery } from '../core/queryEngine.js';
import { loadCandyChoices, saveCandyChoices } from '../core/storage.js';
import { esc } from './common.js';
import { icon } from './icons.js';

/** Card that writes a search of what can evolve now, leaving out what would use candy a better Pokémon needs. */
export function createCandyCard(ctx, { getCollection }) {
  const choices = loadCandyChoices();

  const getReserves = () => {
    const collection = getCollection();
    return collection ? applyChoices(getCandyReserves(collection), choices) : [];
  };
  const getQuery = () => buildCandySaverQuery(getReserves());

  function renderReserve(item, uiLang) {
    const gameLang = ctx.prefs.searchLang;
    const { waiting, earlier, from, next, needed, reserve } = item;
    const details = (entry) =>
      [entry.cp && `${t(uiLang, 'csv.colCp')} ${entry.cp}`, entry.ivPct !== null && `${Math.round(entry.ivPct)}%`].filter(Boolean).join(' · ');
    const earlierName = getSpeciesName(getSpeciesIndex(ctx.pokedex).byId.get(from), gameLang);
    const betterEarlier = earlier && earlier.ivPct !== null && waiting.ivPct !== null && earlier.ivPct > waiting.ivPct;
    return `<label class="candy-row">
      <input type="checkbox" data-candy-from="${from}" ${reserve ? 'checked' : ''} />
      <span>
        <strong>${esc(getDisplayName(waiting, gameLang))}</strong> <span class="candy-details">${esc(details(waiting))}</span>
        <span class="candy-rule">${esc(
          t(uiLang, reserve ? 'csv.candy.reserved' : 'csv.candy.notReserved', { name: earlierName, needed, next })
        )}${betterEarlier ? ` ${esc(t(uiLang, 'csv.candy.betterEarlier', { name: earlierName, iv: Math.round(earlier.ivPct) }))}` : ''}</span>
      </span>
    </label>`;
  }

  function render() {
    const uiLang = ctx.prefs.uiLang;
    const reserves = getReserves();
    const str = serializeQuery(getQuery(), ctx.prefs.searchLang, ctx.pokedex);
    return `
      <section class="smart-card wish-card" id="candy-card">
        <div class="wish-head">
          <span class="wish-icon">${icon('shield', 20)}</span>
          <div>
            <h3>${esc(t(uiLang, 'csv.candy.title'))}</h3>
            <p>${esc(t(uiLang, 'csv.candy.desc'))}</p>
          </div>
        </div>
        ${
          reserves.length
            ? `<div class="candy-list">${reserves.map((item) => renderReserve(item, uiLang)).join('')}</div>
               <div class="smart-preview">${esc(str || t(uiLang, 'csv.candy.noneTicked'))}</div>
               <div class="row-inline">
                 <button type="button" class="btn btn-primary" data-action="copy-smart" data-kind="candy" ${str ? '' : 'disabled'}>${icon('copy', 15)}<span>${esc(t(uiLang, 'csv.copyString'))}</span></button>
                 <button type="button" class="btn" data-action="send-smart" data-kind="candy" ${str ? '' : 'disabled'}>${esc(t(uiLang, 'csv.sendToBuilder'))}</button>
               </div>
               <p class="field-hint">${esc(t(uiLang, 'csv.candy.note'))}</p>`
            : ''
        }
        <div class="tip-note">${icon('info', 16)}<span>${esc(t(uiLang, reserves.length ? 'csv.candy.findMore' : 'csv.candy.findFirst'))}</span></div>
        <div class="row-inline">
          <button type="button" class="btn btn-sm" data-action="copy-halfway">${icon('copy', 14)}<span>${esc(t(uiLang, 'csv.candy.copyHalfway'))}</span></button>
        </div>
      </section>`;
  }

  function bind(container, redraw) {
    container.querySelectorAll('[data-candy-from]').forEach((box) => {
      box.addEventListener('change', () => {
        choices[box.dataset.candyFrom] = box.checked;
        saveCandyChoices(choices);
        const { scrollTop } = container.querySelector('.candy-list');
        redraw();
        container.querySelector('.candy-list').scrollTop = scrollTop;
        container.querySelector(`[data-candy-from="${box.dataset.candyFrom}"]`).focus({ preventScroll: true });
      });
    });
    container.querySelector('[data-action="copy-halfway"]').addEventListener('click', () => {
      ctx.copyText(serializeQuery(buildHalfwayQuery(), ctx.prefs.searchLang, ctx.pokedex));
    });
  }

  return { render, bind, getQuery };
}
