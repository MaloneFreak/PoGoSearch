import { cleanReadName, matchReadName } from './screenshotReader.js';
import { MAX_CP, MAX_IV } from './typedPokemon.js';

// Reads the screen of a single Pokémon: CP on top, name in the middle and, with the appraisal open,
// three bars with the IVs.

const FILLED = 1; // orange, or pink when the bar is full in all three
const EMPTY = 2; // light gray
const BACKGROUND = 3; // the white box, also between the three parts of a bar

function classify(r, g, b) {
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  if (min > 242) return BACKGROUND;
  if (max - min < 14 && min > 205) return EMPTY;
  // Orange (240, 167, 74) and pink (221, 128, 128), but not the red of the screen behind the box.
  if (r > 195 && r - b > 55 && g > 95 && g < 200 && b < 170) return FILLED;
  return 0;
}

/** The bar in one line of pixels: colored and gray parts with thin white gaps, and white around it. */
function findBarInLine({ data, width }, y) {
  const maxGap = Math.max(2, width * 0.012);
  let best = null;
  let run = null;
  const close = (surrounded) => {
    if (run && surrounded && run.length > width * 0.25 && run.length < width * 0.5 && (!best || run.length > best.length)) best = run;
    run = null;
  };
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const kind = classify(data[i], data[i + 1], data[i + 2]);
    if (kind === FILLED || kind === EMPTY) {
      run ??= { x0: x, filled: 0, empty: 0, gap: 0, length: 0 };
      if (kind === FILLED) run.filled += 1;
      else run.empty += 1;
      run.gap = 0;
      run.length = x - run.x0 + 1;
    } else if (run) {
      run.gap += 1;
      // The soft edge between a colored part and the white is neither, for a pixel or two.
      if (run.gap > maxGap) close(kind === BACKGROUND);
    }
  }
  return best;
}

/**
 * IVs shown by the bars of the appraisal, or null when the appraisal is not open.
 * @param {{ data: Uint8ClampedArray, width: number, height: number }} image pixels as in ImageData
 */
export function readAppraisalBars(image) {
  const bars = [];
  for (let y = Math.floor(image.height * 0.4); y < image.height; y++) {
    const line = findBarInLine(image, y);
    if (!line) continue;
    const bar = bars.at(-1);
    const same = bar && y - bar.y1 <= 2 && Math.abs(line.x0 - bar.lines.at(-1).x0) < image.width * 0.02;
    if (same) {
      bar.lines.push(line);
      bar.y1 = y;
    } else {
      bars.push({ y0: y, y1: y, lines: [line] });
    }
  }
  const middles = bars
    .filter((bar) => bar.lines.length >= image.width * 0.008 && bar.lines.length < image.width * 0.05)
    .map((bar) => ({ ...bar.lines[Math.floor(bar.lines.length / 2)], y: (bar.y0 + bar.y1) / 2 }));
  // Three bars, one below the other, at the same distance.
  for (let i = 0; i + 2 < middles.length; i++) {
    const [a, b, c] = middles.slice(i, i + 3);
    const near = (one, other) => Math.abs(one - other) < image.width * 0.015;
    if (!near(b.y - a.y, c.y - b.y) || !near(a.x0, b.x0) || !near(b.x0, c.x0) || !near(a.length, b.length) || !near(b.length, c.length)) continue;
    const [atk, def, sta] = [a, b, c].map((bar) => Math.round((bar.filled / (bar.filled + bar.empty)) * MAX_IV));
    return { atk, def, sta };
  }
  return null;
}

/** Groups of pixels of a kind that touch each other, with their box, in some lines of the picture. */
function findShapes(width, fromY, toY, isKind) {
  const seen = new Uint8Array(width * toY);
  const shapes = [];
  for (let start = fromY * width; start < seen.length; start++) {
    if (seen[start] || !isKind(start)) continue;
    const pixels = [start];
    const box = { x0: width, y0: toY, x1: 0, y1: 0, pixels };
    seen[start] = 1;
    for (let i = 0; i < pixels.length; i++) {
      const x = pixels[i] % width;
      const y = (pixels[i] - x) / width;
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const next = (y + dy) * width + x + dx;
        if (x + dx < 0 || x + dx >= width || y + dy < fromY || y + dy >= toY || seen[next] || !isKind(next)) continue;
        seen[next] = 1;
        pixels.push(next);
      }
    }
    shapes.push(box);
  }
  return shapes;
}

/** Longest row of shapes with the height of the CP digits, and whether the "CP" label is before it. */
function findDigitRow(shapes, width) {
  const tolerance = width * 0.009;
  const digits = shapes
    .filter(({ x0, y0, x1, y1 }) => {
      const height = y1 - y0;
      const middle = (x0 + x1) / 2;
      return height > width * 0.04 && height < width * 0.085 && x1 - x0 < height && middle > width * 0.25 && middle < width * 0.75;
    })
    .sort((a, b) => a.x0 - b.x0);
  let best = [];
  for (const first of digits) {
    const row = [first];
    for (const shape of digits) {
      const last = row.at(-1);
      const aligned = Math.abs(shape.y0 - first.y0) < tolerance && Math.abs(shape.y1 - first.y1) < tolerance;
      if (shape.x0 > last.x0 && aligned && shape.x0 - last.x1 < width * 0.03) row.push(shape);
    }
    if (row.length > best.length) best = row;
  }
  if (best.length < 2 || best.length > 4) return null;
  const [first] = best;
  const labeled = shapes.some((shape) => {
    const ratio = (shape.y1 - shape.y0) / (first.y1 - first.y0);
    return ratio > 0.5 && ratio < 0.8 && Math.abs(shape.y1 - first.y1) < tolerance && shape.x1 < first.x0 && first.x0 - shape.x1 < width * 0.03;
  });
  return { digits: best, labeled };
}

/**
 * The digits of the CP: two to four white shapes of the same height in a row, at the top.
 * `labeled` is false when the "CP" label is not right before them, because then a digit may be
 * hidden behind the Pokémon. Null when there are no such shapes.
 */
export function findCpDigits(image) {
  const { data, width } = image;
  const height = Math.min(image.height, Math.round(width * 0.4));
  let best = null;
  // A bright background needs a stricter white, and a Pokémon in front of the digits a looser one.
  for (const minWhite of [215, 235, 190]) {
    const row = findDigitRow(
      findShapes(width, 0, height, (i) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) > minWhite),
      width
    );
    if (row?.labeled) return row;
    if (row && (!best || row.digits.length > best.digits.length)) best = row;
  }
  return best;
}

/**
 * The three dark circles with the IVs that Poke Genie writes in the nickname, side by side and of the
 * same size. Returns the white digits in each of them and where the circles start and end, or null.
 * @param {{ y0: number, y1: number }} name box of the name, or of part of it
 * @param {{ x0: number, x1: number }} area where the Pokémon is in the picture
 */
export function findNicknameIvs({ data, width, height }, name, area) {
  const size = name.y1 - name.y0;
  const top = Math.max(0, Math.round(name.y0 - size * 0.6));
  const bottom = Math.min(height, Math.round(name.y1 + size * 0.6));
  const brightness = (i) => 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  const circles = findShapes(width, top, bottom, (i) => brightness(i) < 150)
    .filter(({ x0, y0, x1, y1, pixels }) => {
      const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
      const filled = pixels.length / (w * h); // a full circle fills 79% of its box, and the digits are holes
      return x0 >= area.x0 && x1 <= area.x1 && h > width * 0.02 && Math.abs(w - h) < h * 0.12 && filled > 0.45 && filled < 0.8;
    })
    .sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i + 2 < circles.length; i++) {
    const three = circles.slice(i, i + 3);
    const [first] = three;
    const diameter = first.y1 - first.y0 + 1;
    const together = three.every((circle, k) => {
      const previous = three[k - 1];
      return !previous || (circle.x0 - previous.x1 < diameter * 0.3 && Math.abs(circle.y0 - previous.y0) < diameter * 0.12 && Math.abs(circle.y1 - previous.y1) < diameter * 0.12);
    });
    if (!together) continue;
    const digits = three.map((circle) => {
      const middleX = (circle.x0 + circle.x1) / 2;
      const middleY = (circle.y0 + circle.y1) / 2;
      const isDigit = (i) => brightness(i) >= 150 && Math.hypot((i % width) - middleX, Math.floor(i / width) - middleY) < diameter * 0.44;
      return findShapes(width, circle.y0, circle.y1 + 1, isDigit).filter((shape) => shape.y1 - shape.y0 > diameter * 0.3);
    });
    return { x0: first.x0, x1: three[2].x1, digits };
  }
  return null;
}

/** Splits the digits read in the three circles into the IVs. Null when they do not add up. */
export function splitNicknameIvs(text, digits) {
  const read = text.replace(/\s/g, '');
  if (!/^\d+$/.test(read) || read.length !== digits.flat().length) return null;
  let start = 0;
  const [atk, def, sta] = digits.map(({ length }) => {
    start += length;
    return length ? Number(read.slice(start - length, start)) : Infinity;
  });
  return Math.max(atk, def, sta) <= MAX_IV ? { atk, def, sta } : null;
}

/**
 * Pokémon on the screen of a single one.
 * @param {{ text: string, x0: number, y0: number, x1: number, y1: number }[]} words dark text on it
 * @param {{ text: string, confidence: number, digits: number, labeled: boolean }} cpText what was read
 *   in the digits, and how many there are
 * @param {{ atk: number, def: number, sta: number } | null} ivs
 */
export function readPokemonScreen(words, width, cpText, ivs, pokedex) {
  // The name is the largest text in the middle of the screen. The place and the date are below it.
  const candidates = words.filter((word) => word.y0 > width * 0.7 && word.y1 < width * 1.15 && /\p{L}/u.test(word.text));
  const largest = candidates.reduce((max, word) => (max && max.y1 - max.y0 >= word.y1 - word.y0 ? max : word), null);
  const line = largest
    ? candidates.filter((word) => word.y0 < largest.y1 && word.y1 > largest.y0).sort((a, b) => a.x0 - b.x0).map((word) => word.text).join(' ')
    : '';
  const isClear = cpText.confidence >= 75 && /^\d{2,4}$/.test(cpText.text) && cpText.text.length === cpText.digits && Number(cpText.text) <= MAX_CP;
  return {
    dex: matchReadName(line, pokedex)?.id ?? null,
    name: cleanReadName(line),
    nameBox: largest,
    cp: isClear ? Number(cpText.text) : null,
    unsure: !cpText.labeled,
    showsIvs: true,
    ...ivs,
    box: { x0: 0, x1: width, y0: 0, y1: width * 1.05 },
  };
}
