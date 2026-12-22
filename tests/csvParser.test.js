import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import {
  buildDuplicateCleanupQuery,
  buildDuplicateCleanupQuery,
  buildMissingShinyQuery,
  buildOwnedSpeciesQuery,
  buildSelectedRowsQuery,
  detectCSVFormat,
  detectDelimiter,
  normalizeCollection,
  parseCSVText,
  resolveSpecies,
  buildTradeWishlistQuery,
  getTradeWishlistIds,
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

    const missingShinyOwned = buildMissingShinyQuery(col, pokedex, { region: 'kanto', ownedOnly: true });
    expect(serializeQuery(missingShinyOwned, 'en')).toBe('1-2');
  });

  it('parses real German PokeGenie export without confusing Index, Datum Gefangen, Staub, or PvP columns', () => {
    const csv = [
      'Index,Name,Form,Pokemon,Geschlecht,WP,KP,Angr. IV,Ver. IV,Ausd. IV,Durchschn. IV,Min-Level,Max-Level,Schnelle-Attacke,Sturmattacke,Sturmattacke 2,Scandatum,Datum Gefangen,Gewicht,Größe,Glücks,Crypto/Erlöstes,Favorit,Staub,Rang % (G),Rang # (G),Stat Prod (G),Staub-Kosten (G),Bonbon-Kosten (G),Name (G),Form (G),Cry/Erl (G)',
      '1,Tentoxa,,73,♀,1239,115,15,15,13,95.6,18.0,18.0,Säure,Blizzard,,"2026-12-18 18:20",,67.27kg,1.8m,0,0,0,2200,27.55%,2968,93.90%,17400,15,Tentoxa,,2',
      '2,Tentoxa,,73,♂,810,92,,,,51.1,12.0,12.0,Säure,Siedewasser,,"2026-12-18 18:19",01.12.2026,55.0kg,1.6m,0,0,0,1300,10.00%,3500,90.00%,10000,10,Tentoxa,,0',
      '3,Knuddeluff,,40,♀,952,175,15,15,15,100.0,18.0,18.0,Klaps,Knuddler,,"2026-12-18 18:19",,15.67kg,1.11m,1,0,1,2200,37.83%,1704,95.25%,65400,58,Knuddeluff,,0',
      '4,Nockchan,,107,♂,938,71,,,,58.9,15.0,15.0,,Feuerschlag,,"2026-12-18 18:19",,49.11kg,1.48m,0,1,0,1900,3.26%,3831,92.42%,41900,39,Nockchan,,1',
      '5,Georok,Normal,75,♀,1111,95,,,,77.8,22.0,22.0,,,,"2026-12-18 18:19",,7.12kg,0.91m,0,2,0,3000,44.10%,1448,95.67%,59000,52,Georok,Normal,2',
    ].join('\n');

    const parsed = parseCSVText(csv);
    const { format, mapping } = detectCSVFormat(parsed.headers, parsed.rows);
    expect(format).toBe('pokegenie');
    expect(mapping.dex).toBe(3); // Pokemon (NOT Index at col 0)
    expect(mapping.name).toBe(1); // Name
    expect(mapping.cp).toBe(5); // WP
    expect(mapping.hp).toBe(6); // KP
    expect(mapping.atk).toBe(7); // Angr. IV
    expect(mapping.def).toBe(8); // Ver. IV
    expect(mapping.sta).toBe(9); // Ausd. IV (NOT Staub at col 23)
    expect(mapping.ivPct).toBe(10); // Durchschn. IV
    expect(mapping.caught).toBe(-1); // Datum Gefangen must NOT map to caught
    expect(mapping.shiny).toBe(-1);
    expect(mapping.lucky).toBe(20); // Glücks
    expect(mapping.shadow).toBe(21); // Crypto/Erlöstes (NOT Cry/Erl (G))
    expect(mapping.purified).toBe(21);
    expect(mapping.favorite).toBe(22); // Favorit

    // Also works identically when detectCSVFormat is called with headers only
    expect(detectCSVFormat(parsed.headers)).toEqual({ format, mapping });

    const col = normalizeCollection(parsed.rows, mapping, pokedex);
    expect(col.stats.totalRows).toBe(5);
    expect(col.stats.ownedRows).toBe(5);
    expect(col.stats.uniqueSpecies).toBe(4);
    expect(col.stats.hundoCount).toBe(1);
    expect(col.stats.shadowCount).toBe(1);
    expect(col.stats.duplicateCount).toBe(1);
    expect(col.stats.hasShinyData).toBe(false);

    expect(col.entries[0]).toMatchObject({
      dex: 73,
      nameEn: 'Tentacruel',
      cp: 1239,
      atk: 15,
      def: 15,
      sta: 13,
      ivPct: 95.6,
      caught: true,
      shadow: false,
      purified: false,
    });
    expect(col.entries[2].lucky).toBe(true);
    expect(col.entries[2].favorite).toBe(true);
    expect(col.entries[3].shadow).toBe(true);
    expect(col.entries[3].purified).toBe(false);
    expect(col.entries[4].shadow).toBe(false);
    expect(col.entries[4].purified).toBe(true);

    expect(serializeQuery(buildOwnedSpeciesQuery(col, pokedex), 'de')).toBe('40,73,75,107');
    expect(serializeQuery(buildDuplicateCleanupQuery(col), 'de')).toBe(
      '73&0*,1*,2*&!schillernd&!glücks&!crypto&!favorit'
    );
  });

  it('parses English and Portuguese PokeGenie exports with Catch Date and numeric Shadow/Purified enums', () => {
    const enCsv = [
      'Index,Name,Form,Pokemon Number,Gender,CP,HP,Atk IV,Def IV,Sta IV,IV Avg,Level Min,Scan Date,Catch Date,Lucky,Shadow/Purified,Favorite,Dust,Name (G)',
      '1,Mewtwo,,150,,4178,193,15,15,15,100.0,40.0,2026-12-18,,0,1,1,10000,Mewtwo',
      '2,Dragonite,,149,M,3500,170,,,,84.4,35.0,2026-12-18,2026-01-10,1,2,0,8000,Dragonite',
    ].join('\n');
    const parsedEn = parseCSVText(enCsv);
    const detEn = detectCSVFormat(parsedEn.headers, parsedEn.rows);
    expect(detEn.format).toBe('pokegenie');
    expect(detEn.mapping.dex).toBe(3);
    expect(detEn.mapping.caught).toBe(-1);
    const colEn = normalizeCollection(parsedEn.rows, detEn.mapping, pokedex);
    expect(colEn.stats.uniqueSpecies).toBe(2);
    expect(colEn.stats.shadowCount).toBe(1);
    expect(colEn.entries[0].shadow).toBe(true);
    expect(colEn.entries[1].purified).toBe(true);
    expect(colEn.entries[1].lucky).toBe(true);

    const ptCsv = [
      'Índice,Nome,Forma,Pokémon,Gênero,PC,PS,IV de Ataque,IV de Defesa,IV de PS,IV Médio,Ataque Rápido,Data da Leitura,Data de Captura,Sortudo,Sombroso/Purificado,Favorito',
      '1,Gengar,,94,M,2540,128,14,13,15,93.3,Garra Sombria,2026-12-18,,0,1,1',
      '2,Charizard,,6,M,2889,153,15,15,15,100.0,Giro de Fogo,2026-12-18,10/12/2026,1,2,0',
    ].join('\n');
    const parsedPt = parseCSVText(ptCsv);
    const detPt = detectCSVFormat(parsedPt.headers, parsedPt.rows);
    expect(detPt.format).toBe('pokegenie');
    expect(detPt.mapping.dex).toBe(3);
    expect(detPt.mapping.atk).toBe(7); // IV de Ataque (NOT Ataque Rápido)
    expect(detPt.mapping.caught).toBe(-1); // Data de Captura must NOT map to caught
    const colPt = normalizeCollection(parsedPt.rows, detPt.mapping, pokedex);
    expect(colPt.ownedDexIds).toEqual([6, 94]);
    expect(colPt.stats.hundoCount).toBe(1);
    expect(colPt.stats.shadowCount).toBe(1);
    expect(colPt.entries[1].purified).toBe(true);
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

describe('csvParser — trade wish list', () => {
  const collect = (csv) => {
    const { headers, rows } = parseCSVText(csv);
    return normalizeCollection(rows, detectCSVFormat(headers, rows).mapping, pokedex);
  };

  it('asks a friend for the species that are missing', () => {
    const col = collect('Dex,Name,Caught\n1,Bulbasaur,yes\n2,Ivysaur,yes\n6,Charizard,yes\n7,Squirtle,no');
    const query = buildTradeWishlistQuery(col, pokedex, { region: 'kanto' });
    // Mew (151) is mythical, so nobody can trade it.
    expect(serializeQuery(query, 'pt', pokedex)).toBe('3-5,7-150&!trocado&!sombroso');
    expect(serializeQuery(query, 'es', pokedex)).toBe('3-5,7-150&!intercambiados&!oscuro');
  });

  it('asks for shinies of species already caught', () => {
    const col = collect('Dex,Name,Caught,Shiny\n1,Bulbasaur,yes,yes\n2,Ivysaur,yes,no');
    const query = buildTradeWishlistQuery(col, pokedex, { kind: 'shiny', region: 'kanto' });
    expect(serializeQuery(query, 'en', pokedex)).toBe('2-150&shiny&!traded&!shadow');
  });

  it('keeps the two mythicals that can be traded and is empty when nothing is missing', () => {
    const none = { ownedDexIds: [], shinyDexIds: [] };
    const ids = getTradeWishlistIds(none, pokedex);
    expect(ids).toContain(808);
    expect(ids).toContain(809);
    expect(ids).not.toContain(251);
    const all = { ownedDexIds: pokedex.map((sp) => sp.id), shinyDexIds: [] };
    expect(buildTradeWishlistQuery(all, pokedex).clauses).toEqual([]);
  });

  it('suggests no duplicate cleanup when there is no strong copy to keep', () => {
    const weak = collect('Dex,Name,CP,Atk IV,Def IV,Sta IV\n1,Bulbasaur,100,1,1,1\n1,Bulbasaur,120,2,2,2');
    expect(buildDuplicateCleanupQuery(weak).clauses).toEqual([]);
    const strong = collect('Dex,Name,CP,Atk IV,Def IV,Sta IV\n1,Bulbasaur,100,1,1,1\n1,Bulbasaur,900,15,15,15');
    expect(serializeQuery(buildDuplicateCleanupQuery(strong), 'en')).toMatch(/^1&0\*,1\*,2\*&/);
  });
});
