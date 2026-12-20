import {
  IV_STATS,
  KEYWORD_ALIASES,
  KEYWORDS,
  MOVE_KEYWORDS,
  RANGES,
  REGIONS,
  SHORTCUT_WARNINGS,
  SUPPORTED_LANGS,
  TYPES,
} from '../data/keywords.js';
import { t } from '../data/i18n.js';

export function normalizeText(str) {
  return String(str ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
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
  const entry = map[key];
  if (!entry) return key;
  return entry[lang] ?? entry.en ?? key;
}

const speciesIndexCache = new WeakMap();

// Lookup tables for a Pokédex array, built once per array and reused.
// byName keeps the first species (in Dex order) that uses a name in EN or DE.
export function getSpeciesIndex(pokedex) {
  let index = speciesIndexCache.get(pokedex);
  if (index) return index;
  const byId = new Map();
  const byName = new Map();
  const entries = [];
  for (const sp of pokedex) {
    const en = normalizeText(sp.en);
    const de = normalizeText(sp.de);
    byId.set(sp.id, sp);
    if (!byName.has(en)) byName.set(en, sp);
    if (!byName.has(de)) byName.set(de, sp);
    entries.push({ sp, en, de });
  }
  index = { byId, byName, entries };
  speciesIndexCache.set(pokedex, index);
  return index;
}

function lookupSpeciesByAnyName(name, pokedex) {
  if (!pokedex || !name) return null;
  return getSpeciesIndex(pokedex).byName.get(normalizeText(name)) ?? null;
}

export function localizeSpeciesName(name, lang, pokedex) {
  if (!pokedex || !name) return name;
  const sp = lookupSpeciesByAnyName(name, pokedex);
  if (!sp) return name;
  return lang === 'de' ? sp.de : sp.en;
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
        return `${neg}@${slot}${MOVE_KEYWORDS[term.moveFlag][lang]}`;
      }
      if (term.moveType && TYPES[term.moveType]) {
        return `${neg}@${slot}${TYPES[term.moveType][lang]}`;
      }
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
  if (/^[a-zà-ÿüöß-]+\d+(-\d*)?$/i.test(body) || /^\d+(-\d*)?[a-zà-ÿüöß-]+$/i.test(body)) {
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
      add(kwMap, entry[lang], { kind: 'keyword', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(TYPES)) {
    for (const lang of SUPPORTED_LANGS) {
      add(typeMap, entry[lang], { kind: 'type', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(RANGES)) {
    for (const lang of SUPPORTED_LANGS) {
      add(rangeMap, entry[lang], { kind: 'range', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(IV_STATS)) {
    for (const lang of SUPPORTED_LANGS) {
      add(ivMap, entry[lang], { kind: 'iv', key, lang });
    }
  }
  for (const [key, entry] of Object.entries(MOVE_KEYWORDS)) {
    for (const lang of SUPPORTED_LANGS) {
      add(moveKwMap, entry[lang], { kind: 'moveFlag', key, lang });
    }
  }
  for (const [alias, meta] of Object.entries(KEYWORD_ALIASES)) {
    if (meta.kind === 'keyword') add(kwMap, alias, meta);
    else if (meta.kind === 'range') add(rangeMap, alias, meta);
    else if (meta.kind === 'iv') add(ivMap, alias, meta);
  }

  // Sort range and IV keys longest-first for greedy matching
  const rangeKeys = [...rangeMap.keys()].sort((a, b) => b.length - a.length);
  const ivKeys = [...ivMap.keys()].sort((a, b) => b.length - a.length);

  return { kwMap, rangeMap, ivMap, typeMap, moveKwMap, rangeKeys, ivKeys };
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

function parseSingleTerm(rawPiece, sourceLang, pokedex, warnings, detectedLangs) {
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
      detectedLangs.add(c.lang);
      return { kind: 'move', slot, moveFlag: c.key, value: inner, negated };
    }
    if (REV.typeMap.has(normInner)) {
      const c = pickCandidate(REV.typeMap.get(normInner), sourceLang);
      detectedLangs.add(c.lang);
      return { kind: 'move', slot, moveType: c.key, value: inner, negated };
    }
    // Check shortcut warning e.g. @counter, @megahorn, @dynamax cannon
    const allShortcuts = sourceLang && sourceLang !== 'auto'
      ? SHORTCUT_WARNINGS[sourceLang] || []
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
      detectedLangs.add(c.lang);
      return { kind: 'type', key: c.key, prefix, negated };
    }
  }

  // Family species (+name)
  if (body.startsWith('+')) {
    const spName = body.slice(1).trim();
    const sp = pokedex ? lookupSpeciesByAnyName(spName, pokedex) : null;
    if (sp) {
      const normIn = normalizeText(spName);
      if (normalizeText(sp.de) === normIn && normalizeText(sp.en) !== normIn) detectedLangs.add('de');
      return { kind: 'species', value: sp.en, family: true, negated };
    }
    return { kind: 'species', value: spName, family: true, negated };
  }

  const normBody = normalizeText(body);

  // Exact keyword match (prioritize before ranges for words like `lucky`, `dynamax`, `mega`, `buddy`)
  if (REV.kwMap.has(normBody)) {
    const candidates = REV.kwMap.get(normBody);
    const c = pickCandidate(candidates, sourceLang);
    if (candidates.length === 1) detectedLangs.add(c.lang);
    else if (new Set(candidates.map((x) => x.lang)).size === 1) detectedLangs.add(candidates[0].lang);
    return { kind: 'keyword', key: c.key, negated };
  }

  // Exact type match
  if (REV.typeMap.has(normBody)) {
    const candidates = REV.typeMap.get(normBody);
    const c = pickCandidate(candidates, sourceLang);
    if (new Set(candidates.map((x) => x.lang)).size === 1) detectedLangs.add(candidates[0].lang);
    return { kind: 'type', key: c.key, prefix: '', negated };
  }

  // Prefix IV match e.g. 0-1attack, 4defense, -2kp, 3-angriffs-wert
  const ivPrefixMatch = normBody.match(/^(\d+(?:-\d*)?|-\d+)([a-z-]+)$/);
  if (ivPrefixMatch) {
    const [, rangePart, statPart] = ivPrefixMatch;
    if (REV.ivMap.has(statPart)) {
      const candidates = REV.ivMap.get(statPart);
      const c = pickCandidate(candidates, sourceLang);
      if (new Set(candidates.map((x) => x.lang)).size === 1) detectedLangs.add(c.lang);
      const { min, max } = parseRangeBounds(rangePart);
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
        if (new Set(candidates.map((x) => x.lang)).size === 1) detectedLangs.add(c.lang);
        const { min, max } = parseRangeBounds(rest);
        return { kind: 'range', key: c.key, min, max, negated };
      }
    }
  }

  // Species name lookup in Pokédex
  if (pokedex) {
    const sp = lookupSpeciesByAnyName(body, pokedex);
    if (sp) {
      if (normalizeText(sp.de) === normBody && normalizeText(sp.en) !== normBody) {
        detectedLangs.add('de');
      }
      return { kind: 'species', value: sp.en, family: false, negated };
    }
  }

  // Shortcut warning for non-move words that start with mega/count/dynamax/gigantamax
  const scLang = sourceLang && sourceLang !== 'auto' ? sourceLang : 'en';
  for (const sc of SHORTCUT_WARNINGS[scLang] || []) {
    if (normBody.startsWith(sc) && normBody.length > sc.length && !/^\d/.test(normBody.slice(sc.length))) {
      warnings.push({ code: 'shortcut', word: sc });
      break;
    }
  }

  return { kind: 'raw', value: body, negated };
}

export function parseSearchString(rawStr, sourceLang = 'auto', pokedex = null) {
  const input = String(rawStr ?? '').trim();
  const warnings = [];
  const detectedLangs = new Set();

  if (!input) {
    return { state: createEmptyState('storage'), detectedLang: 'unknown', warnings };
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
      const term = parseSingleTerm(piece, sourceLang, pokedex, warnings, detectedLangs);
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

  let detectedLang = 'unknown';
  if (detectedLangs.size === 1) detectedLang = [...detectedLangs][0];
  else if (detectedLangs.size > 1) detectedLang = 'mixed';
  else if (input.length > 0) detectedLang = sourceLang !== 'auto' ? sourceLang : 'en';

  const mode = hasFriendsTerm && !hasStorageOnlyTerm ? 'friends' : 'storage';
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

export function explainTerm(term, uiLang = 'pt', pokedex = null) {
  const neg = term.negated ? `${t(uiLang, 'explain.notPrefix')} ` : '';
  switch (term.kind) {
    case 'keyword':
      return `${neg}${t(uiLang, `keywords.${term.key}`)}`;
    case 'region':
      return `${neg}${t(uiLang, `regions.${term.key}`)}`;
    case 'range': {
      const r = formatRange(term.min, term.max);
      const label = RANGES[term.key]?.[uiLang] || term.key;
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
      const loc = pokedex ? localizeSpeciesName(term.value, uiLang, pokedex) : term.value;
      return `${neg}${t(uiLang, term.family ? 'explain.family' : 'explain.species', { name: loc })}`;
    }
    case 'move': {
      const val = term.moveFlag
        ? `@${MOVE_KEYWORDS[term.moveFlag]?.[uiLang] || term.moveFlag}`
        : term.moveType
          ? t(uiLang, `types.${term.moveType}`)
          : term.value;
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

export function explainQuery(state, uiLang = 'pt', pokedex = null) {
  if (!state || !state.clauses || !state.clauses.length) return [];
  const orJoin = t(uiLang, 'explain.orJoin');
  return state.clauses
    .map((c) => (c.terms || []).map((term) => explainTerm(term, uiLang, pokedex)).join(orJoin))
    .filter(Boolean);
}

export function encodeQueryToHash(state) {
  try {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodeQueryFromHash(hashStr) {
  try {
    if (!hashStr) return null;
    const match = String(hashStr).match(/q=([A-Za-z0-9\-_]+)/);
    if (!match) return null;
    let b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed && Array.isArray(parsed.clauses)) {
      return {
        mode: parsed.mode === 'friends' ? 'friends' : 'storage',
        clauses: parsed.clauses,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export { REGIONS, KEYWORDS };
