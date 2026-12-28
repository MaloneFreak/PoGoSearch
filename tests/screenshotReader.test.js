import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json';
import { cleanReadName, detectGameLang, findKnown, joinScreenshots, matchNameStart, matchReadName, readCp, readStorageScreenshot } from '../src/core/screenshotReader.js';

const WIDTH = 900;
const word = (text, x, y, height = 30) => ({ text, x0: x - text.length * 8, x1: x + text.length * 8, y0: y, y1: y + height });
const nameOf = (text) => matchReadName(text, pokedex)?.en ?? null;

/** Words of a storage screenshot, three Pokémon per row. */
function storageWords(pokemon, top = 200) {
  return pokemon.flatMap(([cp, name], i) => {
    const x = 150 + (i % 3) * 300;
    const y = top + Math.floor(i / 3) * 330;
    return [cp && word(cp, x, y), name && word(name, x, y + 260)].filter(Boolean);
  });
}

const read = (words) => readStorageScreenshot(words, WIDTH, pokedex).map(({ dex, name, cp }) => [dex, name, cp]);

describe('reading the CP', () => {
  it('reads the label of every game language, with usual misreadings', () => {
    expect(['CP712', 'PC712', 'WP712', 'pc 712', 'rc712', 'pc/12', 'pcl222', 'pcl1622', 'c»3266', '#635'].map(readCp)).toEqual([
      712, 712, 712, 712, 712, 712, 1222, 1622, 3266, 635,
    ]);
  });

  it('ignores other text', () => {
    expect(['(1234/3000)', 'Crobat', 'PC', 'PCOI', 'CP5', '14:32', 'crd28'].map(readCp)).toEqual(Array(7).fill(null));
  });
});

describe('matching the name', () => {
  it('accepts names in other languages, a few wrong letters and nicknames that keep the name', () => {
    expect(nameOf('Bisasam')).toBe('Bulbasaur');
    expect(nameOf('Charlzard')).toBe('Charizard');
    expect(nameOf('Mr.Mime')).toBe('Mr. Mime');
    expect(nameOf('Farfetchd')).toBe("Farfetch'd");
    expect(nameOf('Pikachu 98')).toBe('Pikachu');
    expect(['100Glurak', '98 Glurak', '100 My buddy'].map(nameOf)).toEqual(['Charizard', 'Charizard', null]);
  });

  it('leaves the choice to the person when it is not clear', () => {
    expect(nameOf('Nidoran')).toBe(null); // male or female
    expect(nameOf('My buddy')).toBe(null);
    expect(nameOf('')).toBe(null);
  });

  it('knows the names that Poke Genie cuts to make room for the IVs', () => {
    // How the reader has seen the circles with the IVs after "Letark", from Letarking.
    for (const text of ['LetarkQOQ', 'Letark QOD', 'Letark@QOD 26', 'Letark @ QO', '® LetarkQOQ']) {
      expect(nameOf(text)).toBe('Slaking');
      expect(cleanReadName(text)).toBe('Letark');
    }
    expect(nameOf('KabutoQOQ')).toBe(null); // Kabuto or Kabutops
    expect(['Letark', '® Glurak', 'Abra', 'Kabuto', 'Zzzzzz', ''].map((text) => matchNameStart(text, pokedex)?.en ?? null)).toEqual([
      'Slaking', 'Charizard', 'Abra', null, null, null,
    ]);
    expect(['BigBuddy', 'Ho-Oh', 'Iron Jugulis', 'Nidoran♂'].map(cleanReadName)).toEqual(['BigBuddy', 'Ho-Oh', 'Iron Jugulis', 'Nidoran♂']);
  });

  it('finds every species by its own name, except the two Nidoran', () => {
    const missed = pokedex.filter((sp) => nameOf(sp.en) !== sp.en).map((sp) => sp.en);
    expect(missed).toEqual(['Nidoran♀', 'Nidoran♂']);
  });
});

describe('game language of the screenshots', () => {
  const langOf = (...names) => detectGameLang(names.map((name) => ({ dex: matchReadName(name, pokedex)?.id ?? null, name })), pokedex);

  it('comes from the names that only exist in one language', () => {
    expect(langOf('Pikachu', 'Relaxo', 'Mewtu')).toBe('de');
    expect(langOf('Letarking')).toBe('de');
    expect(detectGameLang([{ dex: 289, name: 'Letark' }], pokedex)).toBe('de'); // cut by Poke Genie
    expect(langOf('Relaxo', 'Glurak', 'Snorlax')).toBe('de'); // one nickname in English
  });

  it('stays open when the names fit several languages, or when there are none', () => {
    expect(langOf('Snorlax', 'Charizard')).toBeNull();
    expect(langOf('Pikachu')).toBeNull();
    expect(langOf('My buddy')).toBeNull();
    expect(langOf()).toBeNull();
  });
});

describe('reading a storage screenshot', () => {
  it('pairs each CP with the name below it and ignores the rest of the screen', () => {
    const words = [
      word('14:32', 80, 20),
      word('POKÉMON', 380, 80),
      word('(1234', 540, 80),
      word('/3000)', 640, 80),
      ...storageWords([['pc3266', 'Dragonite'], ['pc712', 'Pikachu'], ['pc2889', 'Charizard'], ['pc10', 'Eevee']]),
    ];
    expect(read(words)).toEqual([
      [149, 'Dragonite', 3266],
      [25, 'Pikachu', 712],
      [6, 'Charizard', 2889],
      [133, 'Eevee', 10],
    ]);
  });

  it('reads a label apart from its number, and names with two words', () => {
    const words = [word('PC', 110, 210, 18), word('1500', 160, 200), word('Mr.', 120, 460), word('Mime', 180, 460)];
    expect(read(words)).toEqual([[122, 'Mr. Mime', 1500]]);
  });

  it('keeps what it could not read completely, for the person to fill in', () => {
    const words = storageWords([['pc500', 'My buddy'], ['pc600', ''], ['', 'Snorlax'], ['pc700', 'Eevee']]);
    expect(read(words)).toEqual([
      [null, 'My buddy', 500],
      [null, '', 600],
      [143, 'Snorlax', null],
      [133, 'Eevee', 700],
    ]);
  });

  it('leaves out the rows cut off at the top and at the bottom', () => {
    const top = [word('Bisaflor', 150, 180), word('Golking', 450, 180)];
    const words = [...top, ...storageWords([['1701', 'Tauboss'], ['1302', 'Sleimok'], ['2603', 'Dragoran'], ['1904', ''], ['1206', '']], 300)];
    expect(read(words).map(([, , cp]) => cp)).toEqual([1701, 1302, 2603]);
  });

  it('is not misled by the total on top, by the tag before a name or by a wing that touches the CP', () => {
    const words = [
      word('(135)', 450, 90, 20),
      ...storageWords([['404', '® Nidoran'], ['1306', '* Hypno'], ['2605', '» Dragoran']]),
      word('11', 450, 300, 34),
    ];
    words.find(({ text }) => text === '2605').y1 += 60;
    expect(read(words)).toEqual([
      [null, 'Nidoran', 404],
      [97, 'Hypno', 1306],
      [149, 'Dragoran', 2605],
    ]);
  });

  it('marks a CP that the text reader was not sure about', () => {
    const words = storageWords([['1500', 'Mew'], ['712', 'Pikachu']]).map((item) => ({ ...item, confidence: item.text === '712' ? 40 : 95 }));
    expect(readStorageScreenshot(words, WIDTH, pokedex).map(({ unsure }) => unsure)).toEqual([false, true]);
  });

  it('finds nothing in other pictures', () => {
    expect(read([word('Hello', 200, 200), word('world', 400, 200)])).toEqual([]);
    expect(read([])).toEqual([]);
  });
});

describe('joining screenshots', () => {
  const pikachu = { dex: 25, name: 'Pikachu', cp: 712 };
  const eevee = { dex: 133, name: 'Eevee', cp: 300 };

  it('counts once what shows up again after scrolling, but keeps real duplicates', () => {
    expect(joinScreenshots([[pikachu, eevee], [eevee, pikachu]])).toEqual([pikachu, eevee]);
    expect(joinScreenshots([[eevee, eevee], [eevee, pikachu]])).toEqual([eevee, eevee, pikachu]);
  });

  it('points out what the collection already has, once for each entry', () => {
    const collection = [{ dex: 25, cp: 712, caught: true }, { dex: 133, cp: 300, caught: false }];
    expect(findKnown([pikachu, pikachu, eevee], collection)).toEqual([true, false, false]);
  });

  it('adds the IVs of the appraisal to the same Pokémon', () => {
    const ivs = { atk: 12, def: 14, sta: 14 };
    expect(joinScreenshots([[pikachu, eevee], [{ ...pikachu, ...ivs }]])).toEqual([{ ...pikachu, ...ivs }, eevee]);
    expect(joinScreenshots([[{ ...pikachu, ...ivs }], [{ ...pikachu, ...ivs, atk: 1 }]])).toHaveLength(2);

    const stored = { dex: 25, cp: 712, caught: true, atk: null, def: null, sta: null };
    expect(findKnown([{ ...pikachu, ...ivs }], [stored])).toEqual([false]);
    expect(findKnown([{ ...pikachu, ...ivs }], [{ ...stored, ...ivs }])).toEqual([true]);
    expect(findKnown([pikachu], [{ ...stored, ...ivs }])).toEqual([true]);
  });
});
