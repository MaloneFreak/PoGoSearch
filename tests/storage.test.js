import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../src/data/presets.js';
import { createSavedItem, detectDefaultLang, gameLangFor, loadDraft, loadPrefs, saveDraft, validateImportedSaved } from '../src/core/storage.js';

describe('storage — browser language auto-detection', () => {
  it('picks PT, DE, or EN from browser locale lists', () => {
    expect(detectDefaultLang(['pt-BR', 'en-US'])).toBe('pt');
    expect(detectDefaultLang(['pt-PT'])).toBe('pt');
    expect(detectDefaultLang(['de-DE', 'en'])).toBe('de');
    expect(detectDefaultLang(['de-AT'])).toBe('de');
    expect(detectDefaultLang(['en-GB', 'de-DE'])).toBe('en');
    expect(detectDefaultLang(['fr-FR', 'de-CH'])).toBe('de');
  });

  it('falls back to English for unsupported or missing locales', () => {
    expect(detectDefaultLang(['fr-FR', 'it-IT', 'ja'])).toBe('en');
    expect(detectDefaultLang([])).toBe('en');
    expect(detectDefaultLang('it-IT')).toBe('en');
  });

  it('picks the Spanish version of the game from the locale', () => {
    expect(detectDefaultLang(['es-MX', 'en-US'])).toBe('es');
    expect(gameLangFor('es', ['es-ES'])).toBe('es');
    expect(gameLangFor('es', ['es'])).toBe('es');
    expect(gameLangFor('es', ['en-US', 'es-AR'])).toBe('es419');
    expect(gameLangFor('es', ['es-419'])).toBe('es419');
    expect(gameLangFor('de', ['es-AR'])).toBe('de');
    expect(loadPrefs(['es-CL'])).toMatchObject({ uiLang: 'es', searchLang: 'es419' });
  });

  it('uses detected language as default in loadPrefs when nothing is stored', () => {
    expect(loadPrefs(['de-DE'])).toMatchObject({ uiLang: 'de', searchLang: 'de' });
    expect(loadPrefs(['pt-BR'])).toMatchObject({ uiLang: 'pt', searchLang: 'pt' });
    expect(loadPrefs(['ja-JP'])).toMatchObject({ uiLang: 'en', searchLang: 'en' });
  });
});

describe('storage — saved searches', () => {
  const state = { mode: 'storage', clauses: [{ terms: [{ kind: 'keyword', key: 'shiny', negated: false }] }] };

  it('cleans imported backups and gives every item a new id', () => {
    const [item, ...rest] = validateImportedSaved([
      { id: '"><img src=x onerror=alert(1)>', name: ' Test ', notes: null, state, createdAt: 'not a date' },
      { id: 'a', name: 'No search', state: { clauses: [] } },
      { id: 'b', state },
      null,
    ]);
    expect(rest).toEqual([]);
    expect(item).toMatchObject({ name: 'Test', notes: '', state });
    expect(item.id).toMatch(/^q_\w+$/);
    expect(Number.isNaN(Date.parse(item.createdAt))).toBe(false);
    expect(validateImportedSaved({ not: 'a list' })).toBeNull();
  });

  it('limits the length of names and notes', () => {
    const item = createSavedItem({ name: 'n'.repeat(500), notes: 'x'.repeat(900), state });
    expect(item.name).toHaveLength(120);
    expect(item.notes).toHaveLength(400);
  });
});

describe('storage — search in progress', () => {
  const draftOf = (key) => ({ mode: 'storage', clauses: [{ terms: [{ kind: 'keyword', key, negated: false }] }] });

  function fakeStorage() {
    const items = new Map();
    return {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => items.set(key, value),
      clear: () => items.clear(),
    };
  }

  function openBrowser() {
    vi.stubGlobal('localStorage', fakeStorage());
    vi.stubGlobal('sessionStorage', fakeStorage());
  }

  afterEach(() => vi.unstubAllGlobals());

  it('comes back after the page closes', () => {
    openBrowser();
    expect(loadDraft()).toBeNull();
    saveDraft(draftOf('shiny'));
    expect(loadDraft()).toEqual(draftOf('shiny'));
    sessionStorage.clear(); // the app was closed and opened again
    expect(loadDraft()).toEqual(draftOf('shiny'));
  });

  it('is not replaced by the search of another tab', () => {
    openBrowser();
    saveDraft(draftOf('shiny'));
    const firstTab = sessionStorage;
    vi.stubGlobal('sessionStorage', fakeStorage());
    saveDraft(draftOf('lucky'));
    vi.stubGlobal('sessionStorage', firstTab);
    expect(loadDraft()).toEqual(draftOf('shiny'));
  });

  it('keeps every filter of the presets', () => {
    openBrowser();
    for (const { id, mode, clauses } of PRESETS) {
      saveDraft({ mode, clauses });
      expect(loadDraft(), id).toMatchObject({ mode, clauses });
    }
  });

  it('ignores damaged data and blocked storage', () => {
    openBrowser();
    localStorage.setItem('pogosearch_draft_v1', '{"clauses":');
    expect(loadDraft()).toBeNull();
    vi.stubGlobal('localStorage', undefined);
    vi.stubGlobal('sessionStorage', undefined);
    expect(() => saveDraft(draftOf('shiny'))).not.toThrow();
    expect(loadDraft()).toBeNull();
  });
});

describe('PWA & privacy invariants', () => {
  it('loads no external Google Fonts from index.html and defaults metadata to English', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/i);
    expect(html).toContain('<html lang="en"');
  });

  it('declares separate any and maskable icons in manifest.webmanifest', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8')
    );
    expect(manifest.lang).toBe('en');
    const purposes = manifest.icons.map((i) => i.purpose);
    expect(purposes).not.toContain('any maskable');
    expect(purposes.filter((p) => p === 'any').length).toBeGreaterThanOrEqual(2);
    expect(purposes.filter((p) => p === 'maskable').length).toBeGreaterThanOrEqual(2);
  });
});
