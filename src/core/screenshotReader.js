import { SUPPORTED_LANGS } from '../data/keywords.js';
import { getSpeciesIndex, getSpeciesName, normalizeText } from './queryEngine.js';
import { MAX_CP, hasIvs, mayShareIvs } from './typedPokemon.js';

// Turns the words that the text reader finds in a screenshot of the Pokémon storage into Pokémon.
// The storage shows three per row: the CP on top, the picture, and the name below it.

const COLUMNS = 3;
const MIN_CONFIDENCE = 60; // out of 100, from the text reader. A CP read well has more than 90.

// "CP" in the game languages (CP, PC, WP) and how the reader tends to misread it, then the number.
// A letter before four digits is a leftover of the label.
const LABELED_CP = /^\W*(?:[cg(€][pfr]|[prf][cg(€]|w[pfr])[\s.:]*(?:[a-z|](?=\d{4}\b))?([\dloiszb|/]{2,4})\W*$/i;
// The label is small and pale, so it is often missing or comes out as other signs: "c»3266", "#635".
const PLAIN_CP = /^[^\d\s]{0,2}(\d{2,4})\W*$/;
const DIGIT_LOOKALIKES = { l: '1', i: '1', '|': '1', o: '0', s: '5', z: '2', b: '8', '/': '7' };

/** CP in a piece of text such as "PC3710", "pcl710" or "3710". Null when it is something else. */
export function readCp(text) {
  const match = LABELED_CP.exec(text) ?? PLAIN_CP.exec(text);
  if (!match || !/\d/.test(match[1])) return null;
  const cp = Number(match[1].toLowerCase().replace(/\D/g, (char) => DIGIT_LOOKALIKES[char]));
  return cp >= 10 && cp <= MAX_CP ? cp : null;
}

const lettersOf = (text) => normalizeText(text).replace(/[^\p{L}\p{N}]/gu, '');

/** Edits to turn one text into the other, or more than the limit as soon as it is passed. */
function editDistance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    if (Math.min(...row) > limit) return limit + 1;
    previous = row;
  }
  return previous[b.length];
}

const plainNamesCache = new WeakMap();

/** Names of every species without spaces and signs. A name that two species share maps to null. */
function getPlainNames(pokedex) {
  let plain = plainNamesCache.get(pokedex);
  if (!plain) {
    plain = new Map();
    for (const { sp, names } of getSpeciesIndex(pokedex).entries) {
      for (const name of new Set(names.map(lettersOf))) plain.set(name, plain.has(name) ? null : sp);
    }
    plainNamesCache.set(pokedex, plain);
  }
  return plain;
}

/** The name without the tag before it and other signs around it. */
const trimSigns = (text) => text.replace(/^(?:[^\p{L}\p{N}]|\S\s)+/u, '').replace(/[^\p{L}\p{N}♀♂.%)]+$/u, '');

// Poke Genie renames a Pokémon to its name, cut to six letters, and the IVs in dark circles. The
// reader takes the circles for signs or for round letters: "LetarkQOQ", "Letark @® 26".
const NAME_WITH_IVS = /^(\p{L}{5,}?)(?:\s*(?:[^\p{L}\s]|[QOCGD])){2,}/u;

/** The name in a text read from a picture, without the signs around it and the IVs after it. */
export function cleanReadName(text) {
  const name = trimSigns(text);
  return NAME_WITH_IVS.exec(name)?.[1] ?? name;
}

/**
 * Species for the beginning of a name, which Poke Genie cuts to six letters. Null when it could be
 * more than one: "Kabuto" may be Kabutops.
 */
export function matchNameStart(text, pokedex) {
  const plain = getPlainNames(pokedex);
  const start = lettersOf(trimSigns(text));
  if (start.length < 5) return plain.get(start) ?? null;
  const species = new Set([...plain].filter(([name]) => name.startsWith(start)).map(([, sp]) => sp));
  return species.size === 1 ? [...species][0] : null;
}

/**
 * Species for a name read from a picture, accepting a few wrong letters. Nicknames that keep the name
 * count too: "Pikachu 98", or the beginning of the name with the IVs after it. Null when nothing is
 * close, or when it could be more than one.
 */
export function matchReadName(text, pokedex) {
  const plain = getPlainNames(pokedex);
  const query = lettersOf(text);
  if (plain.has(query)) return plain.get(query);
  // Some put the IV percentage first, to sort by it: "100Glurak".
  const afterNumber = plain.get(query.replace(/^\d+/, ''));
  if (afterNumber) return afterNumber;
  const cut = NAME_WITH_IVS.exec(trimSigns(text));
  if (cut && [...plain.keys()].some((name) => name.startsWith(lettersOf(cut[1])))) return matchNameStart(cut[1], pokedex);
  for (const word of text.split(/\s+/)) {
    const species = plain.get(lettersOf(word));
    if (species) return species;
  }
  const limit = Math.floor(query.length / 4);
  let best = null;
  let bestDistance = limit + 1;
  for (const [name, species] of plain) {
    const distance = editDistance(query, name, Math.min(limit, bestDistance));
    if (distance < bestDistance) [best, bestDistance] = [species, distance];
    else if (distance === bestDistance && best !== species) best = null;
  }
  return bestDistance <= limit ? best : null;
}

/**
 * Game language that the names in the screenshots are written in. Null when the names fit more than
 * one, as most do in English, Portuguese and Spanish.
 * @param {{ dex: number | null, name: string }[]} items
 */
export function detectGameLang(items, pokedex) {
  const { byId } = getSpeciesIndex(pokedex);
  const votes = new Map(SUPPORTED_LANGS.map((lang) => [lang, 0]));
  for (const { dex, name } of items) {
    const read = lettersOf(name);
    if (!dex || !read) continue;
    for (const lang of SUPPORTED_LANGS) {
      const full = lettersOf(getSpeciesName(byId.get(dex), lang));
      // Poke Genie cuts names to six letters.
      if (read === full || (read.length >= 5 && full.startsWith(read))) votes.set(lang, votes.get(lang) + 1);
    }
  }
  const most = Math.max(...votes.values());
  const winners = SUPPORTED_LANGS.filter((lang) => votes.get(lang) === most);
  return winners.length === 1 ? winners[0] : null;
}

const centerX = (box) => (box.x0 + box.x1) / 2;
const centerY = (box) => (box.y0 + box.y1) / 2;

function joinBoxes(boxes) {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

/** Groups words into lines of text, from top to bottom, with the words from left to right. */
function groupLines(words) {
  const lines = [];
  for (const word of [...words].sort((a, b) => centerY(a) - centerY(b))) {
    const line = lines.at(-1);
    if (line && centerY(word) < line.y1) {
      line.words.push(word);
      line.y1 = Math.max(line.y1, word.y1);
    } else {
      lines.push({ y1: word.y1, words: [word] });
    }
  }
  return lines.map(({ words: parts }) => {
    parts.sort((a, b) => a.x0 - b.x0);
    return { ...joinBoxes(parts), words: parts, text: parts.map((part) => part.text).join(' ') };
  });
}

const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

/**
 * Finds the CPs among all the numbers on the screen: they are in the middle of their column, in a row
 * with others of the same height, and not right below another one, where the picture is.
 */
function findCps(words, width) {
  const column = width / COLUMNS;
  const numbers = words
    .map((word) => ({ cp: readCp(word.text), column: Math.floor(centerX(word) / column), word, ...joinBoxes([word]) }))
    .filter((box) => box.cp !== null && Math.abs((centerX(box) % column) - column / 2) < column / 4)
    .sort((a, b) => a.y0 - b.y0);
  const height = median(numbers.map((box) => box.y1 - box.y0));
  const isRightHeight = (box) => box.y1 - box.y0 > height * 0.75 && box.y1 - box.y0 < height * 1.35;
  const isInRow = (box) => numbers.some((other) => isRightHeight(other) && Math.abs(other.y0 - box.y0) < height * 0.3);
  const cps = [];
  for (const box of numbers) {
    const above = cps.findLast((other) => other.column === box.column);
    if (!isInRow(box) || (above && box.y0 - above.y0 < column * 0.6)) continue;
    cps.push({ ...box, y1: box.y0 + height }); // a wing or an ear that touches the number makes it higher
  }
  return cps;
}

/** Distance from one row of Pokémon to the next. */
function getRowHeight(cps, width) {
  const gaps = cps.map((cp) => {
    const next = cps.find((other) => other.column === cp.column && other.y0 > cp.y0);
    return next ? next.y0 - cp.y0 : Infinity;
  });
  // A gap can skip rows, when the reader missed a CP. In the game a row is a bit higher than wide.
  return Math.min(...gaps, (width / COLUMNS) * 1.4);
}

/**
 * Pokémon in one screenshot of the storage, in reading order. Those cut off at the top or at the
 * bottom are left out: they are whole in the next screenshot.
 * @param {{ text: string, confidence: number, x0: number, y0: number, x1: number, y1: number }[]} words
 * @param {number} width width of the screenshot, in the same unit as the words
 * @returns {{ dex: number | null, name: string, cp: number | null, unsure?: boolean, box: object }[]}
 *   `name` is the text found below the CP, and `box` is where the Pokémon is in the screenshot
 */
export function readStorageScreenshot(words, width, pokedex) {
  const cps = findCps(words, width);
  if (!cps.length) return [];
  const half = width / COLUMNS / 2;
  const rowHeight = getRowHeight(cps, width);
  const used = new Set(cps.map((cp) => cp.word));
  const boxAround = (x, y0, y1) => ({ x0: x - half, x1: x + half, y0, y1 });
  const lastRow = cps.at(-1).y0 - half;

  const found = [];
  for (const cp of cps) {
    const middle = (cp.column + 0.5) * half * 2;
    const below = words.filter(
      (word) => !used.has(word) && word.y0 > cp.y1 && word.y1 < cp.y0 + rowHeight && Math.abs(centerX(word) - middle) < half
    );
    const lines = groupLines(below).filter((line) => /\p{L}{2}/u.test(line.text));
    const matches = lines.map((line) => ({ line, species: matchReadName(line.text, pokedex) }));
    const match = matches.findLast(({ species }) => species) ?? matches.at(-1);
    if (!match && cp.y0 > lastRow) continue;
    match?.line.words.forEach((word) => used.add(word));
    found.push({
      dex: match?.species?.id ?? null,
      name: match ? cleanReadName(match.line.text) : '',
      nameBox: match ? joinBoxes(match.line.words) : null,
      cp: cp.cp,
      unsure: cp.word.confidence < MIN_CONFIDENCE,
      box: boxAround(middle, cp.y0, match?.line.y1 ?? cp.y0 + rowHeight * 0.75),
    });
  }

  // A name below the first row without a CP above it: something covers the CP.
  const plain = getPlainNames(pokedex);
  for (const word of words) {
    const species = !used.has(word) && word.y0 > cps[0].y1 && plain.get(lettersOf(word.text));
    if (!species || !/\p{L}{3}/u.test(word.text)) continue;
    const middle = (Math.floor(centerX(word) / half / 2) + 0.5) * half * 2;
    found.push({ dex: species.id, name: cleanReadName(word.text), cp: null, box: boxAround(middle, word.y1 - rowHeight * 0.75, word.y1) });
  }
  return found.sort((a, b) => (Math.abs(a.box.y0 - b.box.y0) < half ? a.box.x0 - b.box.x0 : a.box.y0 - b.box.y0));
}

const isSame = (a, b) => (a.dex ?? lettersOf(a.name)) === (b.dex ?? lettersOf(b.name)) && a.cp === b.cp && mayShareIvs(a, b);

/**
 * Joins the Pokémon of several screenshots. While scrolling, the end of one screenshot shows up again
 * in the next, so what is in two screenshots counts once. Twins in the same screenshot stay two.
 */
export function joinScreenshots(shots) {
  const joined = [];
  for (const shot of shots) {
    const free = new Set(joined);
    for (const item of shot) {
      const before = [...free].find((other) => isSame(other, item));
      if (!before) {
        joined.push({ ...item });
        continue;
      }
      free.delete(before);
      if (hasIvs(item)) Object.assign(before, { atk: item.atk, def: item.def, sta: item.sta });
    }
  }
  return joined;
}

/** Tells which of the Pokémon read are already in the collection. One with new IVs is not. */
export function findKnown(items, collectionEntries) {
  const free = new Set(collectionEntries.filter((entry) => entry.caught && entry.cp));
  return items.map((item) => {
    if (!item.dex || !item.cp) return false;
    const entry = [...free].find((other) => isSame(other, item) && (hasIvs(other) || !hasIvs(item)));
    return free.delete(entry);
  });
}
