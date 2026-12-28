import { TYPE_LIST } from '../data/keywords.js';
import { getSpeciesIndex, normalizeText } from './queryEngine.js';

// Current raid bosses, collected from LeekDuck.com by ScrapedDuck (with permission). Its terms:
// credit both, no paywall and no ads. https://github.com/bigfoott/ScrapedDuck
const FEED_URL = 'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/raids.min.json';
const TIMEOUT_MS = 8000;

const FORM_WORDS = { mega: 'mega', primal: 'primal', alolan: 'alola', galarian: 'galar', hisuian: 'hisui', paldean: 'paldea' };

/**
 * Downloads the list with only what the app uses.
 * @returns {Promise<{ name: string, tier: string, types: string[] }[]>}
 */
export async function fetchRaidList(send = fetch) {
  const response = await send(FEED_URL, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const feed = await response.json();
  return feed.map(({ name, tier, types }) => ({ name, tier, types: types.map((type) => type.name) }));
}

/** The species whose English name is in the text. The longest wins: "Mr. Mime" over a shorter one. */
function findSpecies(text, pokedex) {
  const padded = ` ${normalizeText(text)} `;
  let best = null;
  for (const sp of getSpeciesIndex(pokedex).byId.values()) {
    if (padded.includes(` ${normalizeText(sp.en)} `) && sp.en.length > (best?.en.length ?? 0)) best = sp;
  }
  return best;
}

/** "5-Star Raids" -> "5", "Mega Raids" -> "mega". A tier the app does not know keeps its name: "Elite". */
function parseTier(tier) {
  return /mega|primal/i.test(tier) ? 'mega' : (tier.match(/\d/)?.[0] ?? tier.replace(/\s+raids?$/i, ''));
}

function parseBoss({ name, tier, types }, pokedex) {
  const plain = name.replace(/\s+wearing\s.*$/i, ''); // costumes change nothing in a raid
  const species = findSpecies(plain, pokedex);
  const boss = { id: `${tier}: ${name}`, tier: parseTier(tier), types, species, name: plain, shadow: false, form: '', detail: '' };
  if (!species) return boss;

  // What is left around the species name: "Shadow", "Mega X", "(Therian Forme)"...
  const rest = plain.split(/\s+/).filter((word) => !normalizeText(species.en).split(' ').includes(normalizeText(word)));
  const details = [];
  for (const word of rest) {
    const lower = word.toLowerCase();
    if (lower === 'shadow') boss.shadow = true;
    else if (FORM_WORDS[lower]) boss.form = FORM_WORDS[lower];
    else if (boss.form === 'mega' && /^[xyz]$/.test(lower)) boss.form = `mega-${lower}`;
    else details.push(word.replace(/[()]/g, ''));
  }
  boss.detail = details.join(' ');
  return boss;
}

const tierRank = (tier) => (tier === 'mega' ? 4.5 : Number(tier) || 6);

/**
 * Turns the list into bosses, hardest tier first. Skips what it cannot use, because the list comes
 * from another site or from an old copy on this device.
 */
export function parseRaidList(list, pokedex) {
  if (!Array.isArray(list)) return [];
  const bosses = [];
  for (const entry of list) {
    if (typeof entry?.name !== 'string' || typeof entry.tier !== 'string' || !Array.isArray(entry.types)) continue;
    const types = entry.types.filter((type) => TYPE_LIST.includes(type)).slice(0, 2);
    if (!types.length) continue;
    const boss = parseBoss({ ...entry, types }, pokedex);
    // The same species in two costumes is one boss here.
    if (!bosses.some((b) => b.name === boss.name && b.tier === boss.tier)) bosses.push(boss);
  }
  return bosses.sort((a, b) => tierRank(b.tier) - tierRank(a.tier));
}
