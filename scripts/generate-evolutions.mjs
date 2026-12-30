import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Lines with two evolutions in a row, which share one pile of candy: from -> to -> last.
const OUT_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/evolutionLines.json');
const GAME_MASTER = 'https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json';
const MAX_DEX = 1025;

const response = await fetch(GAME_MASTER);
if (!response.ok) throw new Error(`Game master: HTTP ${response.status}`);

const species = new Map(); // game id -> { dex, forms: [{ form, branches }] }
for (const { templateId, data } of await response.json()) {
  const settings = data.pokemonSettings;
  if (!settings) continue;
  const { pokemonId, form = '', evolutionBranch = [] } = settings;
  if (!species.has(pokemonId)) species.set(pokemonId, { dex: Number(templateId.slice(1, 5)), forms: [] });
  const branches = evolutionBranch.filter((b) => b.evolution && b.evolution !== pokemonId && b.candyCost);
  species.get(pokemonId).forms.push({ form: String(form), branches });
}

const branchesOf = (id) => (species.get(id)?.forms ?? []).flatMap((f) => f.branches);
const maxCost = (branches) => Math.max(...branches.map((b) => b.candyCost));

const lines = [];
for (const [id, { dex }] of species) {
  for (const to of new Set(branchesOf(id).map((b) => b.evolution))) {
    const next = branchesOf(to);
    if (!next.length || dex > MAX_DEX) continue;
    const line = {
      from: dex,
      cost: maxCost(branchesOf(id).filter((b) => b.evolution === to)),
      to: species.get(to).dex,
      next: maxCost(next),
    };
    // Free after a trade, whatever it evolves into
    if (next.every((b) => b.noCandyCostViaTrade)) line.trade = true;
    // Only a regional form evolves again, such as Linoone from Galar
    const { forms } = species.get(to);
    if (!forms.find((f) => !f.form)?.branches.length) {
      line.form = forms.find((f) => f.branches.length).form.slice(to.length + 1).toLowerCase();
    }
    lines.push(line);
  }
}
lines.sort((a, b) => a.from - b.from || a.to - b.to);
writeFileSync(OUT_FILE, `[\n${lines.map((line) => JSON.stringify(line)).join(',\n')}\n]\n`, 'utf8');
console.log(`Generated ${OUT_FILE} with ${lines.length} lines.`);
