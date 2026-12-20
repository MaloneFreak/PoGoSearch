// Curated presets defined as structured queries so they serialize natively in PT-BR, EN, and DE.

export const PRESETS = [
  {
    id: 'safe-trash',
    category: 'cleanup',
    mode: 'storage',
    icon: 'trash',
    clauses: [
      { terms: [{ kind: 'star', value: '0*' }, { kind: 'star', value: '1*' }, { kind: 'star', value: '2*' }] },
      { terms: [{ kind: 'keyword', key: 'shiny', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'lucky', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'shadow', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'legendary', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'mythical', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'ultrabeast', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'costume', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'favorite', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'dynamax', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'gigantamax', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'background', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'xxl', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'xxs', negated: true }] },
      { terms: [{ kind: 'tag', value: '', negated: true }] },
    ],
  },
  {
    id: 'pvp-ivs',
    category: 'pvp',
    mode: 'storage',
    icon: 'shield',
    clauses: [
      { terms: [{ kind: 'iv', key: 'attack', min: 0, max: 1 }] },
      { terms: [{ kind: 'iv', key: 'defense', min: 3, max: 4 }] },
      { terms: [{ kind: 'iv', key: 'ivhp', min: 3, max: 4 }] },
    ],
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
      { terms: [{ kind: 'range', key: 'year', min: 2016, max: 2019 }] },
      { terms: [{ kind: 'keyword', key: 'traded', negated: true }] },
      { terms: [{ kind: 'keyword', key: 'lucky', negated: true }] },
    ],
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
    id: 'friends-gifts',
    category: 'friends',
    mode: 'friends',
    icon: 'gift',
    clauses: [
      { terms: [{ kind: 'keyword', key: 'giftable' }] },
      { terms: [{ kind: 'keyword', key: 'interactable' }] },
    ],
  },
];
