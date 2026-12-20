import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = resolve(__dirname, '../src/data/pokedex.json');
const MAX_DEX = 1025;

function fetchPokeApiCsv(filename) {
  return execFileSync(
    'gh',
    ['api', `repos/PokeAPI/pokeapi/contents/data/v2/csv/${filename}`, '-H', 'Accept: application/vnd.github.raw'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  );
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

function main() {
  console.log('Fetching PokeAPI CSV tables...');
  const speciesCsv = parseSimpleCsv(fetchPokeApiCsv('pokemon_species.csv'));
  const namesCsv = parseSimpleCsv(fetchPokeApiCsv('pokemon_species_names.csv'));
  const typesCsv = parseSimpleCsv(fetchPokeApiCsv('types.csv'));
  const pokemonTypesCsv = parseSimpleCsv(fetchPokeApiCsv('pokemon_types.csv'));

  const typeMap = new Map();
  for (const t of typesCsv) {
    typeMap.set(Number(t.id), t.identifier);
  }

  const speciesTypes = new Map();
  for (const pt of pokemonTypesCsv) {
    const id = Number(pt.pokemon_id);
    if (id > MAX_DEX) continue;
    const typeName = typeMap.get(Number(pt.type_id));
    if (!typeName) continue;
    if (!speciesTypes.has(id)) speciesTypes.set(id, []);
    speciesTypes.get(id).push({ slot: Number(pt.slot), type: typeName });
  }

  const enNames = new Map();
  const deNames = new Map();
  for (const row of namesCsv) {
    const id = Number(row.pokemon_species_id);
    if (id > MAX_DEX) continue;
    const langId = Number(row.local_language_id);
    if (langId === 9) enNames.set(id, row.name);
    else if (langId === 6) deNames.set(id, row.name);
  }

  const result = [];
  for (const s of speciesCsv) {
    const id = Number(s.id);
    if (!id || id > MAX_DEX) continue;
    const types = (speciesTypes.get(id) || [])
      .sort((a, b) => a.slot - b.slot)
      .map((entry) => entry.type);

    const entry = {
      id,
      en: enNames.get(id) || s.identifier,
      de: deNames.get(id) || enNames.get(id) || s.identifier,
      gen: Number(s.generation_id),
      t: types,
      fam: Number(s.evolution_chain_id),
    };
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

main();
