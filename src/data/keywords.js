// Authoritative Pokémon GO search keywords in EN, PT-BR, and DE.
// Verified against Pokémon GO game localizations & Leidwesen/SearchPhrases.

export const SUPPORTED_LANGS = ['pt', 'en', 'de'];

export const LANG_LABELS = {
  pt: 'PT-BR',
  en: 'EN',
  de: 'DE',
};

export const RANGES = {
  cp: { en: 'cp', pt: 'pc', de: 'wp' },
  hp: { en: 'hp', pt: 'ps', de: 'kp' },
  distance: { en: 'distance', pt: 'distância', de: 'entfernung' },
  age: { en: 'age', pt: 'idade', de: 'alter' },
  year: { en: 'year', pt: 'ano', de: 'jahr' },
  buddy: { en: 'buddy', pt: 'companheiro', de: 'kumpel' },
  mega: { en: 'mega', pt: 'mega', de: 'mega' },
  candykm: { en: 'candykm', pt: 'docekm', de: 'bonbonkm' },
  count: { en: 'count', pt: 'total', de: 'anzahl' },
  countcandy: { en: 'countcandy', pt: 'totaldoce', de: 'anzahlbonbon' },
  countcandyxl: { en: 'countcandyxl', pt: 'totaldocexl', de: 'anzahlbonbonxl' },
  dynamax: { en: 'dynamax', pt: 'dinamax', de: 'dynamax' },
  gigantamax: { en: 'gigantamax', pt: 'gigamax', de: 'gigadynamax' },
  maxmove: { en: 'maxmove', pt: 'movimentomax', de: 'dynaattacke' },
  maxguard: { en: 'maxguard', pt: 'guardamax', de: 'dynawall' },
  maxspirit: { en: 'maxspirit', pt: 'espiritomax', de: 'dynakampfgeist' },
  friendlevel: { en: 'friendlevel', pt: 'níveldeamizade', de: 'freundeslevel' },
};

// Prefix IV range filters: e.g. 0-1attack, 4defense, 3-4hp
export const IV_STATS = {
  attack: { en: 'attack', pt: 'ataque', de: 'angriffs-wert' },
  defense: { en: 'defense', pt: 'defesa', de: 'verteidigungs-wert' },
  ivhp: { en: 'hp', pt: 'ps', de: 'kp' },
};

export const STARS = ['0*', '1*', '2*', '3*', '4*'];

export const TYPES = {
  normal: { en: 'normal', pt: 'normal', de: 'normal' },
  fighting: { en: 'fighting', pt: 'lutador', de: 'kampf' },
  flying: { en: 'flying', pt: 'voador', de: 'flug' },
  poison: { en: 'poison', pt: 'venenoso', de: 'gift' },
  ground: { en: 'ground', pt: 'terrestre', de: 'boden' },
  rock: { en: 'rock', pt: 'pedra', de: 'gestein' },
  bug: { en: 'bug', pt: 'inseto', de: 'käfer' },
  ghost: { en: 'ghost', pt: 'fantasma', de: 'geist' },
  steel: { en: 'steel', pt: 'aço', de: 'stahl' },
  fire: { en: 'fire', pt: 'fogo', de: 'feuer' },
  water: { en: 'water', pt: 'água', de: 'wasser' },
  grass: { en: 'grass', pt: 'planta', de: 'pflanze' },
  electric: { en: 'electric', pt: 'elétrico', de: 'elektro' },
  psychic: { en: 'psychic', pt: 'psíquico', de: 'psycho' },
  ice: { en: 'ice', pt: 'gelo', de: 'eis' },
  dragon: { en: 'dragon', pt: 'dragão', de: 'drache' },
  dark: { en: 'dark', pt: 'sombrio', de: 'unlicht' },
  fairy: { en: 'fairy', pt: 'fada', de: 'fee' },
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
  kanto: { en: 'kanto', pt: 'kanto', de: 'kanto', gen: 1, min: 1, max: 151 },
  johto: { en: 'johto', pt: 'johto', de: 'johto', gen: 2, min: 152, max: 251 },
  hoenn: { en: 'hoenn', pt: 'hoenn', de: 'hoenn', gen: 3, min: 252, max: 386 },
  sinnoh: { en: 'sinnoh', pt: 'sinnoh', de: 'sinnoh', gen: 4, min: 387, max: 493 },
  unova: { en: 'unova', pt: 'unova', de: 'einall', gen: 5, min: 494, max: 649 },
  kalos: { en: 'kalos', pt: 'kalos', de: 'kalos', gen: 6, min: 650, max: 721 },
  alola: { en: 'alola', pt: 'alola', de: 'alola', gen: 7, min: 722, max: 809 },
  galar: { en: 'galar', pt: 'galar', de: 'galar', gen: 8, min: 810, max: 898 },
  hisui: { en: 'hisui', pt: 'hisui', de: 'hisui', gen: 8, min: 899, max: 905 },
  paldea: { en: 'paldea', pt: 'paldea', de: 'paldea', gen: 9, min: 906, max: 1025 },
};

export const REGION_LIST = Object.keys(REGIONS);

export const KEYWORDS = {
  // Special status / properties
  shiny: { en: 'shiny', pt: 'brilhante', de: 'schillernd', group: 'status' },
  lucky: { en: 'lucky', pt: 'sortudo', de: 'glücks', group: 'status' },
  shadow: { en: 'shadow', pt: 'sombroso', de: 'crypto', group: 'status' },
  purified: { en: 'purified', pt: 'purificado', de: 'erlöst', group: 'status' },
  legendary: { en: 'legendary', pt: 'lendário', de: 'legendär', group: 'status' },
  mythical: { en: 'mythical', pt: 'mítico', de: 'mysteriös', group: 'status' },
  ultrabeast: { en: 'ultrabeast', pt: 'ultracriatura', de: 'ultrabestie', group: 'status' },
  costume: { en: 'costume', pt: 'traje', de: 'kostümiert', group: 'status' },
  favorite: { en: 'favorite', pt: 'favorito', de: 'favorit', group: 'status' },
  defender: { en: 'defender', pt: 'defensor', de: 'verteidiger', group: 'status' },
  candyxl: { en: 'candyxl', pt: 'doce GG', de: 'bonbonxl', group: 'status' },
  eggsonly: { en: 'eggsonly', pt: 'apenasovos', de: 'nurauseiern', group: 'status' },
  party: { en: 'party', pt: 'grupo', de: 'team', group: 'status' },
  hypertraining: { en: 'hypertraining', pt: 'hipertreinamento', de: 'superspezialtraining', group: 'status' },
  background: { en: 'background', pt: 'fundo', de: 'hintergrund', group: 'status' },
  locationbackground: { en: 'locationbackground', pt: 'fundodelocalidade', de: 'ortshintergrund', group: 'status' },
  specialbackground: { en: 'specialbackground', pt: 'fundoespecial', de: 'spezialhintergrund', group: 'status' },
  adventureeffect: { en: 'adventureeffect', pt: 'efeitodeaventura', de: 'abenteuereffekt', group: 'moveFlag' },

  // Gender
  male: { en: 'male', pt: 'macho', de: 'männlich', group: 'gender' },
  female: { en: 'female', pt: 'fêmea', de: 'weiblich', group: 'gender' },
  genderunknown: { en: 'genderunknown', pt: 'gênerodesconhecido', de: 'geschlechtunbekannt', group: 'gender' },

  // Size
  xxs: { en: 'xxs', pt: 'xxs', de: 'xxs', group: 'size' },
  xs: { en: 'xs', pt: 'xs', de: 'xs', group: 'size' },
  xl: { en: 'xl', pt: 'xl', de: 'xl', group: 'size' },
  xxl: { en: 'xxl', pt: 'xxl', de: 'xxl', group: 'size' },

  // Encounter / acquirement type
  raid: { en: 'raid', pt: 'reide', de: 'raid', group: 'encounter' },
  remoteraid: { en: 'remoteraid', pt: 'reideadistância', de: 'fernraid', group: 'encounter' },
  megaraid: { en: 'megaraid', pt: 'megarreide', de: 'megaraid', group: 'encounter' },
  exraid: { en: 'exraid', pt: 'reideex', de: 'exraid', group: 'encounter' },
  primalraid: { en: 'primalraid', pt: 'reideprimitivo', de: 'protoraid', group: 'encounter' },
  hatched: { en: 'hatched', pt: 'chocado', de: 'ausgebrütet', group: 'encounter' },
  research: { en: 'research', pt: 'pesquisa', de: 'forschung', group: 'encounter' },
  gbl: { en: 'gbl', pt: 'lbg', de: 'gbl', group: 'encounter' },
  rocket: { en: 'rocket', pt: 'rocket', de: 'rocket', group: 'encounter' },
  snapshot: { en: 'snapshot', pt: 'retrato', de: 'schnappschuss', group: 'encounter' },
  traded: { en: 'traded', pt: 'trocado', de: 'getauscht', group: 'encounter' },

  // Evolution
  evolve: { en: 'evolve', pt: 'evoluir', de: 'entwickeln', group: 'evolution' },
  evolvenew: { en: 'evolvenew', pt: 'evoluirnovo', de: 'neueentwicklung', group: 'evolution' },
  megaevolve: { en: 'megaevolve', pt: 'megaevolui', de: 'megaentwicklung', group: 'evolution' },
  item: { en: 'item', pt: 'item', de: 'item', group: 'evolution' },
  tradeevolve: { en: 'tradeevolve', pt: 'evoluirportroca', de: 'tauschentwicklung', group: 'evolution' },
  evolvequest: { en: 'evolvequest', pt: 'evoluirmissao', de: 'entwicklungsaufgabe', group: 'evolution' },
  fusion: { en: 'fusion', pt: 'fusão', de: 'fusion', group: 'evolution' },

  // Dynamax / Gigantamax (also valid as range keys in RANGES)
  dynamax: { en: 'dynamax', pt: 'dinamax', de: 'dynamax', group: 'max' },
  gigantamax: { en: 'gigantamax', pt: 'gigamax', de: 'gigadynamax', group: 'max' },

  // Regions (convenience lookup for keyword serializer)
  ...Object.fromEntries(
    Object.entries(REGIONS).map(([k, v]) => [k, { en: v.en, pt: v.pt, de: v.de, group: 'region' }])
  ),

  // Friends mode
  interactable: { en: 'interactable', pt: 'interagir', de: 'interaktionsfähig', group: 'friends' },
  giftable: { en: 'giftable', pt: 'presenteável', de: 'schenkbar', group: 'friends' },
  luckyfriend: { en: 'lucky', pt: 'sortudo', de: 'glücks', group: 'friends' },
  remotetrade: { en: 'remotetrade', pt: 'remotetrade', de: 'remotetrade', group: 'friends' },
};

// Move special flags (used with @ prefix)
export const MOVE_KEYWORDS = {
  special: { en: 'special', pt: 'especial', de: 'spezial' },
  weather: { en: 'weather', pt: 'clima', de: 'wetter' },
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

export const FRIEND_KEYS = ['interactable', 'giftable', 'luckyfriend', 'remotetrade'];

export const LEAGUE_CAPS = [
  { id: 'little', max: 500, label: '500' },
  { id: 'great', max: 1500, label: '1500' },
  { id: 'ultra', max: 2500, label: '2500' },
  { id: 'master', min: 2501, label: '2501+' },
];
