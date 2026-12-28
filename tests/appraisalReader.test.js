import { describe, expect, it } from 'vitest';
import pokedex from '../src/data/pokedex.json';
import { findCpDigits, findNicknameIvs, readAppraisalBars, readPokemonScreen, splitNicknameIvs } from '../src/core/appraisalReader.js';

const WHITE = [255, 255, 255];
const ORANGE = [240, 167, 74];
const PINK = [221, 128, 128];
const GRAY = [225, 225, 225];
const RED = [190, 80, 80];

function createImage(width, height, color) {
  const data = new Uint8ClampedArray(width * height * 4);
  const image = { data, width, height };
  fill(image, 0, 0, width, height, color);
  return image;
}

function fill({ data, width }, x0, y0, w, h, color) {
  for (let y = Math.round(y0); y < Math.round(y0 + h); y++) {
    for (let x = Math.round(x0); x < Math.round(x0 + w); x++) data.set([...color, 255], (y * width + x) * 4);
  }
}

/** Screen of the appraisal with the sizes of a real one, 720 pixels wide. */
function drawAppraisal(ivs, { scale = 1, color = ORANGE, top = 1058 } = {}) {
  const image = createImage(720 * scale, 1568 * scale, RED);
  const draw = (x, y, w, h, c) => fill(image, x * scale, y * scale, w * scale, h * scale, c);
  draw(50, top, 320, 250, WHITE);
  ivs.forEach((iv, i) => {
    const y = top + 74 + i * 66;
    draw(85, y - 32, 150, 14, color); // title
    for (let part = 0; part < 3; part++) {
      const filled = Math.min(Math.max(iv - part * 5, 0), 5);
      draw(85 + part * 84, y, 82, 15, GRAY);
      draw(85 + part * 84, y, (82 * filled) / 5, 15, color);
    }
  });
  return image;
}

describe('IVs from the bars of the appraisal', () => {
  it('reads every value, at the size of different phones', () => {
    for (const scale of [0.5, 1, 1.5]) {
      for (let iv = 0; iv <= 15; iv++) {
        expect(readAppraisalBars(drawAppraisal([iv, 15 - iv, 7], { scale }))).toEqual({ atk: iv, def: 15 - iv, sta: 7 });
      }
    }
  });

  it('reads the pink bars of a perfect one, and the box further down for one in a gym', () => {
    expect(readAppraisalBars(drawAppraisal([15, 15, 15], { color: PINK }))).toEqual({ atk: 15, def: 15, sta: 15 });
    expect(readAppraisalBars(drawAppraisal([8, 8, 9], { top: 1097 }))).toEqual({ atk: 8, def: 8, sta: 9 });
  });

  it('finds nothing when the appraisal is not open', () => {
    expect(readAppraisalBars(createImage(720, 1568, WHITE))).toBe(null);
    expect(readAppraisalBars(drawAppraisal([10, 10]))).toBe(null);
  });
});

describe('CP of a single Pokémon', () => {
  const drawCp = (digits, label = true) => {
    const image = createImage(720, 1568, [60, 50, 90]);
    if (label) fill(image, 268, 107, 18, 27, WHITE);
    for (let i = 0; i < digits; i++) fill(image, 295 + i * 34, 93, 24, 41, WHITE);
    fill(image, 60, 160, 600, 5, WHITE); // the arc
    return image;
  };

  it('finds the digits after the label', () => {
    for (const count of [2, 3, 4]) {
      const found = findCpDigits(drawCp(count));
      expect(found.digits).toHaveLength(count);
      expect(found.labeled).toBe(true);
    }
  });

  it('warns when the label is not there, because a digit may be hidden', () => {
    expect(findCpDigits(drawCp(3, false)).labeled).toBe(false);
  });

  it('finds nothing on the storage list, where the text is dark', () => {
    expect(findCpDigits(createImage(720, 1568, WHITE))).toBe(null);
  });
});

describe('IVs in the nickname', () => {
  const DARK = [68, 105, 108];
  const name = { y0: 300, y1: 330 };
  const area = { x0: 0, x1: 360 };

  /** Dark circles with white bars as digits. */
  const drawCircles = (digitsOfEach, { left = 150, size = 40 } = {}) => {
    const image = createImage(1080, 600, WHITE);
    digitsOfEach.forEach((digits, i) => {
      const x0 = left + i * (size + 3);
      const y0 = 315 - size / 2;
      for (let y = 0; y < size; y++) {
        const half = Math.sqrt((size / 2) ** 2 - (y + 0.5 - size / 2) ** 2);
        fill(image, x0 + size / 2 - half, y0 + y, half * 2, 1, DARK);
      }
      for (let d = 0; d < digits; d++) fill(image, x0 + size / 2 - digits * 5 + d * 10 + 2, y0 + size * 0.27, 6, size * 0.46, WHITE);
    });
    return image;
  };

  it('finds the digits of the three circles', () => {
    const found = findNicknameIvs(drawCircles([2, 1, 2]), name, area);
    expect(found.x0).toBe(150);
    expect(found.x1).toBe(275);
    expect(found.digits.map((digits) => digits.length)).toEqual([2, 1, 2]);
  });

  it('finds nothing without three circles, or when they belong to the Pokémon next to it', () => {
    expect(findNicknameIvs(drawCircles([2, 2]), name, area)).toBe(null);
    expect(findNicknameIvs(drawCircles([2, 2, 2], { left: 400 }), name, area)).toBe(null);
    expect(findNicknameIvs(createImage(1080, 600, WHITE), name, area)).toBe(null);
  });

  it('gives each circle its number, and nothing when a digit is missing', () => {
    const digits = [['1', '4'], ['0'], ['1', '5']];
    expect(splitNicknameIvs('14 0 15', digits)).toEqual({ atk: 14, def: 0, sta: 15 });
    expect(splitNicknameIvs('14015', digits)).toEqual({ atk: 14, def: 0, sta: 15 });
    expect([splitNicknameIvs('14 0 1', digits), splitNicknameIvs('14 0 19', digits), splitNicknameIvs('', digits)]).toEqual([null, null, null]);
  });
});

describe('screen of a single Pokémon', () => {
  const words = [
    { text: 'Ho-Oh', x0: 430, y0: 966, x1: 650, y1: 1016 },
    { text: 'New', x0: 370, y0: 2120, x1: 440, y1: 2153 },
  ];

  it('puts name, CP and IVs together', () => {
    const cp = { text: '2705', confidence: 95, digits: 4, labeled: true };
    const ivs = { atk: 12, def: 14, sta: 14 };
    expect(readPokemonScreen(words, 1080, cp, ivs, pokedex)).toMatchObject({ dex: 250, name: 'Ho-Oh', cp: 2705, unsure: false, ...ivs });
  });

  it('leaves the CP empty when it was not clear', () => {
    const cp = { text: '705', confidence: 57, digits: 3, labeled: false };
    expect(readPokemonScreen(words, 1080, cp, null, pokedex)).toMatchObject({ dex: 250, cp: null, unsure: true });
  });

  it('leaves the CP empty when it has more numbers than there are digits', () => {
    const cp = { text: '3886', confidence: 95, digits: 3, labeled: true };
    expect(readPokemonScreen(words, 1080, cp, null, pokedex).cp).toBeNull();
  });
});
