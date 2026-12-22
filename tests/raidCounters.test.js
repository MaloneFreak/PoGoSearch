import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import { TYPE_LIST } from '../src/data/keywords.js';
import { TYPE_CHART } from '../src/data/typeChart.js';
import { buildCounterQuery, getMultiplier, getWeaknesses } from '../src/core/raidCounters.js';
import { serializeQuery } from '../src/core/queryEngine.js';

const byName = (name) => pokedex.find((sp) => sp.en === name);
const weakTypes = (types) => getWeaknesses(types).map(({ type }) => type);

describe('type chart', () => {
  it('covers the 18 types, each matchup at most once', () => {
    expect(Object.keys(TYPE_CHART).sort()).toEqual([...TYPE_LIST].sort());
    for (const { strong, weak, immune } of Object.values(TYPE_CHART)) {
      const all = [...strong, ...weak, ...immune];
      expect(new Set(all).size).toBe(all.length);
      expect(all.every((type) => TYPE_LIST.includes(type))).toBe(true);
    }
  });

  it('uses the Pokémon GO multipliers', () => {
    expect(getMultiplier('ice', ['dragon', 'flying'])).toBeCloseTo(2.56);
    expect(getMultiplier('fire', ['water'])).toBeCloseTo(0.625);
    expect(getMultiplier('ground', ['flying'])).toBeCloseTo(0.390625);
    expect(getMultiplier('fighting', ['steel', 'ghost'])).toBeCloseTo(0.625);
    expect(getMultiplier('normal', ['water'])).toBe(1);
  });
});

describe('raid counters', () => {
  it('finds the weaknesses of well-known bosses, strongest first', () => {
    expect(weakTypes(byName('Mewtwo').t).sort()).toEqual(['bug', 'dark', 'ghost']);
    expect(getWeaknesses(byName('Rayquaza').t)[0]).toMatchObject({ type: 'ice' });
    expect(weakTypes(byName('Rayquaza').t).sort()).toEqual(['dragon', 'fairy', 'ice', 'rock']);
    expect(getWeaknesses([])).toEqual([]);
  });

  it('uses the types of the chosen form', () => {
    const megaX = byName('Charizard').forms.find(({ f }) => f === 'mega-x');
    expect(weakTypes(megaX.t).sort()).toEqual(['dragon', 'ground', 'rock']);
  });

  it('asks for a fast and a charged attack of the chosen types', () => {
    const query = buildCounterQuery({ attackTypes: ['dark', 'ghost'] });
    expect(serializeQuery(query, 'pt', pokedex)).toBe('@1sombrio,@1fantasma&@2sombrio,@2fantasma,@3sombrio,@3fantasma');
    expect(serializeQuery(query, 'es', pokedex)).toBe('@1siniestro,@1fantasma&@2siniestro,@2fantasma,@3siniestro,@3fantasma');
  });

  it('adds minimum CP and leaves out Pokémon weak to the boss', () => {
    const query = buildCounterQuery({ attackTypes: ['ice'], moves: 'any', minCp: 2000, avoidWeakTo: ['dragon', 'flying'] });
    expect(serializeQuery(query, 'en', pokedex)).toBe('@ice&cp2000-&!<dragon&!<flying');
    expect(buildCounterQuery({ attackTypes: [] }).clauses).toEqual([]);
  });
});
