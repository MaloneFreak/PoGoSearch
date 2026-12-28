import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import { fetchRaidList, parseRaidList } from '../src/core/raidBosses.js';

const raid = (name, tier, ...types) => ({ name, tier, types });
const parseOne = (...args) => parseRaidList([raid(...args)], pokedex)[0];

describe('current raid bosses', () => {
  it('downloads only what the app uses', async () => {
    const feed = [{ name: 'Lugia', tier: '5-Star Raids', canBeShiny: true, types: [{ name: 'psychic', image: 'x' }, { name: 'flying', image: 'y' }] }];
    const list = await fetchRaidList(async () => ({ ok: true, json: async () => feed }));
    expect(list).toEqual([raid('Lugia', '5-Star Raids', 'psychic', 'flying')]);
    await expect(fetchRaidList(async () => ({ ok: false, status: 404 }))).rejects.toThrow('404');
  });

  it('puts the hardest tier first, with an unknown one on top', () => {
    const tiers = ['1-Star Raids', 'Mega Raids', '3-Star Raids', 'Elite Raids', '5-Star Raids'];
    const bosses = parseRaidList(tiers.map((tier) => raid('Lugia', tier, 'psychic')), pokedex);
    expect(bosses.map(({ tier }) => tier)).toEqual(['Elite', '5', 'mega', '3', '1']);
  });

  it('finds the species and the form', () => {
    expect(parseOne('Shadow Dialga', '5-Star Raids', 'steel', 'dragon')).toMatchObject({ species: { id: 483 }, shadow: true, form: '', detail: '' });
    expect(parseOne('Mega Charizard X', 'Mega Raids', 'fire', 'dragon')).toMatchObject({ species: { id: 6 }, form: 'mega-x', detail: '' });
    expect(parseOne('Alolan Exeggutor', '3-Star Raids', 'grass', 'dragon')).toMatchObject({ species: { id: 103 }, form: 'alola' });
    expect(parseOne('Tornadus (Therian Forme)', '5-Star Raids', 'flying')).toMatchObject({ species: { id: 641 }, detail: 'Therian Forme' });
    expect(parseOne('Mr. Mime', '3-Star Raids', 'psychic', 'fairy')).toMatchObject({ species: { id: 122 }, detail: '' });
    expect(parseOne('Mewtwo', '5-Star Raids', 'psychic').species.id).toBe(150); // not Mew
    expect(parseOne('Newmon', '5-Star Raids', 'fire')).toMatchObject({ species: null, name: 'Newmon', types: ['fire'] });
  });

  it('counts costumes of the same species once', () => {
    const list = [
      raid('Dedenne wearing Holiday Attire', '1-Star Raids', 'electric', 'fairy'),
      raid('Dedenne wearing winter attire', '1-Star Raids', 'electric', 'fairy'),
      raid('Shadow Dedenne', '1-Star Raids', 'electric', 'fairy'),
    ];
    expect(parseRaidList(list, pokedex).map(({ name }) => name)).toEqual(['Dedenne', 'Shadow Dedenne']);
  });

  it('skips what it cannot use', () => {
    const list = [null, {}, raid('Lugia', '5-Star Raids', 'sound'), { name: 'Lugia', tier: 5, types: ['psychic'] }];
    expect(parseRaidList(list, pokedex)).toEqual([]);
    expect(parseRaidList({ not: 'a list' }, pokedex)).toEqual([]);
  });
});
