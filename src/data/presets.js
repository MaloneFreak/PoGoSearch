// Curated presets defined as structured queries so they serialize natively in PT-BR, EN, and DE.

import { GUARANTEED_LUCKY_YEARS } from './keywords.js';

const has = (key) => ({ terms: [{ kind: 'keyword', key }] });
const not = (key) => ({ terms: [{ kind: 'keyword', key, negated: true }] });
const range = (key, min, max = null) => ({ terms: [{ kind: 'range', key, min, max }] });
const stars = (...values) => ({ terms: values.map((value) => ({ kind: 'star', value })) });
const iv = (key, min, max) => ({ kind: 'iv', key, min, max });

// IV bars: 0 is 0, 1 is 1 to 5, 2 is 6 to 10, 3 is 11 to 14 and 4 is 15.
const PVP_IVS = [iv('attack', 0, 1), iv('defense', 3, 4), iv('ivhp', 3, 4)].map((term) => ({ terms: [term] }));

const SAFE_CLEANUP = [
  stars('0*', '1*', '2*'),
  ...[
    'shiny', 'lucky', 'shadow', 'legendary', 'mythical', 'ultrabeast', 'costume', 'favorite',
    'dynamax', 'gigantamax', 'background', 'xxl', 'xxs',
  ].map(not),
  { terms: [{ kind: 'tag', value: '', negated: true }] },
];

export const PRESETS = [
  {
    id: 'safe-trash',
    category: 'cleanup',
    mode: 'storage',
    icon: 'trash',
    clauses: SAFE_CLEANUP,
  },
  {
    id: 'cleanup-this-year',
    category: 'cleanup',
    mode: 'storage',
    icon: 'trash',
    // Read each time, so the search follows the calendar.
    get clauses() {
      return [
        range('year', new Date().getFullYear(), new Date().getFullYear()),
        ...SAFE_CLEANUP,
      ];
    },
  },
  {
    id: 'cleanup-last-month',
    category: 'cleanup',
    mode: 'storage',
    icon: 'trash',
    clauses: [range('age', 0, 30), ...SAFE_CLEANUP],
  },
  {
    id: 'cleanup-keep-lucky',
    category: 'cleanup',
    mode: 'storage',
    icon: 'trash',
    clauses: [range('year', GUARANTEED_LUCKY_YEARS.max + 1), ...SAFE_CLEANUP],
  },
  {
    id: 'cleanup-keep-pvp',
    category: 'cleanup',
    mode: 'storage',
    icon: 'trash',
    clauses: [
      ...SAFE_CLEANUP,
      // At least one IV outside the PvP pattern, and at least one that is not zero.
      { terms: [iv('attack', 2, 4), iv('defense', 0, 2), iv('ivhp', 0, 2)] },
      { terms: [iv('attack', 1, 4), iv('defense', 1, 4), iv('ivhp', 1, 4)] },
    ],
  },
  {
    id: 'pvp-ivs',
    category: 'pvp',
    mode: 'storage',
    icon: 'shield',
    clauses: PVP_IVS,
  },
  {
    id: 'pvp-little',
    category: 'pvp',
    mode: 'storage',
    icon: 'shield',
    clauses: [range('cp', null, 500), ...PVP_IVS],
  },
  {
    id: 'pvp-great',
    category: 'pvp',
    mode: 'storage',
    icon: 'shield',
    clauses: [range('cp', null, 1500), ...PVP_IVS],
  },
  {
    id: 'pvp-ultra',
    category: 'pvp',
    mode: 'storage',
    icon: 'shield',
    clauses: [range('cp', 1501, 2500), ...PVP_IVS],
  },
  {
    id: 'pvp-master',
    category: 'pvp',
    mode: 'storage',
    icon: 'shield',
    clauses: [range('cp', 2501), stars('3*', '4*')],
  },
  {
    id: 'nundo',
    category: 'ivs',
    mode: 'storage',
    icon: 'target',
    clauses: [
      { terms: [{ kind: 'iv', key: 'attack', min: 0, max: 0 }] },
      { terms: [{ kind: 'iv', key: 'defense', min: 0, max: 0 }] },
      { terms: [{ kind: 'iv', key: 'ivhp', min: 0, max: 0 }] },
    ],
  },
  {
    id: 'hundos',
    category: 'ivs',
    mode: 'storage',
    icon: 'star',
    clauses: [
      { terms: [{ kind: 'star', value: '4*' }] },
    ],
  },
  {
    id: 'three-stars',
    category: 'ivs',
    mode: 'storage',
    icon: 'star',
    clauses: [stars('3*')],
  },
  {
    id: 'attack-15',
    category: 'ivs',
    mode: 'storage',
    icon: 'target',
    clauses: [{ terms: [iv('attack', 4, 4)] }, stars('3*', '4*')],
  },
  {
    id: 'hundos-low-cp',
    category: 'ivs',
    mode: 'storage',
    icon: 'star',
    clauses: [stars('4*'), range('cp', null, 1500)],
  },
  {
    id: 'distance-trade',
    category: 'trading',
    mode: 'storage',
    icon: 'compass',
    clauses: [
      { terms: [{ kind: 'range', key: 'distance', min: 100, max: null }] },
      { terms: [{ kind: 'keyword', key: 'traded', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'favorite', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'shiny', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'legendary', negated: true }] },
    ],
  },
  {
    id: 'lucky-years',
    category: 'trading',
    mode: 'storage',
    icon: 'sparkles',
    clauses: [
      { terms: [{ kind: 'range', key: 'year', ...GUARANTEED_LUCKY_YEARS }] },
      { terms: [{ kind: 'keyword', key: 'traded', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'lucky', negated: true }] },
      not('shadow'), // cannot be traded
    ],
  },
  {
    id: 'trade-legendary',
    category: 'trading',
    mode: 'storage',
    icon: 'repeat',
    clauses: [{ terms: [{ kind: 'keyword', key: 'legendary' }, { kind: 'keyword', key: 'ultrabeast' }] }, stars('0*', '1*', '2*'), ...['traded', 'lucky', 'shadow', 'shiny', 'favorite'].map(not)],
  },
  {
    id: 'trade-shiny',
    category: 'trading',
    mode: 'storage',
    icon: 'sparkles',
    clauses: [has('shiny'), range('count', 2), ...['traded', 'lucky', 'shadow', 'mythical', 'favorite'].map(not)],
  },
  {
    id: 'evolve-new',
    category: 'evolution',
    mode: 'storage',
    icon: 'zap',
    clauses: [
      { terms: [{ kind: 'keyword', key: 'evolve' }] },
      { terms: [{ kind: 'keyword', key: 'evolvenew' }] },
    ],
  },
  {
    id: 'trade-evolve',
    category: 'evolution',
    mode: 'storage',
    icon: 'repeat',
    clauses: [
      { terms: [{ kind: 'keyword', key: 'tradeevolve' }] },
      { terms: [{ kind: 'keyword', key: 'traded', negated: true }] },
    ],
  },
  {
    id: 'evolve-good',
    category: 'evolution',
    mode: 'storage',
    icon: 'zap',
    clauses: [has('evolve'), stars('3*', '4*')],
  },
  {
    id: 'evolve-item',
    category: 'evolution',
    mode: 'storage',
    icon: 'zap',
    clauses: [has('evolve'), has('item')],
  },
  {
    id: 'evolve-quest',
    category: 'evolution',
    mode: 'storage',
    icon: 'heart',
    clauses: [has('evolvequest')],
  },
  {
    id: 'mega-ready',
    category: 'evolution',
    mode: 'storage',
    icon: 'flame',
    clauses: [has('megaevolve')],
  },
  {
    id: 'max-ready',
    category: 'battles',
    mode: 'storage',
    icon: 'flame',
    clauses: [
      { terms: [{ kind: 'range', key: 'maxmove', min: 1, max: null }] },
      { terms: [{ kind: 'star', value: '3*' }, { kind: 'star', value: '4*' }] },
    ],
  },
  {
    id: 'remove-frustration',
    category: 'battles',
    mode: 'storage',
    icon: 'warning',
    clauses: [
      { terms: [{ kind: 'keyword', key: 'shadow' }] },
      { terms: [{ kind: 'move', value: 'frustration' }] },
    ],
  },
  {
    id: 'raid-attackers',
    category: 'battles',
    mode: 'storage',
    icon: 'flame',
    clauses: [range('cp', 2500), stars('3*', '4*')],
  },
  {
    id: 'shadow-good',
    category: 'battles',
    mode: 'storage',
    icon: 'flame',
    clauses: [has('shadow'), stars('3*', '4*')],
  },
  {
    id: 'gigantamax',
    category: 'battles',
    mode: 'storage',
    icon: 'flame',
    clauses: [has('gigantamax')],
  },
  {
    id: 'buddy-1km',
    category: 'collection',
    mode: 'storage',
    icon: 'heart',
    clauses: [
      { terms: [{ kind: 'range', key: 'candykm', min: 1, max: 1 }] },
      { terms: [{ kind: 'range', key: 'buddy', min: 0, max: 1 }] },
    ],
  },
  {
    id: 'buddy-progress',
    category: 'collection',
    mode: 'storage',
    icon: 'heart',
    clauses: [range('buddy', 2, 4)],
  },
  {
    id: 'caught-today',
    category: 'collection',
    mode: 'storage',
    icon: 'compass',
    clauses: [range('age', 0, 0)],
  },
  {
    id: 'all-shiny',
    category: 'collection',
    mode: 'storage',
    icon: 'sparkles',
    clauses: [has('shiny')],
  },
  {
    id: 'backgrounds',
    category: 'collection',
    mode: 'storage',
    icon: 'star',
    clauses: [has('background')],
  },
  {
    id: 'sizes',
    category: 'collection',
    mode: 'storage',
    icon: 'target',
    clauses: [{ terms: [{ kind: 'keyword', key: 'xxl' }, { kind: 'keyword', key: 'xxs' }] }],
  },
  {
    id: 'friends-gifts',
    category: 'friends',
    mode: 'friends',
    icon: 'gift',
    clauses: [
      { terms: [{ kind: 'keyword', key: 'giftable' }] },
      { terms: [{ kind: 'keyword', key: 'interactable' }] },
    ],
  },
  {
    id: 'friends-giftable',
    category: 'friends',
    mode: 'friends',
    icon: 'gift',
    clauses: [has('giftable')],
  },
  {
    id: 'friends-interact',
    category: 'friends',
    mode: 'friends',
    icon: 'heart',
    clauses: [has('interactable')],
  },
  {
    id: 'friends-lucky',
    category: 'friends',
    mode: 'friends',
    icon: 'sparkles',
    clauses: [has('luckyfriend')],
  },
];
