// Authoritative Pokémon GO search keywords in EN, PT-BR, ES and DE.
// Verified against the game's own texts (PokeMiners/pogo_assets, Texts/Latest APK)
// & Leidwesen/SearchPhrases.

// Languages the interface is translated into.
export const UI_LANGS = ['pt', 'en', 'es', 'de'];

// Languages a search string can be written in. The game ships two Spanish versions
// whose keywords differ (shiny is "variocolor" in Spain and "brillante" in Latin America).
export const SUPPORTED_LANGS = ['pt', 'en', 'es', 'es419', 'de'];

export const LANG_LABELS = {
  pt: 'PT-BR',
  en: 'EN',
  es: 'ES',
  es419: 'ES-LA',
  de: 'DE',
};

export const LANG_NAMES = {
  pt: 'Português (Brasil)',
  en: 'English',
  es: 'Español (España)',
  es419: 'Español (Latinoamérica)',
  de: 'Deutsch',
};

/** Interface language that matches a game language: both Spanish versions share one interface. */
export function baseLang(lang) {
  return lang === 'es419' ? 'es' : lang;
}

/**
 * Reads the column of a translation table for a language. `es419` is only written down
 * where Latin American Spanish differs from Spain; everywhere else it falls back to `es`.
 */
export function localized(entry, lang) {
  if (!entry) return undefined;
  return entry[lang] ?? entry[baseLang(lang)] ?? entry.en;
}

// countcandy, countcandyxl and remotetrade are newer than the texts we checked. Spanish guides
// show them untranslated, so the Spanish columns keep the English word (not confirmed in-game).
export const RANGES = {
  cp: { en: 'cp', pt: 'pc', es: 'pc', de: 'wp' },
  hp: { en: 'hp', pt: 'ps', es: 'ps', de: 'kp' },
  distance: { en: 'distance', pt: 'distância', es: 'distancia', de: 'entfernung' },
  age: { en: 'age', pt: 'idade', es: 'edad', de: 'alter' },
  year: { en: 'year', pt: 'ano', es: 'año', de: 'jahr' },
  buddy: { en: 'buddy', pt: 'companheiro', es: 'compañero', de: 'kumpel' },
  mega: { en: 'mega', pt: 'mega', es: 'mega', de: 'mega' },
  candykm: { en: 'candykm', pt: 'docekm', es: 'kmcaramelo', de: 'bonbonkm' },
  count: { en: 'count', pt: 'total', es: 'cantidad', de: 'anzahl' },
  countcandy: { en: 'countcandy', pt: 'totaldoce', es: 'countcandy', de: 'anzahlbonbon' },
  countcandyxl: { en: 'countcandyxl', pt: 'totaldocexl', es: 'countcandyxl', de: 'anzahlbonbonxl' },
  dynamax: { en: 'dynamax', pt: 'dinamax', es: 'dinamax', de: 'dynamax' },
  gigantamax: { en: 'gigantamax', pt: 'gigamax', es: 'gigamax', de: 'gigadynamax' },
  maxmove: { en: 'maxmove', pt: 'movimentomax', es: 'movimientomax', de: 'dynaattacke' },
  maxguard: { en: 'maxguard', pt: 'guardamax', es: 'maxibarrera', de: 'dynawall' },
  maxspirit: { en: 'maxspirit', pt: 'espiritomax', es: 'maxivigor', es419: 'maxiánimo', de: 'dynakampfgeist' },
  friendlevel: { en: 'friendlevel', pt: 'níveldeamizade', es: 'nivelamistad', de: 'freundeslevel' },
};

// Prefix IV range filters: e.g. 0-1attack, 4defense, 3-4hp
export const IV_STATS = {
  attack: { en: 'attack', pt: 'ataque', es: 'ataque', de: 'angriffs-wert' },
  defense: { en: 'defense', pt: 'defesa', es: 'defensa', de: 'verteidigungs-wert' },
  ivhp: { en: 'hp', pt: 'ps', es: 'ps', de: 'kp' },
};

export const STARS = ['0*', '1*', '2*', '3*', '4*'];

export const TYPES = {
  normal: { en: 'normal', pt: 'normal', es: 'normal', de: 'normal' },
  fighting: { en: 'fighting', pt: 'lutador', es: 'lucha', es419: 'pelea', de: 'kampf' },
  flying: { en: 'flying', pt: 'voador', es: 'volador', de: 'flug' },
  poison: { en: 'poison', pt: 'venenoso', es: 'veneno', de: 'gift' },
  ground: { en: 'ground', pt: 'terrestre', es: 'tierra', de: 'boden' },
  rock: { en: 'rock', pt: 'pedra', es: 'roca', de: 'gestein' },
  bug: { en: 'bug', pt: 'inseto', es: 'bicho', es419: 'insecto', de: 'käfer' },
  ghost: { en: 'ghost', pt: 'fantasma', es: 'fantasma', de: 'geist' },
  steel: { en: 'steel', pt: 'aço', es: 'acero', de: 'stahl' },
  fire: { en: 'fire', pt: 'fogo', es: 'fuego', de: 'feuer' },
  water: { en: 'water', pt: 'água', es: 'agua', de: 'wasser' },
  grass: { en: 'grass', pt: 'planta', es: 'planta', de: 'pflanze' },
  electric: { en: 'electric', pt: 'elétrico', es: 'eléctrico', de: 'elektro' },
  psychic: { en: 'psychic', pt: 'psíquico', es: 'psíquico', de: 'psycho' },
  ice: { en: 'ice', pt: 'gelo', es: 'hielo', de: 'eis' },
  dragon: { en: 'dragon', pt: 'dragão', es: 'dragón', de: 'drache' },
  dark: { en: 'dark', pt: 'sombrio', es: 'siniestro', de: 'unlicht' },
  fairy: { en: 'fairy', pt: 'fada', es: 'hada', de: 'fee' },
};

export const TYPE_LIST = Object.keys(TYPES);

export const TYPE_COLORS = {
  normal: '#919AA2',
  fighting: '#CE416B',
  flying: '#8FA9DE',
  poison: '#AA6BC8',
  ground: '#D97845',
  rock: '#C5B78C',
  bug: '#91C12F',
  ghost: '#5269AD',
  steel: '#5A8EA2',
  fire: '#FF9D55',
  water: '#5090D6',
  grass: '#63BC5A',
  electric: '#F4D23C',
  psychic: '#FA7179',
  ice: '#73CEC0',
  dragon: '#0B6DC3',
  dark: '#5A5465',
  fairy: '#EC8FE6',
};

export const REGIONS = {
  kanto: { en: 'kanto', pt: 'kanto', es: 'kanto', de: 'kanto', gen: 1, min: 1, max: 151 },
  johto: { en: 'johto', pt: 'johto', es: 'johto', de: 'johto', gen: 2, min: 152, max: 251 },
  hoenn: { en: 'hoenn', pt: 'hoenn', es: 'hoenn', de: 'hoenn', gen: 3, min: 252, max: 386 },
  sinnoh: { en: 'sinnoh', pt: 'sinnoh', es: 'sinnoh', de: 'sinnoh', gen: 4, min: 387, max: 493 },
  unova: { en: 'unova', pt: 'unova', es: 'teselia', es419: 'unova', de: 'einall', gen: 5, min: 494, max: 649 },
  kalos: { en: 'kalos', pt: 'kalos', es: 'kalos', de: 'kalos', gen: 6, min: 650, max: 721 },
  alola: { en: 'alola', pt: 'alola', es: 'alola', de: 'alola', gen: 7, min: 722, max: 809 },
  galar: { en: 'galar', pt: 'galar', es: 'galar', de: 'galar', gen: 8, min: 810, max: 898 },
  hisui: { en: 'hisui', pt: 'hisui', es: 'hisui', de: 'hisui', gen: 8, min: 899, max: 905 },
  paldea: { en: 'paldea', pt: 'paldea', es: 'paldea', de: 'paldea', gen: 9, min: 906, max: 1025 },
};

export const REGION_LIST = Object.keys(REGIONS);

export const KEYWORDS = {
  // Special status / properties
  shiny: { en: 'shiny', pt: 'brilhante', es: 'variocolor', es419: 'brillante', de: 'schillernd', group: 'status' },
  lucky: { en: 'lucky', pt: 'sortudo', es: 'suerte', de: 'glücks', group: 'status' },
  shadow: { en: 'shadow', pt: 'sombroso', es: 'oscuro', de: 'crypto', group: 'status' },
  purified: { en: 'purified', pt: 'purificado', es: 'purificado', de: 'erlöst', group: 'status' },
  legendary: { en: 'legendary', pt: 'lendário', es: 'legendario', de: 'legendär', group: 'status' },
  mythical: { en: 'mythical', pt: 'mítico', es: 'singular', es419: 'mítico', de: 'mysteriös', group: 'status' },
  ultrabeast: { en: 'ultrabeast', pt: 'ultracriatura', es: 'ultraente', de: 'ultrabestie', group: 'status' },
  costume: { en: 'costume', pt: 'traje', es: 'disfraz', de: 'kostümiert', group: 'status' },
  favorite: { en: 'favorite', pt: 'favorito', es: 'favoritos', de: 'favorit', group: 'status' },
  defender: { en: 'defender', pt: 'defensor', es: 'defensor', de: 'verteidiger', group: 'status' },
  candyxl: { en: 'candyxl', pt: 'doce GG', es: 'caramelo++', es419: 'carameloxl', de: 'bonbonxl', group: 'status' },
  eggsonly: { en: 'eggsonly', pt: 'apenasovos', es: 'huevosolo', es419: 'solohuevos', de: 'nurauseiern', group: 'status' },
  party: { en: 'party', pt: 'grupo', es: 'equipo', de: 'team', group: 'status' },
  hypertraining: { en: 'hypertraining', pt: 'hipertreinamento', es: 'entrenamientoextremo', de: 'superspezialtraining', group: 'status' },
  background: { en: 'background', pt: 'fundo', es: 'fondo', de: 'hintergrund', group: 'status' },
  locationbackground: { en: 'locationbackground', pt: 'fundodelocalidade', es: 'fondodelugar', es419: 'fondodelaubicación', de: 'ortshintergrund', group: 'status' },
  specialbackground: { en: 'specialbackground', pt: 'fundoespecial', es: 'fondoespecial', de: 'spezialhintergrund', group: 'status' },
  adventureeffect: { en: 'adventureeffect', pt: 'efeitodeaventura', es: 'efectoaventura', de: 'abenteuereffekt', group: 'moveFlag' },

  // Gender
  male: { en: 'male', pt: 'macho', es: 'macho', de: 'männlich', group: 'gender' },
  female: { en: 'female', pt: 'fêmea', es: 'hembra', de: 'weiblich', group: 'gender' },
  genderunknown: { en: 'genderunknown', pt: 'gênerodesconhecido', es: 'génerodesconocido', de: 'geschlechtunbekannt', group: 'gender' },

  // Size
  xxs: { en: 'xxs', pt: 'xxs', es: 'xxs', de: 'xxs', group: 'size' },
  xs: { en: 'xs', pt: 'xs', es: 'xs', de: 'xs', group: 'size' },
  xl: { en: 'xl', pt: 'xl', es: 'xl', de: 'xl', group: 'size' },
  xxl: { en: 'xxl', pt: 'xxl', es: 'xxl', de: 'xxl', group: 'size' },

  // Encounter / acquirement type
  raid: { en: 'raid', pt: 'reide', es: 'incursión', de: 'raid', group: 'encounter' },
  remoteraid: { en: 'remoteraid', pt: 'reideadistância', es: 'incursiónremota', de: 'fernraid', group: 'encounter' },
  megaraid: { en: 'megaraid', pt: 'megarreide', es: 'megaincursión', de: 'megaraid', group: 'encounter' },
  exraid: { en: 'exraid', pt: 'reideex', es: 'incursiónex', de: 'exraid', group: 'encounter' },
  primalraid: { en: 'primalraid', pt: 'reideprimitivo', es: 'incursionprimigenia', de: 'protoraid', group: 'encounter' },
  hatched: { en: 'hatched', pt: 'chocado', es: 'eclosionado', de: 'ausgebrütet', group: 'encounter' },
  research: { en: 'research', pt: 'pesquisa', es: 'investigación', de: 'forschung', group: 'encounter' },
  gbl: { en: 'gbl', pt: 'lbg', es: 'lcg', de: 'gbl', group: 'encounter' },
  rocket: { en: 'rocket', pt: 'rocket', es: 'rocket', de: 'rocket', group: 'encounter' },
  snapshot: { en: 'snapshot', pt: 'retrato', es: 'instantánea', es419: 'foto', de: 'schnappschuss', group: 'encounter' },
  traded: { en: 'traded', pt: 'trocado', es: 'intercambiados', de: 'getauscht', group: 'encounter' },

  // Evolution
  evolve: { en: 'evolve', pt: 'evoluir', es: 'evolucionar', de: 'entwickeln', group: 'evolution' },
  evolvenew: { en: 'evolvenew', pt: 'evoluirnovo', es: 'nuevaevolución', de: 'neueentwicklung', group: 'evolution' },
  megaevolve: { en: 'megaevolve', pt: 'megaevolui', es: 'megaevoluciona', de: 'megaentwicklung', group: 'evolution' },
  item: { en: 'item', pt: 'item', es: 'objeto', de: 'item', group: 'evolution' },
  tradeevolve: { en: 'tradeevolve', pt: 'evoluirportroca', es: 'evoluciónintercambio', de: 'tauschentwicklung', group: 'evolution' },
  evolvequest: { en: 'evolvequest', pt: 'evoluirmissao', es: 'investigacionevolucion', es419: 'evolucióninvestigación', de: 'entwicklungsaufgabe', group: 'evolution' },
  fusion: { en: 'fusion', pt: 'fusão', es: 'fusión', de: 'fusion', group: 'evolution' },

  // Dynamax / Gigantamax (also valid as range keys in RANGES)
  dynamax: { en: 'dynamax', pt: 'dinamax', es: 'dinamax', de: 'dynamax', group: 'max' },
  gigantamax: { en: 'gigantamax', pt: 'gigamax', es: 'gigamax', de: 'gigadynamax', group: 'max' },

  // Regions (convenience lookup for keyword serializer)
  ...Object.fromEntries(
    Object.entries(REGIONS).map(([k, v]) => [k, { en: v.en, pt: v.pt, es: v.es, es419: v.es419, de: v.de, group: 'region' }])
  ),

  // Friends mode
  interactable: { en: 'interactable', pt: 'interagir', es: 'interacción', de: 'interaktionsfähig', group: 'friends' },
  giftable: { en: 'giftable', pt: 'presenteável', es: 'regalo', de: 'schenkbar', group: 'friends' },
  luckyfriend: { en: 'lucky', pt: 'sortudo', es: 'suerte', de: 'glücks', group: 'friends' },
  remotetrade: { en: 'remotetrade', pt: 'remotetrade', es: 'remotetrade', de: 'remotetrade', group: 'friends' },
};

// Move special flags (used with @ prefix)
export const MOVE_KEYWORDS = {
  special: { en: 'special', pt: 'especial', es: 'especial', de: 'spezial' },
  weather: { en: 'weather', pt: 'clima', es: 'tiempo atmosférico', es419: 'clima', de: 'wetter' },
};

// Move names used by presets, so they come out in each game language.
export const MOVE_NAMES = {
  frustration: { en: 'frustration', pt: 'frustração', es: 'frustración', de: 'frustration' },
};

// Aliases accepted by parser/translator when users paste older or alternate forms
export const KEYWORD_ALIASES = {
  // English
  favourite: { kind: 'keyword', key: 'favorite', lang: 'en' },
  'ultra beasts': { kind: 'keyword', key: 'ultrabeast', lang: 'en' },
  'ultra beast': { kind: 'keyword', key: 'ultrabeast', lang: 'en' },
  // Portuguese
  'docegg': { kind: 'keyword', key: 'candyxl', lang: 'pt' },
  'evoluirmissão': { kind: 'keyword', key: 'evolvequest', lang: 'pt' },
  'niveldeamizade': { kind: 'range', key: 'friendlevel', lang: 'pt' },
  'distancia': { kind: 'range', key: 'distance', lang: 'pt' },
  'lendario': { kind: 'keyword', key: 'legendary', lang: 'pt' },
  'mitico': { kind: 'keyword', key: 'mythical', lang: 'pt' },
  'femea': { kind: 'keyword', key: 'female', lang: 'pt' },
  'reideadistancia': { kind: 'keyword', key: 'remoteraid', lang: 'pt' },
  'presenteavel': { kind: 'keyword', key: 'giftable', lang: 'pt' },
  'fusao': { kind: 'keyword', key: 'fusion', lang: 'pt' },
  'generodesconhecido': { kind: 'keyword', key: 'genderunknown', lang: 'pt' },
  'movimentomax': { kind: 'range', key: 'maxmove', lang: 'pt' },
  'guardamax': { kind: 'range', key: 'maxguard', lang: 'pt' },
  'espiritomax': { kind: 'range', key: 'maxspirit', lang: 'pt' },
  // Spanish
  'variocolores': { kind: 'keyword', key: 'shiny', lang: 'es' },
  'intercambiado': { kind: 'keyword', key: 'traded', lang: 'es' },
  // German
  'ultrabestien': { kind: 'keyword', key: 'ultrabeast', lang: 'de' },
  'glückspokémon': { kind: 'keyword', key: 'lucky', lang: 'de' },
  'glücks-pokémon': { kind: 'keyword', key: 'lucky', lang: 'de' },
  'angriff': { kind: 'iv', key: 'attack', lang: 'de' },
  'verteidigung': { kind: 'iv', key: 'defense', lang: 'de' },
  'interaktionsfaehig': { kind: 'keyword', key: 'interactable', lang: 'de' },
  'glucks': { kind: 'keyword', key: 'lucky', lang: 'de' },
  'legendaer': { kind: 'keyword', key: 'legendary', lang: 'de' },
  'mysterioes': { kind: 'keyword', key: 'mythical', lang: 'de' },
  'erloest': { kind: 'keyword', key: 'purified', lang: 'de' },
  'kostuemiert': { kind: 'keyword', key: 'costume', lang: 'de' },
  'maennlich': { kind: 'keyword', key: 'male', lang: 'de' },
  'ausgebruetet': { kind: 'keyword', key: 'hatched', lang: 'de' },
};

// Phrases that Pokémon GO internally expands to a range shortcut (can break text/moves/tags)
export const SHORTCUT_WARNINGS = {
  en: ['mega', 'count', 'dynamax', 'gigantamax'],
  pt: ['mega', 'total', 'dinamax', 'gigamax'],
  es: ['mega', 'cantidad', 'dinamax', 'gigamax'],
  de: ['mega', 'anzahl', 'dynamax', 'gigadynamax'],
};

export const STATUS_GROUPS = [
  'shiny',
  'lucky',
  'shadow',
  'purified',
  'legendary',
  'mythical',
  'ultrabeast',
  'costume',
  'favorite',
  'defender',
  'candyxl',
  'eggsonly',
  'party',
  'hypertraining',
  'background',
  'locationbackground',
  'specialbackground',
];

export const ENCOUNTER_KEYS = [
  'raid',
  'remoteraid',
  'megaraid',
  'exraid',
  'primalraid',
  'hatched',
  'research',
  'gbl',
  'rocket',
  'snapshot',
  'traded',
];

export const WILD_EXCLUSIONS = ['raid', 'hatched', 'research', 'gbl', 'rocket', 'snapshot', 'traded'];

export const EVOLUTION_KEYS = [
  'evolve',
  'evolvenew',
  'megaevolve',
  'item',
  'tradeevolve',
  'evolvequest',
  'fusion',
];

export const GENDER_KEYS = ['male', 'female', 'genderunknown'];
export const SIZE_KEYS = ['xxs', 'xs', 'xl', 'xxl'];

// Pokémon from these years always turn lucky in a trade, up to 55 per player. The game adds
// a year around New Year: https://pokemongo.com/news/new-years-2027 (since 2026-12-29)
export const GUARANTEED_LUCKY_YEARS = { min: 2016, max: 2021 };

export const FRIEND_KEYS = ['interactable', 'giftable', 'luckyfriend', 'remotetrade'];

export const LEAGUE_CAPS = [
  { id: 'little', max: 500, label: '500' },
  { id: 'great', max: 1500, label: '1500' },
  { id: 'ultra', max: 2500, label: '2500' },
  { id: 'master', min: 2501, label: '2501+' },
];
