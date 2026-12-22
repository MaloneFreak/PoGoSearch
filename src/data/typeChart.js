// Type effectiveness, from the attacking type's side (PokeAPI type_efficacy.csv).
// Pokémon GO uses the main series chart with its own multipliers.

export const EFFECT_MULTIPLIERS = { strong: 1.6, weak: 0.625, immune: 0.390625 };

export const TYPE_CHART = {
  normal: { strong: [], weak: ['rock', 'steel'], immune: ['ghost'] },
  fighting: { strong: ['normal', 'rock', 'steel', 'ice', 'dark'], weak: ['flying', 'poison', 'bug', 'psychic', 'fairy'], immune: ['ghost'] },
  flying: { strong: ['fighting', 'bug', 'grass'], weak: ['rock', 'steel', 'electric'], immune: [] },
  poison: { strong: ['grass', 'fairy'], weak: ['poison', 'ground', 'rock', 'ghost'], immune: ['steel'] },
  ground: { strong: ['poison', 'rock', 'steel', 'fire', 'electric'], weak: ['bug', 'grass'], immune: ['flying'] },
  rock: { strong: ['flying', 'bug', 'fire', 'ice'], weak: ['fighting', 'ground', 'steel'], immune: [] },
  bug: { strong: ['grass', 'psychic', 'dark'], weak: ['fighting', 'flying', 'poison', 'ghost', 'steel', 'fire', 'fairy'], immune: [] },
  ghost: { strong: ['ghost', 'psychic'], weak: ['dark'], immune: ['normal'] },
  steel: { strong: ['rock', 'ice', 'fairy'], weak: ['steel', 'fire', 'water', 'electric'], immune: [] },
  fire: { strong: ['bug', 'steel', 'grass', 'ice'], weak: ['rock', 'fire', 'water', 'dragon'], immune: [] },
  water: { strong: ['ground', 'rock', 'fire'], weak: ['water', 'grass', 'dragon'], immune: [] },
  grass: { strong: ['ground', 'rock', 'water'], weak: ['flying', 'poison', 'bug', 'steel', 'fire', 'grass', 'dragon'], immune: [] },
  electric: { strong: ['flying', 'water'], weak: ['grass', 'electric', 'dragon'], immune: ['ground'] },
  psychic: { strong: ['fighting', 'poison'], weak: ['steel', 'psychic'], immune: ['dark'] },
  ice: { strong: ['flying', 'ground', 'grass', 'dragon'], weak: ['steel', 'fire', 'water', 'ice'], immune: [] },
  dragon: { strong: ['dragon'], weak: ['steel'], immune: ['fairy'] },
  dark: { strong: ['ghost', 'psychic'], weak: ['fighting', 'dark', 'fairy'], immune: [] },
  fairy: { strong: ['fighting', 'dragon', 'dark'], weak: ['poison', 'steel', 'fire'], immune: [] },
};
