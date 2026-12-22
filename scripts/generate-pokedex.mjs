import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = resolve(__dirname, '../src/data/pokedex.json');
const MAX_DEX = 1025;

const POKEAPI_CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';

// PokeAPI language ids. Names equal to the English one are left out of the output.
const LANGUAGE_IDS = { en: 9, de: 6, es: 7 };

// Names PokeAPI does not have or writes differently from the game. PokeAPI carries no
// Brazilian Portuguese names, and the game uses a straight apostrophe in some languages.
// Source: Pokémon GO texts (PokeMiners/pogo_assets), keys pokemon_name_XXXX.
const NAME_OVERRIDES = {
  83: { en: "Farfetch'd", es: "Farfetch'd" },
  772: { pt: 'Tipo Nulo' },
  865: { en: "Sirfetch'd", pt: 'Sirfetch’d', es: 'Sirfetch’d', es419: "Sirfetch'd" },
  984: { pt: 'Presa Grande' },
  985: { pt: 'Cauda Brado' },
  986: { pt: 'Capuz Bruto' },
  987: { pt: 'Juba Sopro' },
  988: { pt: 'Asa Rasteira' },
  989: { pt: 'Choque Areia' },
  990: { pt: 'Trilho Férreo' },
  991: { pt: 'Pacote Férreo' },
  992: { pt: 'Mãos Férreas' },
  993: { pt: 'Jugulares Férreas' },
  994: { pt: 'Mariposa Férrea' },
  995: { pt: 'Espinhos Férreos' },
  1005: { pt: 'Lua Estrondo' },
  1006: { pt: 'Valentia Férrea' },
};

async function fetchPokeApiCsv(filename) {
  const response = await fetch(POKEAPI_CSV + filename);
  if (!response.ok) throw new Error(`${filename}: HTTP ${response.status}`);
  return parseSimpleCsv(await response.text());
}

function parseSimpleCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0];
  return rows
    .slice(1)
    .filter((r) => r.length >= headers.length && r[0] !== '')
    .map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] ?? '';
      });
      return obj;
    });
}

/** Types per PokeAPI pokemon id, in slot order. Ids above 10000 are alternate forms. */
function buildTypesByPokemon(typesCsv, pokemonTypesCsv) {
  const typeNames = new Map(typesCsv.map((row) => [Number(row.id), row.identifier]));
  const slots = new Map();
  for (const row of pokemonTypesCsv) {
    const id = Number(row.pokemon_id);
    if (!slots.has(id)) slots.set(id, []);
    slots.get(id).push({ slot: Number(row.slot), type: typeNames.get(Number(row.type_id)) });
  }
  return new Map(
    [...slots].map(([id, list]) => [id, list.sort((a, b) => a.slot - b.slot).map((entry) => entry.type)])
  );
}

/** Forms whose types differ from the base form (Mega X, Alola...), used by the raid counters. */
function buildForms(pokemonCsv, speciesCsv, typesByPokemon) {
  const speciesIdentifier = new Map(speciesCsv.map((s) => [Number(s.id), s.identifier]));
  const typeKey = (types) => [...types].sort().join('/');
  const forms = new Map();
  for (const row of pokemonCsv) {
    const speciesId = Number(row.species_id);
    if (row.is_default === '1' || speciesId > MAX_DEX) continue;
    const form = row.identifier.slice(speciesIdentifier.get(speciesId).length + 1);
    if (/totem|gmax/.test(form)) continue;
    const types = typesByPokemon.get(Number(row.id)) || [];
    const known = forms.get(speciesId) || [];
    const taken = [typesByPokemon.get(speciesId) || [], ...known.map((f) => f.t)].map(typeKey);
    if (!types.length || taken.includes(typeKey(types))) continue;
    forms.set(speciesId, [...known, { f: form, t: types }]);
  }
  return forms;
}

async function main() {
  console.log('Fetching PokeAPI CSV tables...');
  const [speciesCsv, namesCsv, typesCsv, pokemonTypesCsv, pokemonCsv] = await Promise.all(
    ['pokemon_species.csv', 'pokemon_species_names.csv', 'types.csv', 'pokemon_types.csv', 'pokemon.csv'].map(
      fetchPokeApiCsv
    )
  );

  const typesByPokemon = buildTypesByPokemon(typesCsv, pokemonTypesCsv);
  const formsBySpecies = buildForms(pokemonCsv, speciesCsv, typesByPokemon);

  const namesBySpecies = new Map();
  for (const row of namesCsv) {
    const id = Number(row.pokemon_species_id);
    const lang = Object.keys(LANGUAGE_IDS).find((key) => LANGUAGE_IDS[key] === Number(row.local_language_id));
    if (!lang) continue;
    if (!namesBySpecies.has(id)) namesBySpecies.set(id, {});
    namesBySpecies.get(id)[lang] = row.name;
  }

  const result = [];
  for (const s of speciesCsv) {
    const id = Number(s.id);
    if (!id || id > MAX_DEX) continue;

    const { en = s.identifier, de = en, ...others } = { ...namesBySpecies.get(id), ...NAME_OVERRIDES[id] };
    const entry = { id, en, de };
    for (const [lang, name] of Object.entries(others)) {
      if (name !== en || lang === 'es419') entry[lang] = name;
    }
    Object.assign(entry, {
      gen: Number(s.generation_id),
      t: typesByPokemon.get(id) || [],
      fam: Number(s.evolution_chain_id),
    });
    if (formsBySpecies.has(id)) entry.forms = formsBySpecies.get(id);
    if (s.is_legendary === '1') entry.leg = true;
    if (s.is_mythical === '1') entry.myth = true;
    if (s.is_baby === '1') entry.baby = true;
    result.push(entry);
  }

  result.sort((a, b) => a.id - b.id);
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(result), 'utf8');
  console.log(`Generated ${OUT_FILE} with ${result.length} species.`);
}

await main();
