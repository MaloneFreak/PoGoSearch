import { t } from '../data/i18n.js';
import { LANG_LABELS } from '../data/keywords.js';
import { getSpeciesIndex, getSpeciesName } from '../core/queryEngine.js';
import { findCpDigits, findNicknameIvs, readAppraisalBars, readPokemonScreen, splitNicknameIvs } from '../core/appraisalReader.js';
import { cleanReadName, detectGameLang, findKnown, joinScreenshots, matchNameStart, matchReadName, readStorageScreenshot } from '../core/screenshotReader.js';
import { MAX_CP, cleanTyped, findTypedSpecies, hasIvs, parseIvs } from '../core/typedPokemon.js';
import { esc } from './common.js';
import { icon } from './icons.js';
import { bindSpeciesPicker, renderSpeciesPicker } from './speciesPicker.js';
import { openPicture, openTextReader } from './textReader.js';

const PICTURE_WIDTH = 76;
const CP_DIGIT_HEIGHT = 36; // the large digits of the CP are misread at their own size: 886 as 386

/** The part of the screenshot that shows one Pokémon, to compare with what was read. */
function cutPicture(canvas, { x0, y0, x1, y1 }) {
  const margin = 8;
  const left = Math.max(0, x0);
  const top = Math.max(0, y0 - margin);
  const width = Math.min(canvas.width, x1) - left;
  const height = Math.min(canvas.height, y1 + margin) - top;
  const picture = document.createElement('canvas');
  picture.width = PICTURE_WIDTH * 2;
  picture.height = Math.round((picture.width * height) / width);
  picture.getContext('2d').drawImage(canvas, left, top, width, height, 0, 0, picture.width, picture.height);
  return picture.toDataURL('image/jpeg', 0.8);
}

/** Name and IVs from a nickname given by Poke Genie, or nothing when it is another kind of name. */
async function readNickname(reader, image, item, pokedex) {
  const circles = item.nameBox && findNicknameIvs(image, item.nameBox, item.box);
  if (!circles) return {};
  const { y0, y1 } = item.nameBox;
  let name = await reader.readDarkLine(image, { x0: item.box.x0, x1: circles.x0, y0, y1 });
  let species = matchNameStart(name, pokedex);
  if (!species) {
    // Some put the IVs first, to sort by them. The name is whole there more often.
    const nameAfter = await reader.readDarkLine(image, { x0: circles.x1 + 1, x1: item.box.x1, y0, y1 });
    species = matchNameStart(nameAfter, pokedex) ?? matchReadName(nameAfter, pokedex);
    if (species) name = nameAfter;
  }
  const { text, confidence } = await reader.readNumbers(circles.digits.flat(), image.width);
  const ivs = confidence >= 60 ? splitNicknameIvs(text, circles.digits) : null;
  return {
    dex: species?.id ?? null,
    name: cleanReadName(name) || item.name,
    ...(ivs ?? { unsure: true }),
    showsIvs: true,
  };
}

/** Finds the Pokémon in a screenshot of the storage list or of a single Pokémon. */
async function readScreenshot(reader, file, pokedex) {
  const { canvas, image } = await openPicture(file);
  const words = await reader.readDarkWords(image);
  const ivs = readAppraisalBars(image);
  let items = ivs ? [] : readStorageScreenshot(words, image.width, pokedex);
  // The screen of a single Pokémon has other numbers too, such as the clock, the battery and the
  // candies. Only the storage has several with a name, and it never has the large white CP on top.
  const cp = findCpDigits(image);
  if (cp?.labeled || items.filter((item) => item.dex && item.cp).length < 3) {
    const cpText = cp ? await reader.readNumbers(cp.digits, image.width, CP_DIGIT_HEIGHT) : { text: '', confidence: 0 };
    const cpRead = { ...cpText, digits: cp?.digits.length ?? 0, labeled: Boolean(cp?.labeled) };
    if (ivs || cp) items = [readPokemonScreen(words, image.width, cpRead, ivs, pokedex)];
  }
  const found = [];
  for (const item of items) {
    const nickname = await readNickname(reader, image, item, pokedex);
    found.push({ ...item, ...nickname, ...ivs, picture: cutPicture(canvas, item.box) });
  }
  return found;
}

/**
 * Registers Pokémon from screenshots. Nothing is saved before the person checks it.
 * @param {() => object[]} getEntries the collection, to point out what is already there
 * @param {(typed: object[]) => void} onAdd receives the Pokémon that the person confirmed
 */
export function createScreenshotForm(ctx, { getEntries, onAdd }) {
  const local = { reading: null, rows: [], shots: 0, newLang: '', error: '' };

  async function readFiles(files) {
    Object.assign(local, { reading: { done: 0, total: files.length }, rows: [], shots: files.length, newLang: '', error: '' });
    ctx.renderSoon();
    let reader;
    try {
      reader = await openTextReader();
      const shots = [];
      for (const file of files) {
        shots.push(await readScreenshot(reader, file, ctx.pokedex));
        local.reading.done += 1;
        ctx.renderSoon();
      }
      const items = joinScreenshots(shots);
      // The screenshots show the language of the game. One that the person chose here stays.
      const lang = detectGameLang(items, ctx.pokedex);
      if (lang && lang !== ctx.prefs.searchLang && ctx.prefs.syncLang) {
        ctx.setGameLang(lang);
        local.newLang = lang;
      }
      const known = findKnown(items, getEntries());
      const { byId } = getSpeciesIndex(ctx.pokedex);
      local.rows = items.map((item, i) => ({
        picture: item.picture,
        text: item.dex ? getSpeciesName(byId.get(item.dex), ctx.prefs.searchLang) : item.name,
        cp: String(item.cp ?? ''),
        // IVs only have a field when the screenshot can show them. The storage list does not.
        ivs: hasIvs(item) ? `${item.atk}/${item.def}/${item.sta}` : item.showsIvs ? '' : null,
        known: known[i],
        use: Boolean(item.dex && item.cp && !item.unsure && !known[i]),
        open: false,
      }));
      // The ones that need attention go first, so nobody has to look for them in a long list.
      const needsCheck = (row) => !row.use && !row.known;
      local.rows.sort((a, b) => needsCheck(b) - needsCheck(a));
      if (!items.length) local.error = 'csv.shots.nothing';
    } catch (error) {
      console.error(error);
      local.error = 'csv.shots.failed';
    } finally {
      reader?.close();
      local.reading = null;
      ctx.renderSoon();
    }
  }

  function renderRow(row, i, ui) {
    const note = row.known ? 'csv.shots.known' : row.use ? '' : 'csv.shots.check';
    return `<li class="shot-row ${row.known && !row.use ? 'is-known' : ''}">
      <input type="checkbox" data-shot-use="${i}" ${row.use ? 'checked' : ''} aria-label="${esc(t(ui, 'csv.shots.use', { name: `${row.text} ${row.cp}`.trim() }))}" />
      <img src="${row.picture}" width="${PICTURE_WIDTH}" alt="" />
      <div class="shot-fields">
        ${renderSpeciesPicker({
          id: `shot-species-${i}`,
          text: row.text,
          open: row.open,
          label: t(ui, 'csv.register.species'),
          placeholder: t(ui, 'csv.register.species'),
          pokedex: ctx.pokedex,
          nameLang: ctx.prefs.searchLang,
        })}
        <div class="shot-numbers">
        <label class="shot-cp"><span>${esc(t(ui, 'csv.colCp'))}</span>
          <input id="shot-cp-${i}" class="input" type="number" inputmode="numeric" step="1" min="10" max="${MAX_CP}" value="${esc(row.cp)}" data-shot-cp="${i}" />
        </label>
        ${row.ivs === null ? '' : `<label class="shot-cp shot-ivs"><span>${esc(t(ui, 'csv.shots.ivs'))}</span>
          <input id="shot-ivs-${i}" class="input" type="text" inputmode="decimal" autocomplete="off" placeholder="–/–/–" value="${esc(row.ivs)}" />
        </label>`}
        </div>
        ${note ? `<span class="field-hint">${esc(t(ui, note))}</span>` : ''}
      </div>
    </li>`;
  }

  function render() {
    const ui = ctx.prefs.uiLang;
    const { reading, rows, shots, newLang, error } = local;
    const count = rows.filter((row) => row.use).length;
    let body;
    if (reading) {
      body = `<p class="shot-status" role="status">${esc(t(ui, 'csv.shots.reading', { n: Math.min(reading.done + 1, reading.total), total: reading.total }))}</p>
        <progress max="${reading.total}" value="${reading.done}" aria-label="${esc(t(ui, 'csv.shots.title'))}"></progress>`;
    } else if (rows.length) {
      body = `<p class="shot-status">${esc(t(ui, 'csv.shots.found', { n: rows.length, shots }))}</p>
        ${newLang === ctx.prefs.searchLang ? `<p class="field-hint">${esc(t(ui, 'csv.shots.gameLang', { lang: LANG_LABELS[newLang] }))}</p>` : ''}
        <div class="row-inline">
          <button type="button" class="btn btn-primary" data-shot-add ${count ? '' : 'disabled'}>${icon('plus', 15)}<span>${esc(t(ui, 'csv.shots.add', { n: count }))}</span></button>
          <button type="button" class="btn" data-shot-discard>${esc(t(ui, 'console.cancel'))}</button>
        </div>
        <ul class="shot-list">${rows.map((row, i) => renderRow(row, i, ui)).join('')}</ul>`;
    } else {
      body = `${error ? `<p class="shot-status" role="alert">${esc(t(ui, error))}</p>` : ''}
        <label class="btn btn-primary shot-choose">${icon('upload', 15)}<span>${esc(t(ui, 'csv.shots.choose'))}</span>
          <input type="file" class="sr-only" id="shot-files" accept="image/*" multiple />
        </label>
        <p class="field-hint">${esc(t(ui, 'csv.shots.hint'))}</p>`;
    }
    return `<section class="panel-card register-form" id="screenshot-form" aria-labelledby="shots-title">
      <h3 id="shots-title">${esc(t(ui, 'csv.shots.title'))}</h3>
      ${body}
    </section>`;
  }

  /** @param {(focusId?: string) => void} redraw draws the screen again and focuses a field */
  function bind(container, redraw) {
    const ui = ctx.prefs.uiLang;
    const form = container.querySelector('#screenshot-form');

    form.querySelector('#shot-files')?.addEventListener('change', (e) => {
      if (e.target.files.length) readFiles([...e.target.files]);
    });

    local.rows.forEach((row, i) => {
      const setSpecies = (species) => {
        Object.assign(row, { text: getSpeciesName(species, ctx.prefs.searchLang), open: false, use: true, known: false });
        redraw(`shot-cp-${i}`);
      };
      bindSpeciesPicker(form, {
        id: `shot-species-${i}`,
        pokedex: ctx.pokedex,
        nameLang: ctx.prefs.searchLang,
        onInput(text) {
          row.text = text;
        },
        onPick: setSpecies,
        onEnter(text) {
          const species = findTypedSpecies(text, ctx.pokedex);
          if (species) setSpecies(species);
        },
      });
      const list = form.querySelector(`#shot-species-${i}-list`);
      list.addEventListener('mousedown', (e) => e.preventDefault());
      const input = form.querySelector(`#shot-species-${i}`);
      input.addEventListener('blur', () => (list.hidden = true));
      // Without a species, suggest what is close to the text that was read, such as both Nidoran.
      if (!row.use) input.addEventListener('focus', () => input.dispatchEvent(new Event('input')));
      form.querySelector(`#shot-cp-${i}`).addEventListener('input', (e) => {
        row.cp = e.target.value;
        e.target.setCustomValidity('');
      });
      form.querySelector(`#shot-ivs-${i}`)?.addEventListener('input', (e) => {
        row.ivs = e.target.value;
        e.target.setCustomValidity('');
      });
      form.querySelector(`[data-shot-use="${i}"]`).addEventListener('change', (e) => {
        row.use = e.target.checked;
        redraw();
      });
    });

    form.querySelector('[data-shot-discard]')?.addEventListener('click', () => {
      local.rows = [];
      redraw();
    });

    form.querySelector('[data-shot-add]')?.addEventListener('click', () => {
      const typed = [];
      for (const [i, row] of local.rows.entries()) {
        if (!row.use) continue;
        const input = form.querySelector(`#shot-species-${i}`);
        const cp = form.querySelector(`#shot-cp-${i}`);
        const species = findTypedSpecies(row.text, ctx.pokedex);
        input.setCustomValidity(species ? '' : t(ui, 'csv.register.unknown'));
        input.addEventListener('input', () => input.setCustomValidity(''), { once: true });
        const ivs = parseIvs(row.ivs ?? '');
        const ivsInput = form.querySelector(`#shot-ivs-${i}`);
        ivsInput?.setCustomValidity(ivs || !row.ivs.trim() ? '' : t(ui, 'csv.shots.ivsFormat'));
        if (![input, cp, ivsInput].every((field) => !field || field.reportValidity())) return;
        typed.push(cleanTyped({ dex: species.id, cp: row.cp, ...ivs }, ctx.pokedex));
      }
      local.rows = [];
      onAdd(typed);
      ctx.toast(t(ui, 'csv.shots.done', { n: typed.length }));
      redraw();
    });
  }

  return { render, bind };
}
