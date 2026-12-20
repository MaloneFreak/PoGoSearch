import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import {
  buildDuplicateCleanupQuery,
  buildMissingDexQuery,
  buildMissingShinyQuery,
  buildOwnedSpeciesQuery,
  buildSelectedRowsQuery,
  detectCSVFormat,
  detectDelimiter,
  normalizeCollection,
  parseCSVText,
  resolveSpecies,
} from '../src/core/csvParser.js';
import { serializeQuery } from '../src/core/queryEngine.js';

describe('csvParser — delimiters & BOM handling', () => {
  it('detects comma, semicolon, and tab delimiters and strips UTF-8 BOM', () => {
    expect(detectDelimiter('\uFEFFDex,Name,Caught\n1,Bulbasaur,yes')).toBe(',');
    expect(detectDelimiter('\uFEFFNr;Name;Gefangen\n1;Bisasam;ja')).toBe(';');
    expect(detectDelimiter('Dex\tName\tCaught\n1\tBulbasaur\tyes')).toBe('\t');

    const parsed = parseCSVText('\uFEFFDex;Nome;Capturado\n1;"Bulbasaur, Test";sim\n6;Glurak;nao');
    expect(parsed.delimiter).toBe(';');
    expect(parsed.headers).toEqual(['Dex', 'Nome', 'Capturado']);
    expect(parsed.rows).toEqual([
      ['1', 'Bulbasaur, Test', 'sim'],
      ['6', 'Glurak', 'nao'],
    ]);
  });
});

describe('csvParser — format detection & normalization', () => {
  it('parses PokeGenie CSV with form suffixes and IV calculation', () => {
    const csv = `Index,Name,Form,Pokemon Number,Gender,CP,HP,Atk IV,Def IV,Sta IV,IV Avg,Level Min,Shadow/Purified,Favorite,Shiny,Lucky
1,Charizard,Normal,6,M,2889,153,15,15,15,100.0,35,,1,1,1
2,Charizard,Shadow,6,M,1400,110,4,5,6,33.3,18,Shadow,0,0,0
3,Vulpix (Alola),Alolan,37,F,512,72,14,14,13,91.1,22,,0,0,0`;
    const parsed = parseCSVText(csv);
    const { format, mapping } = detectCSVFormat(parsed.headers);
    expect(format).toBe('pokegenie');

    const col = normalizeCollection(parsed.rows, mapping, pokedex);
    expect(col.stats.uniqueSpecies).toBe(2);
    expect(col.stats.hundoCount).toBe(1);
    expect(col.stats.shinyCount).toBe(1);
    expect(col.stats.shadowCount).toBe(1);
    expect(col.stats.duplicateCount).toBe(1);

    const dupQ = buildDuplicateCleanupQuery(col);
    expect(serializeQuery(dupQ, 'en')).toBe('6&0*,1*,2*&!shiny&!lucky&!shadow&!favorite');
  });

  it('parses Calcy IV CSV format', () => {
    const csv = `Nr,Name,CP,Att,Def,Sta,Shiny
150,Mewtwo,4178,15,14,15,1
25,Pikachu,712,15,15,15,0`;
    const parsed = parseCSVText(csv);
    const { format, mapping } = detectCSVFormat(parsed.headers);
    expect(format).toBe('calcyiv');
    const col = normalizeCollection(parsed.rows, mapping, pokedex);
    expect(col.ownedDexIds).toEqual([25, 150]);
    expect(col.shinyDexIds).toEqual([150]);
    expect(col.stats.hundoCount).toBe(1);
  });

  it('parses Simple Pokédex CSV in PT-BR and German names', () => {
    const csv = `Nr;Name;Gefangen;Schillernd
1;Bisasam;ja;nein
2;Bisaknosp;ja;nein
6;Glurak;ja;ja
150;Mewtu;nein;nein`;
    const parsed = parseCSVText(csv);
    const { format, mapping } = detectCSVFormat(parsed.headers);
    expect(format).toBe('simple');
    const col = normalizeCollection(parsed.rows, mapping, pokedex);
    expect(col.ownedDexIds).toEqual([1, 2, 6]);
    expect(col.shinyDexIds).toEqual([6]);

    const ownedDex = buildOwnedSpeciesQuery(col, pokedex, { useFamily: false });
    expect(serializeQuery(ownedDex, 'en')).toBe('1-2,6');

    const ownedFam = buildOwnedSpeciesQuery(col, pokedex, { useFamily: true });
    expect(serializeQuery(ownedFam, 'de', pokedex)).toBe('+Bisasam,+Glurak');

    const missingKanto = buildMissingDexQuery(col, pokedex, { region: 'kanto' });
    expect(serializeQuery(missingKanto, 'en')).toBe('3-5,7-151');

    const missingShinyOwned = buildMissingShinyQuery(col, pokedex, { region: 'kanto', ownedOnly: true });
    expect(serializeQuery(missingShinyOwned, 'en')).toBe('1-2');
  });

  it('builds exact selected row queries (dex, family, exact CP)', () => {
    const selected = [
      { dex: 6, cp: 2889, nameEn: 'Charizard' },
      { dex: 150, cp: 4178, nameEn: 'Mewtwo' },
    ];
    expect(serializeQuery(buildSelectedRowsQuery(selected, pokedex, { mode: 'dex' }), 'en')).toBe('6,150');
    expect(serializeQuery(buildSelectedRowsQuery(selected, pokedex, { mode: 'family' }), 'pt', pokedex)).toBe('+Charizard,+Mewtwo');
    expect(serializeQuery(buildSelectedRowsQuery(selected, pokedex, { mode: 'cpExact' }), 'pt')).toBe('6,150&pc2889,pc4178');
    expect(serializeQuery(buildSelectedRowsQuery([selected[0]], pokedex, { mode: 'cpExact' }), 'en')).toBe('6&cp2889');
  });
});

describe('csvParser — species resolution', () => {
  it('resolves species by Dex number, EN or DE name, and names with form words', () => {
    expect(resolveSpecies('6', '', pokedex).en).toBe('Charizard');
    expect(resolveSpecies('', 'Glurak', pokedex).en).toBe('Charizard');
    expect(resolveSpecies('', 'charizard', pokedex).id).toBe(6);
    expect(resolveSpecies('', 'Alolan Vulpix', pokedex).id).toBe(37);
    expect(resolveSpecies('', 'Shadow Mewtwo (Armored)', pokedex).id).toBe(150);
    expect(resolveSpecies('', 'Missingno', pokedex)).toBeNull();
  });
});
