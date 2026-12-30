import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import { applyChoices, buildCandySaverQuery, buildHalfwayQuery, getCandyReserves } from '../src/core/candySaver.js';
import { detectCSVFormat, normalizeCollection, parseCSVText } from '../src/core/csvParser.js';
import { parseSearchString, serializeQuery } from '../src/core/queryEngine.js';

function reservesOf(lines, typed = []) {
  const { headers, rows } = parseCSVText(['Dex,Name,Form,CP,Atk IV,Def IV,Sta IV,Lucky', ...lines].join('\n'));
  return getCandyReserves(normalizeCollection(rows, detectCSVFormat(headers, rows).mapping, pokedex, typed));
}
const search = (reserves, lang = 'en') => serializeQuery(buildCandySaverQuery(reserves), lang, pokedex);

describe('candy saver', () => {
  it('asks for enough candy for both when a better evolved one is waiting', () => {
    const reserves = reservesOf(['4,Charmander,,300,1,2,3,no', '5,Charmeleon,,900,14,15,15,no', '5,Charmeleon,,1200,3,3,3,no']);
    expect(reserves).toMatchObject([{ from: 4, next: 100, needed: 125, reserve: true, waiting: { cp: 900 } }]);
    expect(search(reserves)).toBe('evolve&!4,countcandy125-');
    expect(search(reserves, 'de')).toBe('entwickeln&!4,anzahlbonbon125-');
    const reread = parseSearchString(search(reserves, 'de'), 'de', pokedex).state;
    expect(serializeQuery(reread, 'en', pokedex)).toBe(search(reserves));
  });

  it('suggests no reserve when the earlier stage has better IVs, unless the person ticks it', () => {
    const reserves = reservesOf(['4,Charmander,,300,15,15,15,no', '5,Charmeleon,,900,3,3,3,no']);
    expect(reserves[0].reserve).toBe(false);
    expect(search(reserves)).toBe('');
    expect(search(applyChoices(reserves, { 4: true }))).toBe('evolve&!4,countcandy125-');
  });

  it('works with Pokémon registered from a list, without IVs', () => {
    expect(search(reservesOf([], [{ id: 1, dex: 2, cp: 700 }, { id: 2, dex: 148, cp: 1500 }]))).toBe(
      'evolve&!1,countcandy125-&!147,countcandy125-'
    );
  });

  it('ignores last stages, lucky ones that evolve for free and forms that do not evolve again', () => {
    expect(
      reservesOf(['6,Charizard,,2000,15,15,15,no', '64,Kadabra,,900,15,15,15,yes', '264,Linoone,,500,15,15,15,no'])
    ).toEqual([]);
    expect(search(reservesOf(['264,Linoone,Galar,500,15,15,15,no']))).toBe('evolve&!263,countcandy150-');
  });

  it('keeps one reserve when an earlier stage evolves into two species', () => {
    const reserves = reservesOf(['266,Silcoon,,100,1,1,1,no', '268,Cascoon,,100,9,9,9,no']);
    expect(reserves).toMatchObject([{ from: 265, needed: 62, waiting: { dex: 268 } }]);
  });

  it('lists in one search the evolved Pokémon that evolve again', () => {
    expect(serializeQuery(buildHalfwayQuery(), 'en', pokedex)).toMatch(/^2,5,8,11,14,17,/);
  });
});
