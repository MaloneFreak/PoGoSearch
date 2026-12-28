import { getSpeciesIndex, getSpeciesName, normalizeText, searchSpecies } from './queryEngine.js';

// Pokémon the person registers in the app, one by one. They are kept apart from the imported CSV,
// so importing a newer file never erases them.

export const MAX_CP = 9999;
export const MAX_IV = 15;
export const FLAGS = ['shiny', 'lucky', 'shadow', 'purified'];

const IVS = ['atk', 'def', 'sta'];

function cleanInt(value, min, max) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Keeps known fields only. Returns null without a species. IVs only count when all three are there. */
export function cleanTyped(raw, pokedex) {
  const dex = cleanInt(raw?.dex, 1, Infinity);
  if (!getSpeciesIndex(pokedex).byId.has(dex)) return null;
  const typed = { id: cleanInt(raw.id, 1, Infinity) ?? 0, dex };
  const cp = cleanInt(raw.cp, 10, MAX_CP);
  if (cp !== null) typed.cp = cp;
  const ivs = IVS.map((key) => cleanInt(raw[key], 0, MAX_IV));
  if (!ivs.includes(null)) IVS.forEach((key, i) => (typed[key] = ivs[i]));
  for (const flag of FLAGS) if (raw[flag] === true) typed[flag] = true;
  if (typed.purified) delete typed.shadow; // the game turns one into the other
  return typed;
}

/** Reads a stored list, giving a new id to any entry without a usable one. */
export function cleanTypedList(list, pokedex) {
  const cleaned = [];
  const used = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const typed = cleanTyped(raw, pokedex);
    if (!typed) continue;
    if (!typed.id || used.has(typed.id)) typed.id = Math.max(0, ...used) + 1;
    used.add(typed.id);
    cleaned.push(typed);
  }
  return cleaned;
}

/** Replaces the entry with the same id, or adds it when there is none. New entries go first. */
export function putTyped(list, typed) {
  if (list.some((item) => item.id === typed.id)) return list.map((item) => (item.id === typed.id ? typed : item));
  const id = list.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  return [{ ...typed, id }, ...list];
}

/**
 * Registers several at once, on top and in the same order. One with IVs completes the entry with the
 * same species and CP that has none, instead of adding a second one.
 */
export function putTypedList(list, typedList) {
  let result = list;
  for (const typed of [...typedList].reverse()) {
    const incomplete = hasIvs(typed) && typed.cp ? result.find((item) => item.dex === typed.dex && item.cp === typed.cp && !hasIvs(item)) : null;
    result = putTyped(result, incomplete ? { ...incomplete, ...typed, id: incomplete.id } : typed);
  }
  return result;
}

/** Reads IVs typed as "15/14/13". Null when they are not three numbers up to 15. */
export function parseIvs(text) {
  const match = /^\s*(\d{1,2})[\s/.-]+(\d{1,2})[\s/.-]+(\d{1,2})\s*$/.exec(text);
  const [atk, def, sta] = (match ?? []).slice(1).map(Number);
  return match && Math.max(atk, def, sta) <= MAX_IV ? { atk, def, sta } : null;
}

/**
 * Splits a line typed in one go: "pikachu 712 15/14/13" or "25 712 15 14 13".
 * Without numbers after the species, the whole text is the species.
 */
export function parseQuickLine(text) {
  const match = /^(.*?\S)\s+(\d{2,4})(?:\s+(\d{1,2})[\s/.-]+(\d{1,2})[\s/.-]+(\d{1,2}))?$/.exec(text.trim());
  if (!match) return { species: text.trim() };
  const [, species, cp, atk, def, sta] = match;
  return atk === undefined ? { species, cp } : { species, cp, atk, def, sta };
}

/** Species for a typed name: the exact name or number in any language, or else the first suggestion. */
export function findTypedSpecies(text, pokedex) {
  const { byId, byName } = getSpeciesIndex(pokedex);
  const query = normalizeText(text).replace(/^#/, '');
  if (!query) return null;
  return byName.get(query) ?? byId.get(Number(query)) ?? searchSpecies(query, pokedex, 1)[0] ?? null;
}

export const hasIvs = (entry) => IVS.every((key) => entry[key] !== null && entry[key] !== undefined);
export const mayShareIvs = (a, b) => !hasIvs(a) || !hasIvs(b) || IVS.every((key) => a[key] === b[key]);

/** Collection entry for a typed Pokémon, in the same shape as a row of the CSV. */
function toEntry(typed, byId) {
  const species = byId.get(typed.dex);
  const { cp = null, atk = null, def = null, sta = null } = typed;
  return {
    rowIdx: -typed.id, // rows of the CSV count up from 0
    typedId: typed.id,
    dex: typed.dex,
    species,
    nameEn: species.en,
    gen: species.gen,
    types: species.t,
    nickname: '',
    cp,
    atk,
    def,
    sta,
    ivPct: atk === null ? null : Math.round(((atk + def + sta) / 45) * 1000) / 10,
    caught: true,
    shiny: Boolean(typed.shiny),
    lucky: Boolean(typed.lucky),
    shadow: Boolean(typed.shadow),
    purified: Boolean(typed.purified),
    favorite: false,
    form: '',
    tags: '',
  };
}

/**
 * Joins the typed Pokémon with the rows of the CSV. When the CSV already has a typed Pokémon, it
 * counts once: the row stays and receives what only the person knew, such as shiny.
 */
export function mergeTyped(csvEntries, typedList, pokedex) {
  const { byId } = getSpeciesIndex(pokedex);
  const rows = [...csvEntries];
  const candidates = new Map(); // species and CP -> rows not matched yet
  const keyOf = ({ dex, cp }) => `${dex}/${cp}`;
  if (typedList.length) {
    rows.forEach((row, index) => {
      if (!row.caught) return;
      const key = keyOf(row);
      if (!candidates.has(key)) candidates.set(key, new Set());
      candidates.get(key).add(index);
    });
  }
  const extra = [];
  for (const typed of typedList) {
    const entry = toEntry(typed, byId);
    const free = candidates.get(keyOf(entry)) ?? new Set();
    const index = [...free].find((i) => mayShareIvs(rows[i], entry));
    if (index === undefined) {
      extra.push(entry);
      continue;
    }
    free.delete(index);
    const row = { ...rows[index], typedId: typed.id };
    for (const flag of FLAGS) row[flag] = row[flag] || entry[flag];
    if (!hasIvs(row) && hasIvs(entry)) Object.assign(row, { atk: entry.atk, def: entry.def, sta: entry.sta, ivPct: entry.ivPct });
    rows[index] = row;
  }
  return [...extra, ...rows];
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The whole collection as a CSV that this app, a spreadsheet and similar tools can read. */
export function exportCollectionCsv(entries, nameLang = 'en') {
  const yes = (value) => (value ? 'yes' : 'no');
  const lines = entries.map((e) =>
    [
      e.dex, e.species ? getSpeciesName(e.species, nameLang) : e.nameEn, e.form, e.cp, e.atk, e.def, e.sta,
      yes(e.caught), yes(e.shiny), yes(e.lucky), yes(e.shadow), yes(e.purified), yes(e.favorite),
    ].map(csvCell).join(',')
  );
  return ['Dex,Name,Form,CP,Atk IV,Def IV,Sta IV,Caught,Shiny,Lucky,Shadow,Purified,Favorite', ...lines].join('\n');
}
