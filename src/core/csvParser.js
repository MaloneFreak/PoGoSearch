import { REGIONS } from '../data/keywords.js';
import { compressDexIds, getSpeciesIndex, getSpeciesName, normalizeText } from './queryEngine.js';
import { mergeTyped } from './typedPokemon.js';

export function stripBom(text) {
  return String(text ?? '').replace(/^\uFEFF/, '');
}

export function detectDelimiter(text) {
  const clean = stripBom(text);
  const firstLines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 5);
  const sample = firstLines.join('\n');
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ch === '"') {
      if (sample[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && ch in counts) {
      counts[ch]++;
    }
  }
  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  return ',';
}

export function parseCSVText(text, explicitDelimiter = null) {
  const clean = stripBom(text);
  if (!clean.trim()) return { delimiter: ',', headers: [], rows: [] };
  const delimiter = explicitDelimiter || detectDelimiter(clean);

  const records = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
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
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c !== '')) records.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) records.push(row);
  }

  if (!records.length) return { delimiter, headers: [], rows: [] };
  const headers = records[0];
  const rows = records.slice(1);
  return { delimiter, headers, rows };
}

export const CSV_PARSER_VERSION = 3;

const COLUMN_HINTS = {
  dex: [
    'pokemon number', 'numero do pokemon', 'numero de pokemon', 'numero pokemon',
    'pokedex number', 'pokedex nr', 'pokedex id', 'pokedex',
    'dex number', 'dex nr', 'dex id', 'dex',
    'nr', 'no', 'number', 'numero', 'nº', 'n°', 'id', '#',
  ],
  name: ['name', 'nome', 'nombre', 'nom', 'species', 'especie', 'art', 'pokemon'],
  nickname: ['nickname', 'apelido', 'spitzname', 'apodo', 'surnom'],
  cp: ['cp', 'pc', 'wp', 'combat power'],
  hp: ['hp', 'ps', 'kp', 'pv'],
  atk: [
    'atk iv', 'att iv', 'angr iv', 'ang iv', 'atq iv',
    'iv de ataque', 'iv ataque', 'iv atq', 'iv attaque',
    'att', 'atk', 'angr', 'ang', 'atq', 'attack', 'ataque', 'angriff', 'attaque', 'a',
  ],
  def: [
    'def iv', 'ver iv',
    'iv de defesa', 'iv defesa', 'iv def', 'iv defensa', 'iv defense',
    'def', 'ver', 'defense', 'defesa', 'defensa', 'verteidigung', 'd',
  ],
  sta: [
    'sta iv', 'ausd iv', 'hp iv', 'kp iv', 'ps iv', 'est iv',
    'iv de ps', 'iv ps', 'iv est', 'iv saude', 'iv salud', 'iv endurance',
    'sta', 'ausd', 'est', 'stamina', 'ausdauer', 'saude', 'salud', 'endurance', 's',
  ],
  ivPct: [
    'iv avg', 'iv avg %', 'avg iv', 'durchschn iv', 'durchschnitt iv',
    'iv medio', 'iv media', 'media iv', 'iv promedio', 'iv moyenne',
    'øiv', 'oiv', 'iv %', 'iv%', 'iv',
  ],
  level: [
    'level min', 'min level', 'nivel min', 'nivel minimo', 'niveau min',
    'level', 'lvl', 'nivel', 'niveau',
  ],
  caught: [
    'caught', 'owned', 'capturado', 'atrapado', 'tengo', 'tenho', 'registrado',
    'gefangen', 'besitz', 'have', 'registered', 'obtenido', 'attrape',
  ],
  shiny: ['shiny', 'brilhante', 'schillernd', 'variocolor', 'brillante', 'chromatique'],
  lucky: ['lucky', 'sortudo', 'glucks', 'glucks pokemon', 'con suerte', 'suerte', 'chanceux'],
  shadow: [
    'shadow/purified', 'crypto/erlostes', 'crypto/erlost', 'sombroso/purificado',
    'oscuro/purificado', 'obscur/purifie',
    'shadow', 'sombroso', 'crypto', 'oscuro', 'obscur',
  ],
  purified: [
    'shadow/purified', 'crypto/erlostes', 'crypto/erlost', 'sombroso/purificado',
    'oscuro/purificado', 'obscur/purifie',
    'purified', 'purificado', 'erlostes', 'erlost', 'purifie',
  ],
  favorite: ['favorite', 'favourite', 'favorito', 'favorit', 'fav', 'favori'],
  gender: ['gender', 'genero', 'geschlecht', 'genre'],
  form: ['form', 'forma', 'forme'],
  tags: ['tags', 'tag', 'etiquetas'],
};

function normHeader(h) {
  return normalizeText(h)
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTokenPhrase(normH, phrase) {
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(phrase)}($|[^a-z0-9])`);
  return re.test(normH);
}

function isLeagueCol(nh) {
  return /\((g|u|l|m|gl|ul|ll|ml)\)\s*$/i.test(nh);
}

function isDateCol(nh) {
  return (
    /\b(date|datum|data|fecha|time|zeit|hora|timestamp)\b/.test(nh) ||
    /(date|datum|timestamp)$/.test(nh)
  );
}

function isMoveCol(nh) {
  return (
    /\b(move|attacke|schnelle|sturmattacke|rapido|carregado|fast|quick|charge|charged|cargado|immediat|chargee)\b/.test(nh) ||
    /attacke$/.test(nh)
  );
}

function isIndexCol(nh) {
  return /^(index|indice|row|row id|row number|idx|line|linha|zeile)$/.test(nh);
}

function isNumericDexColumn(rows, colIdx) {
  if (!Array.isArray(rows) || !rows.length || colIdx < 0) return false;
  let checked = 0;
  let numeric = 0;
  for (let i = 0; i < rows.length && checked < 30; i++) {
    const raw = String(rows[i]?.[colIdx] ?? '').trim();
    if (!raw) continue;
    checked++;
    if (/^#?\d{1,4}$/.test(raw)) {
      const n = parseInt(raw.replace('#', ''), 10);
      if (n >= 1 && n <= 2000) numeric++;
    }
  }
  return checked > 0 && numeric / checked >= 0.7;
}

function isDateDataColumn(rows, colIdx) {
  if (!Array.isArray(rows) || !rows.length || colIdx < 0) return false;
  let checked = 0;
  let dateLike = 0;
  for (let i = 0; i < rows.length && checked < 30; i++) {
    const raw = String(rows[i]?.[colIdx] ?? '').trim();
    if (!raw) continue;
    checked++;
    if (/^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}/.test(raw)) dateLike++;
  }
  return checked > 0 && dateLike / checked >= 0.5;
}

function matchHeader(normHeaders, field) {
  const hints = COLUMN_HINTS[field] || [];
  const allowed = (nh) => {
    if (!nh || isLeagueCol(nh) || isDateCol(nh) || isMoveCol(nh)) return false;
    if (field === 'dex' && isIndexCol(nh)) return false;
    return true;
  };
  // Exact match first
  for (const hint of hints) {
    const idx = normHeaders.findIndex((nh) => allowed(nh) && nh === hint);
    if (idx !== -1) return idx;
  }
  // Word-boundary phrase match for multi-char hints (avoids matching 'dex' inside 'index' or 'sta' inside 'staub')
  for (const hint of hints) {
    if (hint.length < 3) continue;
    const idx = normHeaders.findIndex((nh) => allowed(nh) && hasTokenPhrase(nh, hint));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function detectCSVFormat(headers, rows = []) {
  const normHeaders = headers.map(normHeader);
  const hasExact = (phrase) => normHeaders.some((h) => h === phrase);
  const hasPrimaryToken = (phrase) =>
    normHeaders.some(
      (h) => !isLeagueCol(h) && !isDateCol(h) && !isMoveCol(h) && !isIndexCol(h) && hasTokenPhrase(h, phrase)
    );
  const hasAny = (phrase) => normHeaders.some((h) => h === phrase || hasTokenPhrase(h, phrase));

  const mapping = {};
  for (const field of Object.keys(COLUMN_HINTS)) {
    mapping[field] = matchHeader(normHeaders, field);
  }

  // Fallback for IV %: match any remaining IV column not already used for atk/def/sta
  if (mapping.ivPct === -1) {
    const idx = normHeaders.findIndex(
      (h, i) =>
        !isLeagueCol(h) &&
        !isDateCol(h) &&
        !isMoveCol(h) &&
        i !== mapping.atk &&
        i !== mapping.def &&
        i !== mapping.sta &&
        hasTokenPhrase(h, 'iv')
    );
    if (idx !== -1) mapping.ivPct = idx;
  }

  // Guard against catch-date columns accidentally matched as boolean 'caught'
  if (mapping.caught >= 0 && isDateDataColumn(rows, mapping.caught)) {
    mapping.caught = -1;
  }

  const hasLeagueCols = normHeaders.some(isLeagueCol);
  const hasIndexHeader = normHeaders.some(isIndexCol);

  let format = 'custom';
  if (
    hasExact('pokemon number') ||
    hasExact('numero do pokemon') ||
    hasExact('numero de pokemon') ||
    hasExact('iv avg') ||
    hasExact('durchschn iv') ||
    hasExact('durchschnitt iv') ||
    hasExact('iv medio') ||
    hasExact('media iv') ||
    hasExact('iv promedio') ||
    hasExact('iv moyenne') ||
    hasExact('shadow/purified') ||
    hasExact('crypto/erlostes') ||
    hasExact('sombroso/purificado') ||
    hasExact('oscuro/purificado') ||
    hasExact('obscur/purifie') ||
    hasAny('scandatum') ||
    hasExact('scan date') ||
    hasExact('data da leitura') ||
    (hasExact('atk iv') && hasExact('def iv')) ||
    (hasExact('angr iv') && hasExact('ver iv')) ||
    (hasLeagueCols && (hasIndexHeader || mapping.cp >= 0)) ||
    (hasIndexHeader && mapping.form >= 0 && mapping.atk >= 0 && mapping.def >= 0 && mapping.sta >= 0)
  ) {
    format = 'pokegenie';
  } else if (
    hasExact('nr') &&
    (hasExact('att') || hasExact('ang') || hasExact('cp') || hasExact('wp') || hasExact('pc') || hasExact('øiv') || hasAny('calcy'))
  ) {
    format = 'calcyiv';
  } else if (
    hasPrimaryToken('dex') ||
    hasPrimaryToken('pokedex') ||
    hasPrimaryToken('capturado') ||
    hasPrimaryToken('caught') ||
    hasPrimaryToken('owned') ||
    hasPrimaryToken('gefangen') ||
    hasPrimaryToken('registrado')
  ) {
    format = 'simple';
  }

  // Localized Poke Genie (e.g. German/PT/FR/ES) exports the Dex # column as "Pokemon" alongside "Name"
  if (mapping.dex === -1) {
    const pokemonCol = normHeaders.findIndex(
      (h) => !isLeagueCol(h) && !isDateCol(h) && (h === 'pokemon' || h === 'pokemon nr' || h === 'pokemon id')
    );
    if (pokemonCol !== -1) {
      const numericData = isNumericDexColumn(rows, pokemonCol);
      const separateFromName = mapping.name !== -1 && mapping.name !== pokemonCol;
      if (numericData || (rows.length === 0 && separateFromName && (format === 'pokegenie' || hasIndexHeader))) {
        mapping.dex = pokemonCol;
        if (mapping.name === pokemonCol) mapping.name = -1;
      }
    }
  }

  return { format, mapping };
}

function parseBooleanValue(val) {
  if (val === undefined || val === null) return false;
  const n = normalizeText(val);
  if (!n || ['0', 'false', 'no', 'nao', 'nein', 'n', '-', 'missing', 'faltando'].includes(n)) return false;
  if (['1', 'true', 'yes', 'sim', 'si', 'ja', 'y', 's', 'j', 'x', 'ok', 'caught', 'owned', 'shiny', 'lucky', 'shadow'].includes(n)) {
    return true;
  }
  return n.length > 0 && !Number.isNaN(Number(n)) ? Number(n) > 0 : false;
}

function cleanSpeciesCandidate(rawName) {
  return String(rawName ?? '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(alolan|galarian|hisuian|paldean|alola|galar|hisui|paldea|shadow|sombroso|crypto|oscuro|purified|purificado|mega|primal|dynamax|dinamax|gigantamax|gigamax|costume|shiny|brilhante|schillernd|variocolor|brillante|normal|apex|origin|altered|incarnate|therian|zen|crowned|hero|rainy|sunny|snowy|frost|heat|wash|fan|mow)\b/gi, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveSpecies(dexRaw, nameRaw, pokedex) {
  const dexNum = parseInt(String(dexRaw ?? '').replace(/[^\d]/g, ''), 10);
  const { byId, byName } = getSpeciesIndex(pokedex);
  if (Number.isInteger(dexNum) && byId.has(dexNum)) {
    return byId.get(dexNum);
  }

  if (!nameRaw) return null;
  const exact = normalizeText(nameRaw);
  if (byName.has(exact)) return byName.get(exact);
  const cleaned = normalizeText(cleanSpeciesCandidate(nameRaw));
  if (cleaned && byName.has(cleaned)) return byName.get(cleaned);
  return null;
}

function parseIvNumber(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = parseFloat(String(raw).replace('%', '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function readRows(rows, mapping, pokedex) {
  const entries = [];
  const get = (row, field) => {
    const idx = mapping[field];
    return idx !== undefined && idx >= 0 ? row[idx] ?? '' : '';
  };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const dexRaw = get(row, 'dex');
    const nameRaw = get(row, 'name');
    const sp = resolveSpecies(dexRaw, nameRaw, pokedex);
    const dex = sp ? sp.id : parseInt(String(dexRaw).replace(/[^\d]/g, ''), 10) || null;
    const rawCaught = mapping.caught >= 0 ? get(row, 'caught') : '1';
    const caught = mapping.caught >= 0 ? parseBooleanValue(rawCaught) : true;

    const cpRaw = parseInt(String(get(row, 'cp')).replace(/[^\d]/g, ''), 10);
    const cp = Number.isInteger(cpRaw) && cpRaw > 0 ? cpRaw : null;

    const atk = parseIvNumber(get(row, 'atk'));
    const def = parseIvNumber(get(row, 'def'));
    const sta = parseIvNumber(get(row, 'sta'));
    let ivPct = parseIvNumber(get(row, 'ivPct'));
    if (ivPct === null && atk !== null && def !== null && sta !== null) {
      ivPct = Math.round(((atk + def + sta) / 45) * 1000) / 10;
    }

    const shinyRaw = get(row, 'shiny');
    const luckyRaw = get(row, 'lucky');
    const shadowRaw = get(row, 'shadow');
    const purifiedRaw = get(row, 'purified');
    const favRaw = get(row, 'favorite');
    const formRaw = get(row, 'form');

    const sameShadowCol = mapping.shadow >= 0 && mapping.shadow === mapping.purified;
    const isShadowText = (v) => /shadow|sombroso|crypto|oscuro|obscur/i.test(String(v));
    const isPurifiedText = (v) => /purified|purificado|erl[oö]st|purifi[eé]/i.test(String(v));
    const shadowTrim = String(shadowRaw ?? '').trim();
    const purifiedTrim = String(purifiedRaw ?? '').trim();

    // Poke Genie encodes combined Shadow/Purified columns numerically: 0 = normal, 1 = shadow, 2 = purified
    const shadowFlag = sameShadowCol
      ? shadowTrim === '1' || isShadowText(shadowTrim) || isShadowText(formRaw)
      : parseBooleanValue(shadowRaw) || isShadowText(shadowTrim) || isShadowText(formRaw);
    const purifiedFlag = sameShadowCol
      ? purifiedTrim === '2' || isPurifiedText(purifiedTrim) || isPurifiedText(formRaw)
      : parseBooleanValue(purifiedRaw) || isPurifiedText(purifiedTrim) || isPurifiedText(shadowTrim) || isPurifiedText(formRaw);

    const entry = {
      rowIdx: i,
      dex,
      species: sp,
      nameEn: sp ? sp.en : nameRaw || (dex ? `#${dex}` : '?'),
      gen: sp ? sp.gen : null,
      types: sp ? sp.t : [],
      nickname: get(row, 'nickname'),
      cp,
      atk,
      def,
      sta,
      ivPct,
      caught,
      shiny: parseBooleanValue(shinyRaw),
      lucky: parseBooleanValue(luckyRaw),
      shadow: shadowFlag && !purifiedFlag,
      purified: purifiedFlag,
      favorite: parseBooleanValue(favRaw),
      form: get(row, 'form'),
      tags: get(row, 'tags'),
    };
    entries.push(entry);
  }
  return entries;
}

/**
 * The person's collection: the rows of the CSV plus the Pokémon typed in the app.
 * @param {object[]} [typedList] see typedPokemon.js
 */
export function normalizeCollection(rows, mapping, pokedex, typedList = []) {
  const entries = mergeTyped(readRows(rows, mapping, pokedex), typedList, pokedex);
  const countByDex = new Map();
  const ownedDexSet = new Set();
  const shinyDexSet = new Set();
  const luckyDexSet = new Set();
  const hundoDexSet = new Set();
  const highIvDexSet = new Set(); // >= 82% or 3*/4*

  for (const entry of entries) {
    const { dex, caught, ivPct } = entry;
    if (dex && caught) {
      ownedDexSet.add(dex);
      countByDex.set(dex, (countByDex.get(dex) || 0) + 1);
      if (entry.shiny) shinyDexSet.add(dex);
      if (entry.lucky) luckyDexSet.add(dex);
      if (ivPct !== null && ivPct >= 99.5) hundoDexSet.add(dex);
      if (ivPct !== null && ivPct >= 82) highIvDexSet.add(dex);
    }
  }

  let duplicateCount = 0;
  const duplicateDexIds = [];
  for (const [dex, count] of countByDex.entries()) {
    if (count > 1) {
      duplicateCount += count - 1;
      duplicateDexIds.push(dex);
    }
  }

  return {
    entries,
    stats: {
      totalRows: entries.length,
      ownedRows: entries.filter((e) => e.caught).length,
      uniqueSpecies: ownedDexSet.size,
      shinyCount: entries.filter((e) => e.caught && e.shiny).length,
      shinySpeciesCount: shinyDexSet.size,
      hundoCount: entries.filter((e) => e.caught && e.ivPct !== null && e.ivPct >= 99.5).length,
      shadowCount: entries.filter((e) => e.caught && e.shadow).length,
      duplicateCount,
      hasIvData: entries.some((e) => e.ivPct !== null),
      // Without a CSV every Pokémon was typed, so the shiny ones are known.
      hasShinyData: rows.length ? mapping.shiny >= 0 : true,
    },
    ownedDexIds: [...ownedDexSet].sort((a, b) => a - b),
    shinyDexIds: [...shinyDexSet].sort((a, b) => a - b),
    luckyDexIds: [...luckyDexSet].sort((a, b) => a - b),
    hundoDexIds: [...hundoDexSet].sort((a, b) => a - b),
    duplicateDexIds: duplicateDexIds.sort((a, b) => a - b),
    highIvDexIds: [...highIvDexSet].sort((a, b) => a - b),
  };
}

function inRegion(id, region) {
  const reg = REGIONS[region];
  return !reg || (id >= reg.min && id <= reg.max);
}

function dexTermsFromIds(ids) {
  return compressDexIds(ids).map((r) => ({ kind: 'dex', min: r.min, max: r.max }));
}

// Mythical Pokémon cannot be traded, except Meltan and Melmetal.
const TRADABLE_MYTHICALS = new Set([808, 809]);

/** Species you still need that another player is able to trade to you. */
export function getTradeWishlistIds(collection, pokedex, { kind = 'species', region = 'all' } = {}) {
  const have = new Set(kind === 'shiny' ? collection.shinyDexIds : collection.ownedDexIds);
  return pokedex
    .filter((sp) => !have.has(sp.id) && inRegion(sp.id, region) && (!sp.myth || TRADABLE_MYTHICALS.has(sp.id)))
    .map((sp) => sp.id);
}

/**
 * Search for a friend to paste in their own storage: it finds what they can trade to you.
 * Leaves out Pokémon the game does not let them trade (already traded or shadow).
 */
export function buildTradeWishlistQuery(collection, pokedex, options = {}) {
  const ids = getTradeWishlistIds(collection, pokedex, options);
  if (!ids.length) return { mode: 'storage', clauses: [] };
  const clauses = [{ terms: dexTermsFromIds(ids) }];
  if (options.kind === 'shiny') clauses.push({ terms: [{ kind: 'keyword', key: 'shiny' }] });
  clauses.push(
    { terms: [{ kind: 'keyword', key: 'traded', negated: true }] },
    { terms: [{ kind: 'keyword', key: 'shadow', negated: true }] }
  );
  return { mode: 'storage', clauses };
}

function speciesTermsFromIds(ids, pokedex, { useFamily = false } = {}) {
  const { byId } = getSpeciesIndex(pokedex);
  if (useFamily) {
    const seenFams = new Set();
    const terms = [];
    for (const id of ids) {
      const sp = byId.get(id);
      if (!sp) continue;
      if (seenFams.has(sp.fam)) continue;
      seenFams.add(sp.fam);
      terms.push({ kind: 'species', value: sp.en, family: true });
    }
    return terms;
  }
  return dexTermsFromIds(ids);
}

export function buildOwnedSpeciesQuery(collection, pokedex, { useFamily = false } = {}) {
  const terms = speciesTermsFromIds(collection.ownedDexIds, pokedex, { useFamily });
  return { mode: 'storage', clauses: terms.length ? [{ terms }] : [] };
}

export function buildMissingShinyQuery(collection, pokedex, { region = 'all', ownedOnly = false } = {}) {
  const shinies = new Set(collection.shinyDexIds);
  const owned = new Set(collection.ownedDexIds);
  const ids = pokedex
    .filter((sp) => {
      if (shinies.has(sp.id)) return false;
      if (ownedOnly && !owned.has(sp.id)) return false;
      return inRegion(sp.id, region);
    })
    .map((sp) => sp.id);

  const terms = dexTermsFromIds(ids);
  return { mode: 'storage', clauses: terms.length ? [{ terms }] : [] };
}

export function buildDuplicateCleanupQuery(collection) {
  const dupSet = new Set(collection.duplicateDexIds);
  const highSet = new Set(collection.highIvDexIds);
  // With IV data, only touch species where a strong copy stays behind.
  const targetIds = collection.stats.hasIvData
    ? [...dupSet].filter((id) => highSet.has(id))
    : [...dupSet];

  if (!targetIds.length) return { mode: 'storage', clauses: [] };
  const dexTerms = dexTermsFromIds(targetIds);
  return {
    mode: 'storage',
    clauses: [
      { terms: dexTerms },
      { terms: [{ kind: 'star', value: '0*' }, { kind: 'star', value: '1*' }, { kind: 'star', value: '2*' }] },
      { terms: [{ kind: 'keyword', key: 'shiny', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'lucky', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'shadow', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'favorite', negated: true }] },
    ],
  };
}

export function buildSelectedRowsQuery(selectedEntries, pokedex, { mode = 'dex' } = {}) {
  const valid = selectedEntries.filter((e) => e.dex);
  if (!valid.length) return { mode: 'storage', clauses: [] };

  if (mode === 'family') {
    const ids = valid.map((e) => e.dex);
    return { mode: 'storage', clauses: [{ terms: speciesTermsFromIds(ids, pokedex, { useFamily: true }) }] };
  }
  if (mode === 'cpExact') {
    const withCp = valid.filter((e) => e.cp);
    if (withCp.length === 1) {
      const e = withCp[0];
      return {
        mode: 'storage',
        clauses: [
          { terms: [{ kind: 'dex', min: e.dex, max: e.dex }] },
          { terms: [{ kind: 'range', key: 'cp', min: e.cp, max: e.cp }] },
        ],
      };
    }
    const dexTerms = dexTermsFromIds(valid.map((e) => e.dex));
    const cpTerms = [...new Set(withCp.map((e) => e.cp))].sort((a, b) => a - b).map((cp) => ({
      kind: 'range',
      key: 'cp',
      min: cp,
      max: cp,
    }));
    const clauses = [{ terms: dexTerms }];
    if (cpTerms.length) clauses.push({ terms: cpTerms });
    return { mode: 'storage', clauses };
  }
  const dexTerms = dexTermsFromIds(valid.map((e) => e.dex));
  return { mode: 'storage', clauses: [{ terms: dexTerms }] };
}

export function getDisplayName(entry, nameLang) {
  return entry.species ? getSpeciesName(entry.species, nameLang) : entry.nameEn;
}

export const SAMPLE_POKEDEX_CSV = `Dex,Name,CP,Atk IV,Def IV,Sta IV,Caught,Shiny,Lucky,Shadow,Favorite
1,Bulbasaur,842,14,15,13,yes,no,no,no,no
4,Charmander,695,12,11,14,yes,yes,no,no,yes
6,Charizard,2889,15,15,15,yes,yes,yes,no,yes
6,Charizard,1452,3,10,8,yes,no,no,no,no
7,Squirtle,520,8,12,10,yes,no,no,no,no
25,Pikachu,712,15,14,15,yes,yes,no,no,yes
25,Pikachu,410,4,6,5,yes,no,no,no,no
94,Gengar,2540,14,13,15,yes,no,no,true,yes
130,Gyarados,3200,15,15,14,yes,yes,no,no,yes
133,Eevee,650,15,15,15,yes,no,no,no,yes
149,Dragonite,3792,15,15,15,yes,no,yes,no,yes
149,Dragonite,2100,6,7,5,yes,no,no,no,no
150,Mewtwo,4178,15,14,15,yes,no,no,yes,yes
248,Tyranitar,3645,15,13,15,yes,no,no,no,yes
248,Tyranitar,1880,5,8,4,yes,no,no,no,no
257,Blaziken,2490,1,14,15,yes,no,no,no,no
282,Gardevoir,2950,14,15,14,yes,yes,no,no,yes
376,Metagross,3790,15,15,15,yes,yes,no,no,yes
445,Garchomp,3962,15,15,14,yes,no,no,no,yes
448,Lucario,2690,15,14,14,yes,yes,no,no,yes
658,Greninja,2488,0,15,14,yes,yes,no,no,yes
887,Dragapult,3120,13,14,15,yes,no,no,no,no`;

export function getTemplateCSV(type = 'simple', uiLang = 'pt') {
  if (type === 'pokegenie') {
    return `Index,Name,Form,Pokemon Number,Gender,CP,HP,Atk IV,Def IV,Sta IV,IV Avg,Level Min,Shadow/Purified,Favorite,Shiny,Lucky
1,Bulbasaur,Normal,1,M,842,102,14,15,13,93.3,27,,0,0,0
2,Charizard,Normal,6,M,2889,153,15,15,15,100.0,35,,1,1,1
3,Gengar,Normal,94,F,2540,128,14,13,15,93.3,31,Shadow,1,0,0`;
  }
  const text = {
    pt: { header: 'Dex,Nome,Capturado,Brilhante,Sortudo', yes: 'sim', no: 'nao' },
    en: { header: 'Dex,Name,Caught,Shiny,Lucky', yes: 'yes', no: 'no' },
    es: { header: 'Dex,Nombre,Capturado,Variocolor,Suerte', yes: 'si', no: 'no' },
    de: { header: 'Nr,Name,Gefangen,Schillernd,Glücks', yes: 'ja', no: 'nein' },
  };
  const { header, yes, no } = text[uiLang] ?? text.en;
  const german = uiLang === 'de';
  return `${header}
1,${german ? 'Bisasam' : 'Bulbasaur'},${yes},${no},${no}
4,${german ? 'Glumanda' : 'Charmander'},${yes},${yes},${no}
6,${german ? 'Glurak' : 'Charizard'},${yes},${yes},${yes}
25,Pikachu,${yes},${no},${no}
150,${german ? 'Mewtu' : 'Mewtwo'},${no},${no},${no}`;
}

