// Compact share links. A query is packed into bytes and written as base64url in `#s=...`.
//
// Searches generated from a CSV are mostly long lists of Pokédex numbers, so those are stored
// as a bitmap (1 bit per species, 129 bytes at most) or as run lengths, whichever is smaller.
// Everything else is stored as its English search text, which is already short.
// Links made by older versions (`#q=...`, base64 JSON) still open.

import { parseSearchString, sanitizeState, sanitizeTerm, serializeTerm } from './queryEngine.js';

const VERSION = 1;
const MAX_ID = 4095;

const SEGMENT = { text: 0, json: 1, dexRuns: 2, dexBitmap: 3, familyRuns: 4, familyBitmap: 5 };

function pushVarint(bytes, value) {
  let rest = value;
  while (rest > 127) {
    bytes.push((rest & 127) | 128);
    rest >>>= 7;
  }
  bytes.push(rest);
}

function createReader(bytes) {
  let pos = 0;
  const byte = () => {
    if (pos >= bytes.length) throw new Error('Unexpected end of data');
    return bytes[pos++];
  };
  return {
    done: () => pos >= bytes.length,
    byte,
    varint() {
      let value = 0;
      for (let shift = 0; shift < 28; shift += 7) {
        const b = byte();
        value |= (b & 127) << shift;
        if (b < 128) return value;
      }
      throw new Error('Number too long');
    },
    take(length) {
      if (pos + length > bytes.length) throw new Error('Unexpected end of data');
      pos += length;
      return bytes.slice(pos - length, pos);
    },
  };
}

// ---- Sets of species ids ----

/** Runs of consecutive ids, as [start, end] pairs in ascending order. */
function encodeRuns(runs) {
  const bytes = [];
  let previous = 0;
  for (const [start, end] of runs) {
    pushVarint(bytes, start - previous);
    pushVarint(bytes, end - start);
    previous = end;
  }
  return bytes;
}

function decodeRuns(bytes) {
  const reader = createReader(bytes);
  const runs = [];
  let previous = 0;
  while (!reader.done()) {
    const start = previous + reader.varint();
    const end = start + reader.varint();
    if (end > MAX_ID) throw new Error('Species id out of range');
    runs.push([start, end]);
    previous = end;
  }
  return runs;
}

function encodeBitmap(runs) {
  const bytes = new Array((runs.at(-1)[1] >> 3) + 1).fill(0);
  for (const [start, end] of runs) {
    for (let id = start; id <= end; id++) bytes[id >> 3] |= 1 << (id & 7);
  }
  return bytes;
}

function decodeBitmap(bytes) {
  const runs = [];
  for (let id = 0; id < bytes.length * 8; id++) {
    if (!(bytes[id >> 3] & (1 << (id & 7)))) continue;
    if (runs.length && runs.at(-1)[1] === id - 1) runs.at(-1)[1] = id;
    else runs.push([id, id]);
  }
  return runs;
}

// ---- Terms ----

/** [start, end] when the term can be part of a plain Pokédex number list. */
function asDexRun(term) {
  if (term.kind !== 'dex' || term.negated || term.min === null || term.max === null) return null;
  if (!Number.isInteger(term.min) || !Number.isInteger(term.max)) return null;
  return term.min >= 1 && term.max >= term.min && term.max <= MAX_ID ? [term.min, term.max] : null;
}

/** [id, id] when the term can be part of a plain `+Species` list. */
function asFamilyRun(term, idsByName) {
  if (term.kind !== 'species' || term.negated || !term.family) return null;
  const id = idsByName.get(term.value);
  return id ? [id, id] : null;
}

/** Takes the longest ascending list of runs that starts at `from`. */
function collectRuns(terms, from, toRun, minGap) {
  const runs = [];
  for (let i = from; i < terms.length; i++) {
    const run = toRun(terms[i]);
    if (!run || (runs.length && run[0] < runs.at(-1)[1] + minGap)) break;
    runs.push(run);
  }
  return runs;
}

function encodeOtherTerm(term, mode, pokedex) {
  const text = serializeTerm(term, 'en', pokedex);
  const back = text ? parseSearchString(text, 'en', pokedex, mode).state.clauses : [];
  const survives =
    back.length === 1 &&
    back[0].terms.length === 1 &&
    JSON.stringify(sanitizeTerm(back[0].terms[0])) === JSON.stringify(term);
  return survives ? { type: SEGMENT.text, text } : { type: SEGMENT.json, text: JSON.stringify(term) };
}

function encodeClause(terms, mode, pokedex, idsByName) {
  const segments = [];
  const addRuns = (runs, runsType, bitmapType) => {
    const asRuns = encodeRuns(runs);
    const asBitmap = encodeBitmap(runs);
    segments.push(
      asRuns.length <= asBitmap.length ? { type: runsType, bytes: asRuns } : { type: bitmapType, bytes: asBitmap }
    );
  };

  for (let i = 0; i < terms.length; ) {
    // Dex runs need a gap of 2: "1-3,4" and "1-4" are the same set but not the same terms.
    const dex = collectRuns(terms, i, asDexRun, 2);
    const family = dex.length ? [] : collectRuns(terms, i, (term) => asFamilyRun(term, idsByName), 1);
    if (dex.length) {
      addRuns(dex, SEGMENT.dexRuns, SEGMENT.dexBitmap);
      i += dex.length;
    } else if (family.length) {
      addRuns(family, SEGMENT.familyRuns, SEGMENT.familyBitmap);
      i += family.length;
    } else {
      const next = encodeOtherTerm(terms[i], mode, pokedex);
      const last = segments.at(-1);
      if (next.type === SEGMENT.text && last?.type === SEGMENT.text) last.text += `,${next.text}`;
      else segments.push(next);
      i++;
    }
  }

  const bytes = [];
  pushVarint(bytes, segments.length);
  for (const segment of segments) {
    const body = segment.bytes ?? new TextEncoder().encode(segment.text);
    pushVarint(bytes, segment.type);
    pushVarint(bytes, body.length);
    for (const b of body) bytes.push(b);
  }
  return bytes;
}

function decodeSegment(type, body, mode, pokedex, namesById) {
  const readText = () => new TextDecoder().decode(body);
  const familyTerms = (runs) =>
    runs.flatMap(([start, end]) => {
      const terms = [];
      for (let id = start; id <= end; id++) {
        if (namesById.has(id)) terms.push({ kind: 'species', value: namesById.get(id), family: true });
      }
      return terms;
    });
  const dexTerms = (runs) => runs.map(([min, max]) => ({ kind: 'dex', min, max }));

  switch (type) {
    case SEGMENT.text:
      return parseSearchString(readText(), 'en', pokedex, mode).state.clauses.flatMap((clause) => clause.terms);
    case SEGMENT.json:
      return [JSON.parse(readText())];
    case SEGMENT.dexRuns:
      return dexTerms(decodeRuns(body));
    case SEGMENT.dexBitmap:
      return dexTerms(decodeBitmap(body));
    case SEGMENT.familyRuns:
      return familyTerms(decodeRuns(body));
    case SEGMENT.familyBitmap:
      return familyTerms(decodeBitmap(body));
    default:
      throw new Error(`Unknown segment ${type}`);
  }
}

// ---- base64url ----

function toBase64Url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

// ---- Public API ----

/** Packs a query into the text that goes after `#s=`. Returns '' for an empty query. */
export function encodeShare(state, pokedex) {
  const clean = sanitizeState(state);
  if (!clean?.clauses.length) return '';
  const idsByName = new Map(pokedex.map((sp) => [sp.en, sp.id]));
  const bytes = [(VERSION << 1) | (clean.mode === 'friends' ? 1 : 0)];
  for (const clause of clean.clauses) {
    for (const b of encodeClause(clause.terms, clean.mode, pokedex, idsByName)) bytes.push(b);
  }
  return toBase64Url(bytes);
}

function decodeShare(text, pokedex) {
  const reader = createReader(fromBase64Url(text));
  const header = reader.byte();
  if (header >> 1 !== VERSION) return null;
  const mode = header & 1 ? 'friends' : 'storage';
  const namesById = new Map(pokedex.map((sp) => [sp.id, sp.en]));
  const clauses = [];
  while (!reader.done()) {
    const terms = [];
    const segments = reader.varint();
    for (let i = 0; i < segments; i++) {
      const type = reader.varint();
      const length = reader.varint();
      terms.push(...decodeSegment(type, reader.take(length), mode, pokedex, namesById));
    }
    clauses.push({ terms });
  }
  return sanitizeState({ mode, clauses });
}

function decodeLegacyShare(text) {
  return sanitizeState(JSON.parse(new TextDecoder().decode(fromBase64Url(text))));
}

/**
 * Reads a share link's hash.
 * @returns {{ state: object, lang: string | null } | null} `lang` is the game language of the
 *   device that made the link, sent only by the "send to phone" QR code
 */
export function decodeShareHash(hash, pokedex) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  try {
    const state = params.has('s')
      ? decodeShare(params.get('s'), pokedex)
      : params.has('q')
        ? decodeLegacyShare(params.get('q'))
        : null;
    return state?.clauses.length ? { state, lang: params.get('l') } : null;
  } catch {
    return null; // damaged or cut link
  }
}
