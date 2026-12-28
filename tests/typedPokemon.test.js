import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import { detectCSVFormat, normalizeCollection, parseCSVText } from '../src/core/csvParser.js';
import { RESET_KEYS } from '../src/core/storage.js';
import {
  cleanTyped, cleanTypedList, exportCollectionCsv, findTypedSpecies, parseIvs, parseQuickLine, putTyped, putTypedList,
} from '../src/core/typedPokemon.js';

const collectionOf = (csv, typed = []) => {
  const { headers, rows } = parseCSVText(csv);
  return normalizeCollection(rows, detectCSVFormat(headers, rows).mapping, pokedex, typed);
};
const speciesOf = (text) => findTypedSpecies(text, pokedex)?.en;

describe('typing a Pokémon', () => {
  it('reads name, CP and IVs from one line', () => {
    expect(parseQuickLine(' pikachu 712 15/14/13 ')).toEqual({ species: 'pikachu', cp: '712', atk: '15', def: '14', sta: '13' });
    expect(parseQuickLine('mr. mime 1500 0 15 9')).toEqual({ species: 'mr. mime', cp: '1500', atk: '0', def: '15', sta: '9' });
    expect(parseQuickLine('25 712')).toEqual({ species: '25', cp: '712' });
    expect(parseQuickLine('Porygon2')).toEqual({ species: 'Porygon2' });
    expect(parseQuickLine('25')).toEqual({ species: '25' });
  });

  it('finds the exact species before suggestions', () => {
    expect(speciesOf('mew')).toBe('Mew'); // and not Mewtwo, which comes first in the Pokédex
    expect(speciesOf('Mewtu')).toBe('Mewtwo');
    expect(speciesOf('#150')).toBe('Mewtwo');
    expect(speciesOf('pika')).toBe('Pikachu');
    expect(speciesOf('nothing like this')).toBeUndefined();
    expect(speciesOf('  ')).toBeUndefined();
  });
});

describe('list of typed Pokémon', () => {
  it('keeps valid fields only', () => {
    expect(cleanTyped({ dex: '25', cp: '712', atk: '15', def: '', sta: '3', shiny: true, note: '<b>' }, pokedex)).toEqual({
      id: 0, dex: 25, cp: 712, shiny: true,
    });
    expect(cleanTyped({ dex: 25, cp: 5, atk: 0, def: 16, sta: 1 }, pokedex)).toEqual({ id: 0, dex: 25 });
    expect(cleanTyped({ dex: 25, shadow: true, purified: true }, pokedex)).toEqual({ id: 0, dex: 25, purified: true });
    expect(cleanTyped({ dex: 99999 }, pokedex)).toBeNull();
    expect(cleanTyped(null, pokedex)).toBeNull();
  });

  it('repairs a damaged list instead of failing', () => {
    expect(cleanTypedList([{ id: 3, dex: 1 }, null, { id: 3, dex: 4 }, { dex: 'x' }, { dex: 7 }], pokedex)).toEqual([
      { id: 3, dex: 1 }, { id: 4, dex: 4 }, { id: 5, dex: 7 },
    ]);
    expect(cleanTypedList({ not: 'a list' }, pokedex)).toEqual([]);
  });

  it('adds new entries first and replaces edited ones', () => {
    const list = putTyped(putTyped([], { id: 0, dex: 1 }), { id: 0, dex: 4 });
    expect(list).toEqual([{ id: 2, dex: 4 }, { id: 1, dex: 1 }]);
    expect(putTyped(list, { id: 1, dex: 7 })).toEqual([{ id: 2, dex: 4 }, { id: 1, dex: 7 }]);
    // Edited here, but deleted in another tab meanwhile: it is not lost.
    expect(putTyped([{ id: 2, dex: 4 }], { id: 1, dex: 7 })).toEqual([{ id: 3, dex: 7 }, { id: 2, dex: 4 }]);
  });

  it('is never cleared by the recovery screen', () => {
    expect(RESET_KEYS).not.toContain('pogosearch_typed_v1');
  });
});

describe('collection with typed Pokémon', () => {
  const POKE_GENIE = 'Index,Name,Pokemon Number,CP,Atk IV,Def IV,Sta IV\n1,Pikachu,25,712,15,14,13\n2,Pikachu,25,712,1,1,1\n';

  it('works without a CSV', () => {
    const { entries, stats, ownedDexIds, shinyDexIds } = normalizeCollection([], {}, pokedex, [
      { id: 2, dex: 25, cp: 712, atk: 15, def: 15, sta: 15 }, { id: 1, dex: 4, shiny: true },
    ]);
    expect(entries.map((e) => [e.nameEn, e.cp, e.ivPct])).toEqual([['Pikachu', 712, 100], ['Charmander', null, null]]);
    expect(stats).toMatchObject({ totalRows: 2, hundoCount: 1, shinyCount: 1, hasShinyData: true });
    expect(ownedDexIds).toEqual([4, 25]);
    expect(shinyDexIds).toEqual([4]);
  });

  it('adds to the rows of the CSV', () => {
    const { stats, ownedDexIds } = collectionOf(POKE_GENIE, [{ id: 1, dex: 4, cp: 100 }]);
    expect(stats.totalRows).toBe(3);
    expect(ownedDexIds).toEqual([4, 25]);
  });

  it('counts a Pokémon once when the CSV has it too, and keeps what was typed about it', () => {
    const typed = { id: 1, dex: 25, cp: 712, atk: 1, def: 1, sta: 1, shiny: true };
    const { entries } = collectionOf(POKE_GENIE, [typed]);
    expect(entries.map((e) => [e.atk, e.shiny, e.typedId])).toEqual([[15, false, undefined], [1, true, 1]]);
    // Two typed copies: one matches the row, the other is another Pokémon.
    expect(collectionOf(POKE_GENIE, [typed, { ...typed, id: 2 }]).stats.totalRows).toBe(3);
    expect(collectionOf(POKE_GENIE, [{ id: 1, dex: 25, cp: 713 }]).stats.totalRows).toBe(3);
  });

  it('comes back the same from its own exported file', () => {
    const typed = [
      { id: 3, dex: 122, cp: 1500, atk: 0, def: 15, sta: 9, shadow: true },
      { id: 2, dex: 4, shiny: true, lucky: true },
      { id: 1, dex: 150, cp: 4000, purified: true },
    ];
    const { entries } = collectionOf(POKE_GENIE, typed);
    const pick = (list) => list.map((e) => [e.dex, e.cp, e.atk, e.def, e.sta, e.shiny, e.lucky, e.shadow, e.purified]);
    for (const lang of ['en', 'pt', 'es', 'de']) {
      const csv = `\uFEFF${exportCollectionCsv(entries, lang)}`;
      expect(pick(collectionOf(csv).entries), lang).toEqual(pick(entries));
      expect(collectionOf(csv, typed).stats.totalRows, lang).toBe(entries.length); // imported next to the typed list
    }
  });

  it('registers several at once, and completes one that had no IVs', () => {
    const list = [{ id: 2, dex: 25, cp: 712, shiny: true }, { id: 1, dex: 133, cp: 300, atk: 1, def: 1, sta: 1 }];
    const ivs = { atk: 12, def: 14, sta: 14 };
    const next = putTypedList(list, [{ id: 0, dex: 6, cp: 2889 }, { id: 0, dex: 25, cp: 712, ...ivs }, { id: 0, dex: 133, cp: 300, ...ivs }]);
    expect(next).toEqual([
      { id: 4, dex: 6, cp: 2889 },
      { id: 3, dex: 133, cp: 300, ...ivs },
      { id: 2, dex: 25, cp: 712, shiny: true, ...ivs },
      { id: 1, dex: 133, cp: 300, atk: 1, def: 1, sta: 1 },
    ]);
  });

  it('reads IVs typed together', () => {
    expect(parseIvs('15/14/0')).toEqual({ atk: 15, def: 14, sta: 0 });
    expect([parseIvs('15 14 16'), parseIvs('15/14'), parseIvs('')]).toEqual([null, null, null]);
  });

  it('stays fast with a full storage', () => {
    const lines = Array.from({ length: 6000 }, (_, i) => `${i},X,${(i % 1000) + 1},${100 + (i % 3000)},${i % 16},${i % 15},${i % 14}`);
    const csv = `Index,Name,Pokemon Number,CP,Atk IV,Def IV,Sta IV\n${lines.join('\n')}`;
    const typed = Array.from({ length: 3000 }, (_, i) => ({ id: i + 1, dex: (i % 1000) + 1, cp: 100 + i }));
    const start = performance.now();
    collectionOf(csv, typed);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
