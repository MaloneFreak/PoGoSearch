import { REGIONS } from '../data/keywords.js';
import { compressDexIds, localizeSpeciesName, normalizeText } from './queryEngine.js';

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

const COLUMN_HINTS = {
  dex: ['pokemon number', 'dex', 'pokedex', 'pokedex number', 'nr', 'no', 'number', 'numero', 'nº', 'id', '#'],
  name: ['name', 'pokemon', 'species', 'nome', 'especie', 'art'],
  nickname: ['nickname', 'apelido', 'spitzname'],
  cp: ['cp', 'pc', 'wp', 'combat power'],
  hp: ['hp', 'ps', 'kp'],
  atk: ['atk iv', 'att iv', 'att', 'atk', 'attack', 'ataque', 'ang', 'angriff', 'a'],
  def: ['def iv', 'def', 'defense', 'defesa', 'ver', 'verteidigung', 'd'],
  sta: ['sta iv', 'sta', 'hp iv', 'stamina', 'saude', 'kp iv', 's'],
  ivPct: ['iv avg', 'iv %', 'iv', 'iv%', 'avg iv', 'iv avg %'],
  level: ['level min', 'level', 'lvl', 'nivel'],
  caught: ['caught', 'owned', 'capturado', 'tenho', 'registrado', 'gefangen', 'besitz', 'have', 'registered'],
  shiny: ['shiny', 'brilhante', 'schillernd'],
  lucky: ['lucky', 'sortudo', 'glucks', 'glucks-pokemon'],
  shadow: ['shadow', 'sombroso', 'crypto', 'shadow/purified'],
  purified: ['purified', 'purificado', 'erlost'],
  favorite: ['favorite', 'favourite', 'favorito', 'favorit', 'fav'],
  gender: ['gender', 'genero', 'geschlecht'],
  form: ['form', 'forma'],
  tags: ['tags', 'tag', 'etiquetas'],
};

function matchHeader(headers, field) {
  const hints = COLUMN_HINTS[field] || [];
  const normHeaders = headers.map((h) => normalizeText(h));
  // Exact match first
  for (const hint of hints) {
    const idx = normHeaders.findIndex((nh) => nh === hint);
    if (idx !== -1) return idx;
  }
  // Substring match for multi-char hints
  for (const hint of hints) {
    if (hint.length < 3) continue;
    const idx = normHeaders.findIndex((nh) => nh.includes(hint));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function detectCSVFormat(headers) {
  const norm = headers.map((h) => normalizeText(h));
  const has = (name) => norm.some((h) => h === name || h.includes(name));

  let format = 'custom';
  if (has('pokemon number') || (has('atk iv') && has('def iv')) || has('iv avg')) {
    format = 'pokegenie';
  } else if (norm.includes('nr') && (norm.includes('att') || norm.includes('cp') || has('calcy'))) {
    format = 'calcyiv';
  } else if (
    has('dex') ||
    has('pokedex') ||
    has('capturado') ||
    has('caught') ||
    has('owned') ||
    has('gefangen') ||
    has('registrado')
  ) {
    format = 'simple';
  }

  const mapping = {};
  for (const field of Object.keys(COLUMN_HINTS)) {
    mapping[field] = matchHeader(headers, field);
  }
  // Calcy IV uses 'øiv' or 'iv' without colliding with 'atk iv'
  if (mapping.ivPct === -1) {
    const idx = norm.findIndex((h) => h.includes('iv'));
    if (idx !== -1 && idx !== mapping.atk && idx !== mapping.def && idx !== mapping.sta) {
      mapping.ivPct = idx;
    }
  }
  return { format, mapping };
}

function parseBooleanValue(val) {
  if (val === undefined || val === null) return false;
  const n = normalizeText(val);
  if (!n || ['0', 'false', 'no', 'nao', 'nein', 'n', '-', 'missing', 'faltando'].includes(n)) return false;
  if (['1', 'true', 'yes', 'sim', 'ja', 'y', 's', 'x', 'ok', 'caught', 'owned', 'shiny', 'lucky', 'shadow'].includes(n)) {
    return true;
  }
  return n.length > 0 && !Number.isNaN(Number(n)) ? Number(n) > 0 : false;
}

function cleanSpeciesCandidate(rawName) {
  return String(rawName ?? '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(alolan|galarian|hisuian|paldean|alola|galar|hisui|paldea|shadow|sombroso|crypto|purified|purificado|mega|primal|dynamax|dinamax|gigantamax|gigamax|costume|shiny|brilhante|schillernd|normal|apex|origin|altered|incarnate|therian|zen|crowned|hero|rainy|sunny|snowy|frost|heat|wash|fan|mow)\b/gi, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveSpecies(dexRaw, nameRaw, pokedex) {
  const dexNum = parseInt(String(dexRaw ?? '').replace(/[^\d]/g, ''), 10);
  const byId = new Map(pokedex.map((p) => [p.id, p]));
  if (Number.isInteger(dexNum) && byId.has(dexNum)) {
    return byId.get(dexNum);
  }

  if (!nameRaw) return null;
  const exact = normalizeText(nameRaw);
  const cleaned = normalizeText(cleanSpeciesCandidate(nameRaw));

  for (const sp of pokedex) {
    const en = normalizeText(sp.en);
    const de = normalizeText(sp.de);
    if (en === exact || de === exact) return sp;
  }
  if (cleaned) {
    for (const sp of pokedex) {
      const en = normalizeText(sp.en);
      const de = normalizeText(sp.de);
      if (en === cleaned || de === cleaned) return sp;
    }
  }
  return null;
}

function parseIvNumber(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = parseFloat(String(raw).replace('%', '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function normalizeCollection(rows, mapping, pokedex) {
  const entries = [];
  const countByDex = new Map();
  const ownedDexSet = new Set();
  const shinyDexSet = new Set();
  const luckyDexSet = new Set();
  const hundoDexSet = new Set();
  const highIvDexSet = new Set(); // >= 82% or 3*/4*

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
    const isShadowText = (v) => /shadow|sombroso|crypto/i.test(String(v));
    const isPurifiedText = (v) => /purified|purificado|erl[oö]st/i.test(String(v));

    const shadowFlag = sameShadowCol
      ? isShadowText(shadowRaw) || isShadowText(formRaw)
      : parseBooleanValue(shadowRaw) || isShadowText(shadowRaw) || isShadowText(formRaw);
    const purifiedFlag = sameShadowCol
      ? isPurifiedText(purifiedRaw) || isPurifiedText(formRaw)
      : parseBooleanValue(purifiedRaw) || isPurifiedText(purifiedRaw) || isPurifiedText(shadowRaw) || isPurifiedText(formRaw);

    const entry = {
      rowIdx: i,
      dex,
      nameEn: sp ? sp.en : nameRaw || (dex ? `#${dex}` : '?'),
      nameDe: sp ? sp.de : nameRaw || (dex ? `#${dex}` : '?'),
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
      shinyCount: entries.filter((e) => e.shiny).length,
      shinySpeciesCount: shinyDexSet.size,
      hundoCount: entries.filter((e) => e.ivPct !== null && e.ivPct >= 99.5).length,
      shadowCount: entries.filter((e) => e.shadow).length,
      duplicateCount,
      hasIvData: entries.some((e) => e.ivPct !== null),
    },
    ownedDexIds: [...ownedDexSet].sort((a, b) => a - b),
    shinyDexIds: [...shinyDexSet].sort((a, b) => a - b),
    luckyDexIds: [...luckyDexSet].sort((a, b) => a - b),
    hundoDexIds: [...hundoDexSet].sort((a, b) => a - b),
    duplicateDexIds: duplicateDexIds.sort((a, b) => a - b),
    highIvDexIds: [...highIvDexSet].sort((a, b) => a - b),
  };
}

function speciesTermsFromIds(ids, pokedex, { useFamily = false } = {}) {
  const byId = new Map(pokedex.map((p) => [p.id, p]));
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
  return compressDexIds(ids).map((r) => ({ kind: 'dex', min: r.min, max: r.max }));
}

export function buildOwnedSpeciesQuery(collection, pokedex, { useFamily = false } = {}) {
  const terms = speciesTermsFromIds(collection.ownedDexIds, pokedex, { useFamily });
  return { mode: 'storage', clauses: terms.length ? [{ terms }] : [] };
}

export function buildMissingDexQuery(collection, pokedex, { region = 'all', types = [] } = {}) {
  const owned = new Set(collection.ownedDexIds);
  const reg = region && region !== 'all' ? REGIONS[region] : null;
  const missingIds = pokedex
    .filter((sp) => {
      if (owned.has(sp.id)) return false;
      if (reg && (sp.id < reg.min || sp.id > reg.max)) return false;
      if (types.length && !types.some((tp) => sp.t.includes(tp))) return false;
      return true;
    })
    .map((sp) => sp.id);

  const terms = compressDexIds(missingIds).map((r) => ({ kind: 'dex', min: r.min, max: r.max }));
  return { mode: 'storage', clauses: terms.length ? [{ terms }] : [] };
}

export function buildMissingShinyQuery(collection, pokedex, { region = 'all', ownedOnly = false } = {}) {
  const shinies = new Set(collection.shinyDexIds);
  const owned = new Set(collection.ownedDexIds);
  const reg = region && region !== 'all' ? REGIONS[region] : null;
  const ids = pokedex
    .filter((sp) => {
      if (shinies.has(sp.id)) return false;
      if (ownedOnly && !owned.has(sp.id)) return false;
      if (reg && (sp.id < reg.min || sp.id > reg.max)) return false;
      return true;
    })
    .map((sp) => sp.id);

  const terms = compressDexIds(ids).map((r) => ({ kind: 'dex', min: r.min, max: r.max }));
  return { mode: 'storage', clauses: terms.length ? [{ terms }] : [] };
}

export function buildDuplicateCleanupQuery(collection) {
  const dupSet = new Set(collection.duplicateDexIds);
  const highSet = new Set(collection.highIvDexIds);
  const targetIds = highSet.size > 0
    ? [...dupSet].filter((id) => highSet.has(id))
    : [...dupSet];

  if (!targetIds.length) return { mode: 'storage', clauses: [] };
  const dexTerms = compressDexIds(targetIds).map((r) => ({ kind: 'dex', min: r.min, max: r.max }));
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
    const dexTerms = compressDexIds(valid.map((e) => e.dex)).map((r) => ({ kind: 'dex', min: r.min, max: r.max }));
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
  const dexTerms = compressDexIds(valid.map((e) => e.dex)).map((r) => ({ kind: 'dex', min: r.min, max: r.max }));
  return { mode: 'storage', clauses: [{ terms: dexTerms }] };
}

export function getDisplayName(entry, uiLang) {
  return uiLang === 'de' ? entry.nameDe : entry.nameEn;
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
  const header = uiLang === 'de'
    ? 'Nr,Name,Gefangen,Schillernd,Glücks'
    : uiLang === 'en'
      ? 'Dex,Name,Caught,Shiny,Lucky'
      : 'Dex,Nome,Capturado,Brilhante,Sortudo';
  const yes = uiLang === 'de' ? 'ja' : uiLang === 'en' ? 'yes' : 'sim';
  const no = uiLang === 'de' ? 'nein' : uiLang === 'en' ? 'no' : 'nao';
  return `${header}
1,${uiLang === 'de' ? 'Bisasam' : 'Bulbasaur'},${yes},${no},${no}
4,${uiLang === 'de' ? 'Glumanda' : 'Charmander'},${yes},${yes},${no}
6,${uiLang === 'de' ? 'Glurak' : 'Charizard'},${yes},${yes},${yes}
25,Pikachu,${yes},${no},${no}
150,${uiLang === 'de' ? 'Mewtu' : 'Mewtwo'},${no},${no},${no}`;
}

export { localizeSpeciesName };
