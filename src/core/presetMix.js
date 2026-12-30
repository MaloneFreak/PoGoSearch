import { serializeQuery } from './queryEngine.js';

const clauseKey = (clause) => serializeQuery({ clauses: [clause] }, 'en');

/** True when every filter of the preset is in the search. */
export function hasPreset(query, preset) {
  if (query.mode !== preset.mode) return false;
  const present = new Set(query.clauses.map(clauseKey));
  return preset.clauses.every((clause) => present.has(clauseKey(clause)));
}

/**
 * The search with the preset added: it finds what meets all the filters, and a filter that is already
 * there is not repeated. Storage and friend filters never work together, so another mode starts over.
 */
export function addPreset(query, preset) {
  const clauses = query.mode === preset.mode ? [...query.clauses] : [];
  const present = new Set(clauses.map(clauseKey));
  for (const clause of preset.clauses) {
    if (!present.has(clauseKey(clause))) clauses.push(structuredClone(clause));
  }
  return { mode: preset.mode, clauses };
}

/** The search without the preset. Filters that `others`, the presets that stay, also use are kept. */
export function removePreset(query, preset, others = []) {
  const kept = new Set(others.flatMap((other) => other.clauses.map(clauseKey)));
  const removed = new Set(preset.clauses.map(clauseKey).filter((key) => !kept.has(key)));
  return { mode: query.mode, clauses: query.clauses.filter((clause) => !removed.has(clauseKey(clause))) };
}
