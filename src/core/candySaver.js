import EVOLUTION_LINES from '../data/evolutionLines.json' with { type: 'json' };
import { compressDexIds } from './queryEngine.js';

// The whole evolution line shares one pile of candy. Evolving a Charmander for 25 can take the candy
// that a better Charmeleon needs, so the search only shows Charmander when there is enough for both.

/** Best first: by IVs, then CP. Without IVs a Pokémon goes last. */
const byQuality = (a, b) => (b.ivPct ?? -1) - (a.ivPct ?? -1) || (b.cp ?? 0) - (a.cp ?? 0);

function isWaiting(entry, line) {
  if (!entry.caught || entry.dex !== line.to) return false;
  if (line.trade && entry.lucky) return false; // lucky ones were traded, so they evolve for free
  return !line.form || `${entry.form} ${entry.nameEn}`.toLowerCase().includes(line.form.slice(0, 5));
}

/**
 * Evolved Pokémon of the collection that still need candy, one for each earlier stage.
 * `reserve` is the suggestion: false when an earlier stage in the collection has better IVs.
 * `needed` is the candy to evolve the earlier stage and still keep enough for the evolved one.
 */
export function getCandyReserves(collection) {
  const reserves = new Map();
  for (const line of EVOLUTION_LINES) {
    const [waiting] = collection.entries.filter((e) => isWaiting(e, line)).sort(byQuality);
    if (!waiting) continue;
    const other = reserves.get(line.from);
    if (other && byQuality(other.waiting, waiting) <= 0) continue;
    const [earlier] = collection.entries.filter((e) => e.caught && e.dex === line.from).sort(byQuality);
    const earlierIsBetter = Boolean(earlier) && waiting.ivPct !== null && earlier.ivPct !== null && earlier.ivPct > waiting.ivPct;
    reserves.set(line.from, {
      from: line.from,
      waiting,
      next: line.next,
      needed: line.cost + line.next,
      earlier: earlier ?? null,
      reserve: !earlierIsBetter,
    });
  }
  return [...reserves.values()];
}

/** Applies what the person ticked or unticked, by the number of the earlier stage. */
export const applyChoices = (reserves, choices) =>
  reserves.map((item) => ({ ...item, reserve: choices[item.from] ?? item.reserve }));

/** What can evolve now without taking the reserved candy: evolve & (not Charmander, or 125+ candy) & ... */
export function buildCandySaverQuery(reserves) {
  const clauses = reserves
    .filter((item) => item.reserve)
    .map(({ from, needed }) => ({
      terms: [
        { kind: 'dex', min: from, max: from, negated: true },
        { kind: 'range', key: 'countcandy', min: needed, max: null },
      ],
    }));
  return { mode: 'storage', clauses: clauses.length ? [{ terms: [{ kind: 'keyword', key: 'evolve' }] }, ...clauses] : [] };
}

/** Finds in the game every evolved Pokémon that can evolve again, to register them from a screenshot. */
export function buildHalfwayQuery() {
  const ids = [...new Set(EVOLUTION_LINES.map((line) => line.to))].sort((a, b) => a - b);
  return { mode: 'storage', clauses: [{ terms: compressDexIds(ids).map(({ min, max }) => ({ kind: 'dex', min, max })) }] };
}
