import {
  IV_STATS,
  KEYWORD_ALIASES,
  KEYWORDS,
  MOVE_KEYWORDS,
  MOVE_NAMES,
  RANGES,
  REGIONS,
  SHORTCUT_WARNINGS,
  STARS,
  SUPPORTED_LANGS,
  TYPES,
  baseLang,
  localized,
} from '../data/keywords.js';
import { t } from '../data/i18n.js';

export function normalizeText(str) {
  return String(str ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u00b4`]/g, "'");
}

export function createEmptyState(mode = 'storage') {
  return { mode, clauses: [] };
}

export function formatRange(min, max) {
  const hasMin = min !== '' && min !== null && min !== undefined && !Number.isNaN(Number(min));
  const hasMax = max !== '' && max !== null && max !== undefined && !Number.isNaN(Number(max));
  if (!hasMin && !hasMax) return '';

  let lo = hasMin ? Number(min) : null;
  let hi = hasMax ? Number(max) : null;

  if (lo !== null && hi !== null) {
    if (lo > hi) [lo, hi] = [hi, lo];
    return lo === hi ? `${lo}` : `${lo}-${hi}`;
  }
  if (lo !== null) return `${lo}-`;
  return `-${hi}`;
}

export function compressDexIds(ids) {
  const unique = [...new Set(ids.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))].sort(
    (a, b) => a - b
  );
  if (!unique.length) return [];
  const ranges = [];
  let start = unique[0];
  let end = unique[0];
  for (let i = 1; i < unique.length; i++) {
    if (unique[i] === end + 1) {
      end = unique[i];
    } else {
      ranges.push({ min: start, max: end });
      start = unique[i];
      end = unique[i];
    }
  }
  ranges.push({ min: start, max: end });
  return ranges;
}

export function formatDexRangesString(ids) {
  return compressDexIds(ids)
    .map((r) => formatRange(r.min, r.max))
    .join(',');
}

function getLocalizedEntry(map, key, lang) {
  return localized(map[key], lang) ?? key;
}

const speciesIndexCache = new WeakMap();

/** Species name as the game writes it in a language. Entries only store names that differ from English. */
export function getSpeciesName(sp, lang) {
  return localized(sp, lang);
}

// Lookup tables for a Pokédex array, built once per array and reused.
// byName keeps the first species (in Dex order) that uses a name in any language.
export function getSpeciesIndex(pokedex) {
  let index = speciesIndexCache.get(pokedex);
  if (index) return index;
  const byId = new Map();
  const byName = new Map();
  const entries = [];
  for (const sp of pokedex) {
    const names = [...new Set(SUPPORTED_LANGS.map((lang) => normalizeText(getSpeciesName(sp, lang))))];
    byId.set(sp.id, sp);
    for (const name of names) if (!byName.has(name)) byName.set(name, sp);
    entries.push({ sp, names });
  }
  index = { byId, byName, entries };
  speciesIndexCache.set(pokedex, index);
  return index;
}

function lookupSpeciesByAnyName(name, pokedex) {
  if (!pokedex || !name) return null;
  return getSpeciesIndex(pokedex).byName.get(normalizeText(name)) ?? null;
}

/** Autocomplete: Dex number or part of a name in any language, names that start with the text first. */
export function searchSpecies(text, pokedex, limit = 10) {
  const query = normalizeText(text).replace(/^#/, '');
  if (!query) return [];
  const starts = [];
  const contains = [];
  for (const { sp, names } of getSpeciesIndex(pokedex).entries) {
    if (String(sp.id) === query || names.some((name) => name.startsWith(query))) starts.push(sp);
    else if (names.some((name) => name.includes(query))) contains.push(sp);
  }
  return [...starts, ...contains].slice(0, limit);
}

/** Autocomplete label: the name in the game language, plus the name in another language when that is what matched. */
export function getSpeciesLabel(sp, nameLang, text = '') {
  const name = getSpeciesName(sp, nameLang);
  const query = normalizeText(text);
  if (!query || normalizeText(name).includes(query)) return name;
  const matched = SUPPORTED_LANGS.map((lang) => getSpeciesName(sp, lang)).find((n) => normalizeText(n).includes(query));
  return matched ? `${name} · ${matched}` : name;
}

export function localizeSpeciesName(name, lang, pokedex) {
  const sp = lookupSpeciesByAnyName(name, pokedex);
  return sp ? getSpeciesName(sp, lang) : name;
}

export function serializeTerm(term, lang = 'en', pokedex = null) {
  if (!term) return '';
  const neg = term.negated ? '!' : '';

  switch (term.kind) {
    case 'keyword': {
      const word = getLocalizedEntry(KEYWORDS, term.key, lang);
      return `${neg}${word}`;
    }
    case 'range': {
      const word = getLocalizedEntry(RANGES, term.key, lang);
      const r = formatRange(term.min, term.max);
      return `${neg}${word}${r}`;
    }
    case 'iv': {
      const stat = getLocalizedEntry(IV_STATS, term.key, lang);
      const r = formatRange(term.min, term.max);
      if (!r) return '';
      return `${neg}${r}${stat}`;
    }
    case 'type': {
      const typeWord = getLocalizedEntry(TYPES, term.key, lang);
      const prefix = term.prefix || '';
      return `${neg}${prefix}${typeWord}`;
    }
    case 'star': {
      return `${neg}${term.value}`;
    }
    case 'dex': {
      const r = formatRange(term.min, term.max);
      return r ? `${neg}${r}` : '';
    }
    case 'species': {
      const fam = term.family ? '+' : '';
      const rawName = String(term.value || '').trim();
      if (!rawName) return '';
      const locName = pokedex ? localizeSpeciesName(rawName, lang, pokedex) : rawName;
      return `${neg}${fam}${locName}`;
    }
    case 'move': {
      const slot = term.slot ? String(term.slot) : '';
      const val = String(term.value || '').trim();
      const lower = normalizeText(val);
      if (term.moveFlag && MOVE_KEYWORDS[term.moveFlag]) {
        return `${neg}@${slot}${localized(MOVE_KEYWORDS[term.moveFlag], lang)}`;
      }
      if (term.moveType && TYPES[term.moveType]) {
        return `${neg}@${slot}${localized(TYPES[term.moveType], lang)}`;
      }
      if (MOVE_NAMES[lower]) return `${neg}@${slot}${localized(MOVE_NAMES[lower], lang)}`;
      if (lower === '3move' || lower === '2move' || lower === '1move' || lower === '4move' || lower === 'mov' || lower === 'move') {
        return `${neg}@${slot}${val}`;
      }
      return val ? `${neg}@${slot}${val}` : '';
    }
    case 'tag': {
      const hash = term.noHash ? '' : '#';
      return `${neg}${hash}${term.value || ''}`;
    }
    case 'raw':
    default:
      return `${neg}${term.value || ''}`;
  }
}

export function serializeQuery(state, lang = 'en', pokedex = null) {
  if (!state || !Array.isArray(state.clauses)) return '';
  return state.clauses
    .map((clause) =>
      (clause.terms || [])
        .map((term) => serializeTerm(term, lang, pokedex))
        .filter(Boolean)
        .join(',')
    )
    .filter(Boolean)
    .join('&');
}

export function tokenizeForHighlight(str) {
  if (!str) return [];
  const tokens = [];
  const re = /([&|,:;])/g;
  let lastIdx = 0;
  let m;
  while ((m = re.exec(str)) !== null) {
    if (m.index > lastIdx) {
      tokens.push(classifyToken(str.slice(lastIdx, m.index)));
    }
    const ch = m[1];
    tokens.push({
      type: ch === '&' || ch === '|' ? 'op-and' : 'op-or',
      text: ch,
    });
    lastIdx = m.index + ch.length;
  }
  if (lastIdx < str.length) {
    tokens.push(classifyToken(str.slice(lastIdx)));
  }
  return tokens;
}

function classifyToken(raw) {
  const trimmed = raw.trim();
  const isNeg = trimmed.startsWith('!');
  const body = isNeg ? trimmed.slice(1) : trimmed;
  if (!body) return { type: isNeg ? 'op-not' : 'text', text: raw };
  if (body.startsWith('@')) return { type: 'move', text: raw, neg: isNeg };
  if (body.startsWith('#')) return { type: 'tag', text: raw, neg: isNeg };
  if (/^[0-4]\*$/.test(body)) return { type: 'star', text: raw, neg: isNeg };
  if (/^\d+(-\d*)?$|^-?\d+$/.test(body)) return { type: 'range', text: raw, neg: isNeg };
  if (/[<>]/.test(body[0])) return { type: 'type-eff', text: raw, neg: isNeg };
  if (/^[a-zà-ÿ-]+(\d+(-\d*)?|-\d+)$/i.test(body) || /^(\d+(-\d*)?|-\d+)[a-zà-ÿ-]+$/i.test(body)) {
    return { type: 'range', text: raw, neg: isNeg };
  }
  return { type: isNeg ? 'negated' : 'text', text: raw, neg: isNeg };
}

// Build reverse lookup tables once for parsing/translating
function buildReverseLookup() {
  const kwMap = new Map(); // normalized -> [{ kind, key, lang }]
  const rangeMap = new Map();
  const ivMap = new Map();
  const typeMap = new Map();
  const moveKwMap = new Map();
  const moveNameMap = new Map();

  const add = (map, word, entry) => {
    const k = normalizeText(word);
    if (!map.has(k)) map.set(k, []);
    const arr = map.get(k);
    if (!arr.some((e) => e.kind === entry.kind && e.key === entry.key && e.lang === entry.lang)) {
      arr.push(entry);
    }
  };

  for (const [key, entry] of Object.entries(KEYWORDS)) {
    for (const lang of SUPPORTED_LANGS) {
      add(kwMap, localized(entry, lang), { kind: 'keyword', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(TYPES)) {
    for (const lang of SUPPORTED_LANGS) {
      add(typeMap, localized(entry, lang), { kind: 'type', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(RANGES)) {
    for (const lang of SUPPORTED_LANGS) {
      add(rangeMap, localized(entry, lang), { kind: 'range', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(IV_STATS)) {
    for (const lang of SUPPORTED_LANGS) {
      add(ivMap, localized(entry, lang), { kind: 'iv', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(MOVE_KEYWORDS)) {
    for (const lang of SUPPORTED_LANGS) {
      add(moveKwMap, localized(entry, lang), { kind: 'moveFlag', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(MOVE_NAMES)) {
    for (const lang of SUPPORTED_LANGS) {
      add(moveNameMap, localized(entry, lang), { kind: 'moveName', key, lang });
    }
  }
  for (const [alias, meta] of Object.entries(KEYWORD_ALIASES)) {
    if (meta.kind === 'keyword') add(kwMap, alias, meta);
    else if (meta.kind === 'range') add(rangeMap, alias, meta);
    else if (meta.kind === 'iv') add(ivMap, alias, meta);
  }

  // Longest first, so "countcandyxl" wins over "countcandy" and "count"
  const rangeKeys = [...rangeMap.keys()].sort((a, b) => b.length - a.length);

  return { kwMap, rangeMap, ivMap, typeMap, moveKwMap, moveNameMap, rangeKeys };
}

const REV = buildReverseLookup();

function parseRangeBounds(rangeStr) {
  if (!rangeStr) return { min: null, max: null };
  if (!rangeStr.includes('-')) {
    const n = Number(rangeStr);
    return Number.isNaN(n) ? { min: null, max: null } : { min: n, max: n };
  }
  const [a, b] = rangeStr.split('-');
  return {
    min: a !== '' ? Number(a) : null,
    max: b !== '' ? Number(b) : null,
  };
}

function pickCandidate(candidates, sourceLang) {
  if (!candidates || !candidates.length) return null;
  if (sourceLang && sourceLang !== 'auto') {
    const exact = candidates.find((c) => c.lang === sourceLang);
    if (exact) return exact;
  }
  return candidates[0];
}

// Picks the language that fits every recognized word. Each entry of `langSets` holds the
// languages one word exists in, so "planta" (PT and ES) next to "fuego" (ES) gives ES.
function resolveDetectedLang(langSets, sourceLang) {
  if (sourceLang !== 'auto' && !langSets.length) return sourceLang;
  const common = SUPPORTED_LANGS.filter((lang) => langSets.every((set) => set.has(lang)));
  if (!common.length) return 'mixed';
  if (common.includes(sourceLang)) return sourceLang;
  return common.includes('en') ? 'en' : common[0];
}

function speciesLangs(sp, name) {
  const norm = normalizeText(name);
  return new Set(SUPPORTED_LANGS.filter((lang) => normalizeText(getSpeciesName(sp, lang)) === norm));
}

function parseSingleTerm(rawPiece, sourceLang, pokedex, warnings, langSets) {
  const seen = (candidates) => langSets.push(new Set(candidates.map((c) => c.lang)));
  const original = rawPiece;
  const trimmed = rawPiece.trim();
  if (!trimmed) return null;

  let body = trimmed;
  let negated = false;
  if (body.startsWith('!')) {
    negated = true;
    if (body.length > 1 && /\s/.test(body[1])) {
      warnings.push({ code: 'spaceAfterBang', raw: original });
    }
    body = body.slice(1).trim();
  }
  if (!body) return null;

  // Tag
  if (body.startsWith('#')) {
    return { kind: 'tag', value: body.slice(1), negated };
  }

  // Stars 0*-4*
  if (/^[0-4]\*$/.test(body)) {
    return { kind: 'star', value: body, negated };
  }

  // Dex number or range
  if (/^\d+(-\d*)?$|^-?\d+$/.test(body) && body !== '-') {
    const { min, max } = parseRangeBounds(body);
    return { kind: 'dex', min, max, negated };
  }

  // Moves (@...)
  if (body.startsWith('@')) {
    let inner = body.slice(1);
    let slot = '';
    if (/^[1-4]/.test(inner)) {
      slot = inner[0];
      inner = inner.slice(1);
    }
    const normInner = normalizeText(inner);
    if (REV.moveKwMap.has(normInner)) {
      const c = pickCandidate(REV.moveKwMap.get(normInner), sourceLang);
      seen(REV.moveKwMap.get(normInner));
      return { kind: 'move', slot, moveFlag: c.key, value: inner, negated };
    }
    if (REV.typeMap.has(normInner)) {
      const c = pickCandidate(REV.typeMap.get(normInner), sourceLang);
      seen(REV.typeMap.get(normInner));
      return { kind: 'move', slot, moveType: c.key, value: inner, negated };
    }
    if (REV.moveNameMap.has(normInner)) {
      seen(REV.moveNameMap.get(normInner));
      return { kind: 'move', slot, value: REV.moveNameMap.get(normInner)[0].key, negated };
    }
    // Check shortcut warning e.g. @counter, @megahorn, @dynamax cannon
    const allShortcuts = sourceLang && sourceLang !== 'auto'
      ? SHORTCUT_WARNINGS[baseLang(sourceLang)] || []
      : Object.values(SHORTCUT_WARNINGS).flat();
    for (const sc of allShortcuts) {
      if (normInner.startsWith(sc) && normInner.length > sc.length) {
        warnings.push({ code: 'shortcut', word: sc });
        break;
      }
    }
    return { kind: 'move', slot, value: inner, negated };
  }

  // Type effectiveness (<type or >type)
  if (body.startsWith('<') || body.startsWith('>')) {
    const prefix = body[0];
    const typeNorm = normalizeText(body.slice(1));
    if (REV.typeMap.has(typeNorm)) {
      const c = pickCandidate(REV.typeMap.get(typeNorm), sourceLang);
      seen(REV.typeMap.get(typeNorm));
      return { kind: 'type', key: c.key, prefix, negated };
    }
  }

  // Family species (+name)
  if (body.startsWith('+')) {
    const spName = body.slice(1).trim();
    const sp = pokedex ? lookupSpeciesByAnyName(spName, pokedex) : null;
    if (sp) {
      langSets.push(speciesLangs(sp, spName));
      return { kind: 'species', value: sp.en, family: true, negated };
    }
    return { kind: 'species', value: spName, family: true, negated };
  }

  const normBody = normalizeText(body);

  // Exact keyword match (prioritize before ranges for words like `lucky`, `dynamax`, `mega`, `buddy`)
  if (REV.kwMap.has(normBody)) {
    const candidates = REV.kwMap.get(normBody);
    const c = pickCandidate(candidates, sourceLang);
    seen(candidates);
    return { kind: 'keyword', key: c.key, negated };
  }

  // Exact type match
  if (REV.typeMap.has(normBody)) {
    const candidates = REV.typeMap.get(normBody);
    const c = pickCandidate(candidates, sourceLang);
    seen(candidates);
    return { kind: 'type', key: c.key, prefix: '', negated };
  }

  // Prefix IV match e.g. 0-1attack, 4defense, -2kp, 3-angriffs-wert
  const ivPrefixMatch = normBody.match(/^(\d+(?:-\d*)?|-\d+)([a-z-]+)$/);
  if (ivPrefixMatch) {
    const [, rangePart, statPart] = ivPrefixMatch;
    if (REV.ivMap.has(statPart)) {
      const candidates = REV.ivMap.get(statPart);
      const c = pickCandidate(candidates, sourceLang);
      seen(candidates);
      const { min, max } = parseRangeBounds(rangePart);
      if (negated) warnings.push({ code: 'negatedIv' });
      return { kind: 'iv', key: c.key, min, max, negated };
    }
  }

  // Suffix range match e.g. cp-1500, wp2500-, age0-7, distância100-
  for (const rKey of REV.rangeKeys) {
    if (normBody.startsWith(rKey)) {
      const rest = normBody.slice(rKey.length);
      if (/^(\d+(-\d*)?|-\d+)$/.test(rest)) {
        const candidates = REV.rangeMap.get(rKey);
        const c = pickCandidate(candidates, sourceLang);
        seen(candidates);
        const { min, max } = parseRangeBounds(rest);
        return { kind: 'range', key: c.key, min, max, negated };
      }
    }
  }

  // Species name lookup in Pokédex
  if (pokedex) {
    const sp = lookupSpeciesByAnyName(body, pokedex);
    if (sp) {
      langSets.push(speciesLangs(sp, body));
      return { kind: 'species', value: sp.en, family: false, negated };
    }
  }

  // Shortcut warning for non-move words that start with mega/count/dynamax/gigantamax
  const scLang = sourceLang && sourceLang !== 'auto' ? sourceLang : 'en';
  for (const sc of SHORTCUT_WARNINGS[baseLang(scLang)] || []) {
    if (normBody.startsWith(sc) && normBody.length > sc.length && !/^\d/.test(normBody.slice(sc.length))) {
      warnings.push({ code: 'shortcut', word: sc });
      break;
    }
  }

  return { kind: 'raw', value: body, negated };
}

/**
 * Turns a search string into the query state the builder edits.
 * @param {'storage' | 'friends'} [defaultMode] mode to use when the words fit both screens
 */
export function parseSearchString(rawStr, sourceLang = 'auto', pokedex = null, defaultMode = 'storage') {
  const input = String(rawStr ?? '').trim();
  const warnings = [];
  const langSets = [];

  if (!input) {
    return { state: createEmptyState(defaultMode), detectedLang: 'unknown', warnings };
  }

  if (input.includes('(') || input.includes(')')) {
    warnings.push({ code: 'parens' });
  }

  const andParts = input.split(/[&|]/);
  const clauses = [];
  let hasFriendsTerm = false;
  let hasStorageOnlyTerm = false;

  for (const andPart of andParts) {
    const orParts = andPart.split(/[,;:]/);
    const terms = [];
    for (const piece of orParts) {
      const term = parseSingleTerm(piece, sourceLang, pokedex, warnings, langSets);
      if (!term) continue;
      terms.push(term);
      if (
        (term.kind === 'keyword' && KEYWORDS[term.key]?.group === 'friends') ||
        (term.kind === 'range' && term.key === 'friendlevel')
      ) {
        hasFriendsTerm = true;
      } else if (term.kind !== 'raw' && term.kind !== 'keyword') {
        hasStorageOnlyTerm = true;
      } else if (term.kind === 'keyword' && term.key !== 'lucky') {
        hasStorageOnlyTerm = true;
      }
    }
    if (terms.length) clauses.push({ terms });
  }

  // Deduplicate warnings
  const uniqueWarnings = [];
  const seenW = new Set();
  for (const w of warnings) {
    const key = JSON.stringify(w);
    if (!seenW.has(key)) {
      seenW.add(key);
      uniqueWarnings.push(w);
    }
  }

  const detectedLang = resolveDetectedLang(langSets, sourceLang);

  let mode = defaultMode;
  if (hasStorageOnlyTerm) mode = 'storage';
  else if (hasFriendsTerm) mode = 'friends';

  // The game uses the same word for a lucky Pokémon and a lucky friend.
  if (mode === 'friends') {
    for (const term of clauses.flatMap((clause) => clause.terms)) {
      if (term.kind === 'keyword' && term.key === 'lucky') term.key = 'luckyfriend';
    }
  }

  return {
    state: { mode, clauses },
    detectedLang,
    warnings: uniqueWarnings,
  };
}

export function translateSearchString(rawStr, targetLang, sourceLang = 'auto', pokedex = null) {
  const parsed = parseSearchString(rawStr, sourceLang, pokedex);
  return {
    output: serializeQuery(parsed.state, targetLang, pokedex),
    detectedLang: parsed.detectedLang,
    warnings: parsed.warnings,
    state: parsed.state,
  };
}

/** What a term means, in the interface language. Species names are in `nameLang`, as in the person's game. */
export function explainTerm(term, uiLang = 'pt', pokedex = null, nameLang = uiLang) {
  const neg = term.negated ? `${t(uiLang, 'explain.notPrefix')} ` : '';
  switch (term.kind) {
    case 'keyword':
      return `${neg}${t(uiLang, `keywords.${term.key}`)}`;
    case 'region':
      return `${neg}${t(uiLang, `regions.${term.key}`)}`;
    case 'range': {
      const r = formatRange(term.min, term.max);
      const label = localized(RANGES[term.key], uiLang) || term.key;
      return `${neg}${label.toUpperCase()} ${r}`;
    }
    case 'iv': {
      const r = formatRange(term.min, term.max);
      const stat = t(uiLang, `builder.ivs.${term.key === 'ivhp' ? 'ivhp' : term.key}`);
      return `${neg}${t(uiLang, 'explain.ivRange', { stat, range: r })}`;
    }
    case 'type': {
      const typeName = t(uiLang, `types.${term.key}`);
      if (term.prefix === '<') return `${neg}${t(uiLang, 'explain.weakTo', { type: typeName })}`;
      if (term.prefix === '>') return `${neg}${t(uiLang, 'explain.strongVs', { type: typeName })}`;
      return `${neg}${t(uiLang, 'explain.type', { type: typeName })}`;
    }
    case 'star':
      return `${neg}${t(uiLang, 'explain.stars', { val: term.value })}`;
    case 'dex':
      return `${neg}${t(uiLang, 'explain.dexRange', { range: formatRange(term.min, term.max) })}`;
    case 'species': {
      const loc = pokedex ? localizeSpeciesName(term.value, nameLang, pokedex) : term.value;
      return `${neg}${t(uiLang, term.family ? 'explain.family' : 'explain.species', { name: loc })}`;
    }
    case 'move': {
      const val = term.moveFlag
        ? `@${localized(MOVE_KEYWORDS[term.moveFlag], uiLang) || term.moveFlag}`
        : term.moveType
          ? t(uiLang, `types.${term.moveType}`)
          : localized(MOVE_NAMES[normalizeText(term.value)], uiLang) || term.value;
      if (term.slot) return `${neg}${t(uiLang, 'explain.moveSlot', { slot: term.slot, val })}`;
      return `${neg}${t(uiLang, 'explain.move', { val })}`;
    }
    case 'tag':
      if (!term.value) return `${neg}${t(uiLang, 'explain.anyTag')}`;
      return `${neg}${t(uiLang, 'explain.tag', { val: term.value })}`;
    default:
      return `${neg}${term.value}`;
  }
}

export function explainQuery(state, uiLang = 'pt', pokedex = null, nameLang = uiLang) {
  if (!state || !state.clauses || !state.clauses.length) return [];
  const orJoin = t(uiLang, 'explain.orJoin');
  return state.clauses
    .map((c) => (c.terms || []).map((term) => explainTerm(term, uiLang, pokedex, nameLang)).join(orJoin))
    .filter(Boolean);
}

const RANGE_KINDS = { range: RANGES, iv: IV_STATS };

function cleanBound(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Rebuilds a term from outside data (link, JSON backup) with known fields only, or returns null. */
export function sanitizeTerm(term) {
  if (!term || typeof term !== 'object') return null;
  const negated = Boolean(term.negated);
  const text = String(term.value ?? '').trim();
  switch (term.kind) {
    case 'keyword':
      return Object.hasOwn(KEYWORDS, term.key) ? { kind: 'keyword', key: term.key, negated } : null;
    case 'type':
      if (!Object.hasOwn(TYPES, term.key)) return null;
      return { kind: 'type', key: term.key, prefix: ['<', '>'].includes(term.prefix) ? term.prefix : '', negated };
    case 'star':
      return STARS.includes(term.value) ? { kind: 'star', value: term.value, negated } : null;
    case 'range':
    case 'iv':
    case 'dex': {
      if (term.kind !== 'dex' && !Object.hasOwn(RANGE_KINDS[term.kind], term.key)) return null;
      const min = cleanBound(term.min);
      const max = cleanBound(term.max);
      if (min === null && max === null) return null;
      return term.kind === 'dex'
        ? { kind: 'dex', min, max, negated }
        : { kind: term.kind, key: term.key, min, max, negated };
    }
    case 'species':
      return text ? { kind: 'species', value: text, family: Boolean(term.family), negated } : null;
    case 'move': {
      const slot = /^[1-4]$/.test(String(term.slot ?? '')) ? String(term.slot) : '';
      if (Object.hasOwn(MOVE_KEYWORDS, term.moveFlag ?? '')) {
        return { kind: 'move', slot, moveFlag: term.moveFlag, value: term.moveFlag, negated };
      }
      if (Object.hasOwn(TYPES, term.moveType ?? '')) {
        return { kind: 'move', slot, moveType: term.moveType, value: term.moveType, negated };
      }
      return text ? { kind: 'move', slot, value: text, negated } : null;
    }
    case 'tag':
      return term.noHash && !text ? null : { kind: 'tag', value: text, noHash: Boolean(term.noHash), negated };
    case 'raw':
      return text ? { kind: 'raw', value: text, negated } : null;
    default:
      return null;
  }
}

/** Validates a whole query from outside data. Returns null when it has no usable clause list. */
export function sanitizeState(state) {
  if (!state || !Array.isArray(state.clauses)) return null;
  const clauses = state.clauses
    .map((clause) => ({ terms: (Array.isArray(clause?.terms) ? clause.terms : []).map(sanitizeTerm).filter(Boolean) }))
    .filter((clause) => clause.terms.length);
  return { mode: state.mode === 'friends' ? 'friends' : 'storage', clauses };
}

export { REGIONS, KEYWORDS };
