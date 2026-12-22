import { TYPE_LIST } from '../data/keywords.js';
import { EFFECT_MULTIPLIERS, TYPE_CHART } from '../data/typeChart.js';

/** Damage multiplier of an attack type against a Pokémon with one or two types. */
export function getMultiplier(attackType, defenderTypes) {
  const chart = TYPE_CHART[attackType];
  return defenderTypes.reduce((total, type) => {
    const effect = Object.keys(EFFECT_MULTIPLIERS).find((key) => chart[key].includes(type));
    return effect ? total * EFFECT_MULTIPLIERS[effect] : total;
  }, 1);
}

/** Attack types that are super effective against the given types, strongest first. */
export function getWeaknesses(defenderTypes) {
  if (!defenderTypes.length) return [];
  return TYPE_LIST.map((type) => ({ type, multiplier: getMultiplier(type, defenderTypes) }))
    .filter(({ multiplier }) => multiplier > 1.01)
    .sort((a, b) => b.multiplier - a.multiplier);
}

/**
 * Search for Pokémon you own that can hit a raid boss for super effective damage.
 * @param {object} options
 * @param {string[]} options.attackTypes attack types to look for
 * @param {'both' | 'any'} [options.moves] 'both' needs a fast and a charged attack of those types
 * @param {number | null} [options.minCp]
 * @param {string[]} [options.avoidWeakTo] leaves out Pokémon weak to these types
 */
export function buildCounterQuery({ attackTypes, moves = 'both', minCp = null, avoidWeakTo = [] }) {
  if (!attackTypes.length) return { mode: 'storage', clauses: [] };
  const attacks = (slots) =>
    slots.flatMap((slot) => attackTypes.map((type) => ({ kind: 'move', slot, moveType: type, value: type })));

  const clauses = moves === 'any' ? [{ terms: attacks(['']) }] : [{ terms: attacks(['1']) }, { terms: attacks(['2', '3']) }];
  if (minCp) clauses.push({ terms: [{ kind: 'range', key: 'cp', min: minCp, max: null }] });
  for (const type of avoidWeakTo) clauses.push({ terms: [{ kind: 'type', key: type, prefix: '<', negated: true }] });
  return { mode: 'storage', clauses };
}
