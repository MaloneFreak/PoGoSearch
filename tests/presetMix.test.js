import { describe, expect, it } from 'vitest';
import { addPreset, hasPreset, removePreset } from '../src/core/presetMix.js';
import { createEmptyState, serializeQuery } from '../src/core/queryEngine.js';
import { PRESETS } from '../src/data/presets.js';

const preset = (id) => PRESETS.find((p) => p.id === id);
const mix = (...ids) => ids.reduce((query, id) => addPreset(query, preset(id)), createEmptyState());

// Two small presets that share a filter, so the real ones can change.
const filter = (key, negated = false) => ({ terms: [{ kind: 'keyword', key, negated }] });
const luckyTrade = { mode: 'storage', clauses: [filter('traded', true), filter('lucky', true)] };
const tradeEvolve = { mode: 'storage', clauses: [filter('tradeevolve'), filter('traded', true)] };
const both = () => addPreset(addPreset(createEmptyState(), luckyTrade), tradeEvolve);

describe('several presets in one search', () => {
  it('asks for the filters of all of them', () => {
    expect(serializeQuery(mix('evolve-new', 'hundos'))).toBe('evolve&evolvenew&4*');
  });

  it('does not repeat a filter that two presets share', () => {
    expect(serializeQuery(both())).toBe('!traded&!lucky&tradeevolve');
  });

  it('keeps the filters a removed preset shares with one that stays', () => {
    const query = removePreset(both(), luckyTrade, [tradeEvolve]);
    expect(serializeQuery(query)).toBe('!traded&tradeevolve');
    expect(hasPreset(query, tradeEvolve)).toBe(true);
    expect(hasPreset(query, luckyTrade)).toBe(false);
  });

  it('starts over when the preset is for the other screen of the game', () => {
    const query = mix('hundos', 'friends-gifts');
    expect(query.mode).toBe('friends');
    expect(query.clauses).toEqual(preset('friends-gifts').clauses);
  });

  it('never changes the presets themselves', () => {
    const query = mix('hundos');
    query.clauses[0].terms[0].negated = true;
    expect(preset('hundos').clauses[0].terms[0].negated).toBeUndefined();
  });
});
