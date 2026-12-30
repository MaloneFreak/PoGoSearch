import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18N } from '../src/data/i18n.js';
import { GUARANTEED_LUCKY_YEARS, SUPPORTED_LANGS } from '../src/data/keywords.js';
import { PRESETS } from '../src/data/presets.js';
import { parseSearchString, sanitizeState, serializeQuery } from '../src/core/queryEngine.js';

const preset = (id) => PRESETS.find((p) => p.id === id);
const write = (id, lang = 'en') => serializeQuery(preset(id), lang);

afterEach(() => vi.useRealTimers());

describe('presets', () => {
  it('has different ids and searches, and at least three per category', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    expect(new Set(PRESETS.map((p) => write(p.id))).size).toBe(PRESETS.length);
    const perCategory = Object.groupBy(PRESETS, (p) => p.category);
    for (const [category, list] of Object.entries(perCategory)) expect(list.length, category).toBeGreaterThanOrEqual(3);
  });

  it('only uses filters the app knows, and reads them back in every game language', () => {
    for (const { id, mode, clauses } of PRESETS) {
      expect(sanitizeState({ mode, clauses }).clauses.flatMap((c) => c.terms).length, id).toBe(
        clauses.flatMap((c) => c.terms).length
      );
      for (const lang of SUPPORTED_LANGS) {
        const text = write(id, lang);
        const back = parseSearchString(text, lang, null, mode);
        expect(serializeQuery(back.state, lang), `${id} ${lang}`).toBe(text);
        expect(back.warnings, `${id} ${lang}`).toEqual([]);
        expect(back.state.clauses.flatMap((c) => c.terms).some((term) => term.kind === 'raw'), `${id} ${lang}`).toBe(false);
      }
    }
  });

  it('cleans up the current year, also after New Year', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
    expect(write('cleanup-this-year', 'de')).toMatch(/^jahr2026&0\*,1\*,2\*&!schillernd&!glücks&/);
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
    expect(write('cleanup-this-year', 'de')).toMatch(/^jahr2027&/);
  });

  it('keeps every protection of the safe cleanup in the other cleanups', () => {
    const safe = write('safe-trash');
    for (const p of PRESETS.filter((x) => x.category === 'cleanup')) expect(write(p.id), p.id).toContain(safe);
  });

  it('never picks a PvP IV or a nundo in the cleanup that keeps them', () => {
    const ivClauses = preset('cleanup-keep-pvp').clauses.filter((c) => c.terms[0].kind === 'iv');
    for (let attack = 0; attack <= 4; attack++)
      for (let defense = 0; defense <= 4; defense++)
        for (let ivhp = 0; ivhp <= 4; ivhp++) {
          const bars = { attack, defense, ivhp };
          const picked = ivClauses.every((c) => c.terms.some((x) => bars[x.key] >= x.min && bars[x.key] <= x.max));
          const kept = (attack <= 1 && defense >= 3 && ivhp >= 3) || attack + defense + ivhp === 0;
          expect(picked, JSON.stringify(bars)).toBe(!kept);
        }
  });

  it('names the guaranteed lucky years in the texts', () => {
    const { min, max } = GUARANTEED_LUCKY_YEARS;
    for (const lang of Object.keys(I18N)) {
      const { items } = I18N[lang].presets;
      expect(items['lucky-years'].title, lang).toContain(`${min}–${max}`);
      expect(I18N[lang].builder.dateDist.yearLucky, lang).toContain(`${min}–${max}`);
      for (const year of [min, max, max + 1]) expect(items['cleanup-keep-lucky'].desc, lang).toContain(String(year));
    }
  });
});
