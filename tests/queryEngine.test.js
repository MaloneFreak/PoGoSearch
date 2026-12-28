import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import { FRIEND_KEYS, KEYWORDS, SUPPORTED_LANGS } from '../src/data/keywords.js';
import {
  compressDexIds,
  formatDexRangesString,
  formatRange,
  getSpeciesIndex,
  getSpeciesLabel,
  parseSearchString,
  sanitizeState,
  searchSpecies,
  serializeQuery,
  serializeTerm,
  translateSearchString,
} from '../src/core/queryEngine.js';

describe('queryEngine — range formatting & dex compression', () => {
  it('formats exact, bounded, open-ended, and swapped ranges', () => {
    expect(formatRange(100, 100)).toBe('100');
    expect(formatRange(100, 500)).toBe('100-500');
    expect(formatRange(500, 100)).toBe('100-500');
    expect(formatRange(100, null)).toBe('100-');
    expect(formatRange(null, 1500)).toBe('-1500');
    expect(formatRange('', '')).toBe('');
  });

  it('compresses contiguous dex IDs cleanly', () => {
    expect(compressDexIds([1, 2, 3, 5, 7, 8, 9, 2])).toEqual([
      { min: 1, max: 3 },
      { min: 5, max: 5 },
      { min: 7, max: 9 },
    ]);
    expect(formatDexRangesString([1, 2, 3, 5, 7, 8, 9])).toBe('1-3,5,7-9');
  });
});

describe('queryEngine — trilingual serialization (EN / PT-BR / DE)', () => {
  it('serializes verified game-specific terms in EN, PT-BR, and DE', () => {
    expect(serializeTerm({ kind: 'keyword', key: 'candyxl' }, 'en')).toBe('candyxl');
    expect(serializeTerm({ kind: 'keyword', key: 'candyxl' }, 'pt')).toBe('doce GG');
    expect(serializeTerm({ kind: 'keyword', key: 'candyxl' }, 'de')).toBe('bonbonxl');

    expect(serializeTerm({ kind: 'keyword', key: 'unova' }, 'en')).toBe('unova');
    expect(serializeTerm({ kind: 'keyword', key: 'unova' }, 'pt')).toBe('unova');
    expect(serializeTerm({ kind: 'keyword', key: 'unova' }, 'de')).toBe('einall');

    expect(serializeTerm({ kind: 'iv', key: 'attack', min: 0, max: 1 }, 'en')).toBe('0-1attack');
    expect(serializeTerm({ kind: 'iv', key: 'attack', min: 0, max: 1 }, 'pt')).toBe('0-1ataque');
    expect(serializeTerm({ kind: 'iv', key: 'attack', min: 0, max: 1 }, 'de')).toBe('0-1angriffs-wert');

    expect(serializeTerm({ kind: 'iv', key: 'defense', min: 3, max: 4 }, 'en')).toBe('3-4defense');
    expect(serializeTerm({ kind: 'iv', key: 'defense', min: 3, max: 4 }, 'pt')).toBe('3-4defesa');
    expect(serializeTerm({ kind: 'iv', key: 'defense', min: 3, max: 4 }, 'de')).toBe('3-4verteidigungs-wert');

    expect(serializeTerm({ kind: 'range', key: 'maxmove', min: 1, max: null }, 'pt')).toBe('movimentomax1-');
    expect(serializeTerm({ kind: 'range', key: 'maxguard', min: 2, max: 3 }, 'pt')).toBe('guardamax2-3');
    expect(serializeTerm({ kind: 'range', key: 'maxspirit', min: 1, max: 3 }, 'pt')).toBe('espiritomax1-3');

    expect(serializeTerm({ kind: 'range', key: 'maxmove', min: 1, max: null }, 'de')).toBe('dynaattacke1-');
    expect(serializeTerm({ kind: 'range', key: 'maxguard', min: 2, max: 3 }, 'de')).toBe('dynawall2-3');
    expect(serializeTerm({ kind: 'range', key: 'maxspirit', min: 1, max: 3 }, 'de')).toBe('dynakampfgeist1-3');
  });

  it('serializes complex combined queries respecting AND/OR precedence and negation', () => {
    const state = {
      mode: 'storage',
      clauses: [
        { terms: [{ kind: 'star', value: '4*' }] },
        { terms: [{ kind: 'keyword', key: 'shiny' }] },
        { terms: [{ kind: 'keyword', key: 'shadow', negated: true }] },
        { terms: [{ kind: 'type', key: 'fire' }] },
      ],
    };
    expect(serializeQuery(state, 'pt')).toBe('4*&brilhante&!sombroso&fogo');
    expect(serializeQuery(state, 'en')).toBe('4*&shiny&!shadow&fire');
    expect(serializeQuery(state, 'de')).toBe('4*&schillernd&!crypto&feuer');
  });

  it('serializes friends list queries properly', () => {
    const friendsState = {
      mode: 'friends',
      clauses: [
        { terms: [{ kind: 'keyword', key: 'giftable' }] },
        { terms: [{ kind: 'keyword', key: 'interactable' }] },
      ],
    };
    expect(serializeQuery(friendsState, 'en')).toBe('giftable&interactable');
    expect(serializeQuery(friendsState, 'pt')).toBe('presenteável&interagir');
    expect(serializeQuery(friendsState, 'de')).toBe('schenkbar&interaktionsfähig');
  });
});

describe('queryEngine — parsing, translation & warnings', () => {
  it('translates EN -> PT-BR -> DE -> EN round-trip accurately', () => {
    const en = '4*&shiny&!shadow&fire&cp-1500&0-1attack&3-4defense&@1water';
    const pt = translateSearchString(en, 'pt', 'auto', pokedex);
    expect(pt.detectedLang).toBe('en');
    expect(pt.output).toBe('4*&brilhante&!sombroso&fogo&pc-1500&0-1ataque&3-4defesa&@1água');

    const de = translateSearchString(pt.output, 'de', 'auto', pokedex);
    expect(de.detectedLang).toBe('pt');
    expect(de.output).toBe('4*&schillernd&!crypto&feuer&wp-1500&0-1angriffs-wert&3-4verteidigungs-wert&@1wasser');

    const back = translateSearchString(de.output, 'en', 'auto', pokedex);
    expect(back.detectedLang).toBe('de');
    expect(back.output).toBe(en);
  });

  it('translates German and English Pokémon species names bidirectionally', () => {
    const deRes = translateSearchString('+Charizard&shiny', 'de', 'auto', pokedex);
    expect(deRes.output).toBe('+Glurak&schillernd');

    const enRes = translateSearchString('+Glurak&schillernd', 'en', 'auto', pokedex);
    expect(enRes.output).toBe('+Charizard&shiny');
  });

  it('detects syntax warnings (space after !, parentheses, shortcut keywords)', () => {
    const p1 = parseSearchString('! shiny&(4*,3*)', 'en', pokedex);
    expect(p1.warnings.some((w) => w.code === 'spaceAfterBang')).toBe(true);
    expect(p1.warnings.some((w) => w.code === 'parens')).toBe(true);

    const p2 = parseSearchString('@megahorn&@counter', 'en', pokedex);
    expect(p2.warnings.some((w) => w.code === 'shortcut')).toBe(true);
  });
});

describe('queryEngine — species index', () => {
  it('builds the index once per Pokédex and matches names without accents', () => {
    expect(getSpeciesIndex(pokedex)).toBe(getSpeciesIndex(pokedex));
    expect(getSpeciesIndex(pokedex).byId.get(669).en).toBe('Flabébé');
    expect(translateSearchString('flabebe', 'de', 'auto', pokedex).output).toBe('Flabébé');
    expect(translateSearchString('+glurak', 'en', 'auto', pokedex).output).toBe('+Charizard');
  });
});

describe('queryEngine — Spanish', () => {
  it('writes the keywords of each Spanish version of the game', () => {
    const query = parseSearchString('shiny&mythical&fighting&bug&unova&@special', 'en', pokedex).state;
    expect(serializeQuery(query, 'es', pokedex)).toBe('variocolor&singular&lucha&bicho&teselia&@especial');
    expect(serializeQuery(query, 'es419', pokedex)).toBe('brillante&mítico&pelea&insecto&unova&@especial');
  });

  it('reads both Spanish versions and tells them apart', () => {
    const spain = translateSearchString('4*&variocolor&!oscuro&fuego', 'en', 'auto', pokedex);
    expect(spain).toMatchObject({ detectedLang: 'es', output: '4*&shiny&!shadow&fire' });
    const latam = translateSearchString('4*&brillante&!oscuro&fuego', 'en', 'auto', pokedex);
    expect(latam).toMatchObject({ detectedLang: 'es419', output: '4*&shiny&!shadow&fire' });
  });

  it('keeps every keyword the same after a round trip in every game language', () => {
    for (const lang of SUPPORTED_LANGS) {
      for (const key of Object.keys(KEYWORDS)) {
        const mode = FRIEND_KEYS.includes(key) ? 'friends' : 'storage';
        const text = serializeQuery({ mode, clauses: [{ terms: [{ kind: 'keyword', key }] }] }, lang, pokedex);
        const [term] = parseSearchString(text, lang, pokedex, mode).state.clauses[0].terms;
        expect(`${lang} ${text} -> ${serializeTerm(term, 'en')}`).toBe(`${lang} ${text} -> ${KEYWORDS[key].en}`);
      }
    }
  });
});

describe('queryEngine — species names in every language', () => {
  it('writes the names Pokémon GO uses in Brazilian Portuguese and Spanish', () => {
    const query = {
      clauses: [{ terms: [{ kind: 'species', value: 'Great Tusk', family: true }, { kind: 'species', value: 'Type: Null' }] }],
    };
    expect(serializeQuery(query, 'pt', pokedex)).toBe('+Presa Grande,Tipo Nulo');
    expect(serializeQuery(query, 'es', pokedex)).toBe('+Colmilargo,Código Cero');
  });

  it('suggests species by name in any language or by number, best match first', () => {
    expect(searchSpecies('glurak', pokedex)[0].en).toBe('Charizard');
    expect(searchSpecies('mew', pokedex).map((sp) => sp.en)).toEqual(['Mewtwo', 'Mew']);
    expect(searchSpecies('#150', pokedex)[0].en).toBe('Mewtwo');
    expect(searchSpecies('', pokedex)).toEqual([]);
  });

  it('shows the matched name next to the local one', () => {
    const [charizard] = searchSpecies('glurak', pokedex);
    expect(getSpeciesLabel(charizard, 'pt', 'glurak')).toBe('Charizard · Glurak');
    expect(getSpeciesLabel(charizard, 'pt', 'chari')).toBe('Charizard');
    expect(getSpeciesLabel(charizard, 'de', 'chari')).toBe('Glurak · Charizard');
  });
});

describe('queryEngine — outside data', () => {
  it('warns that the game ignores "!" before IV filters', () => {
    const codes = parseSearchString('!4attack', 'en', pokedex).warnings.map((w) => w.code);
    expect(codes).toContain('negatedIv');
  });

  it('drops unknown terms and fields from imported searches', () => {
    const state = sanitizeState({
      mode: 'other',
      clauses: [
        { terms: [{ kind: 'keyword', key: 'shiny', extra: '<img>' }, { kind: 'keyword', key: 'constructor' }, null] },
        { terms: [{ kind: 'nope' }] },
        'x',
      ],
    });
    expect(state).toEqual({ mode: 'storage', clauses: [{ terms: [{ kind: 'keyword', key: 'shiny', negated: false }] }] });
    expect(sanitizeState({ clauses: 'x' })).toBeNull();
  });
});
