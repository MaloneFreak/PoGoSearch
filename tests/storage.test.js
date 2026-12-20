import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectDefaultLang, loadPrefs } from '../src/core/storage.js';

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
    expect(detectDefaultLang(['fr-FR', 'es-ES', 'ja'])).toBe('en');
    expect(detectDefaultLang([])).toBe('en');
    expect(detectDefaultLang('it-IT')).toBe('en');
  });

  it('uses detected language as default in loadPrefs when nothing is stored', () => {
    expect(loadPrefs(['de-DE'])).toMatchObject({ uiLang: 'de', searchLang: 'de' });
    expect(loadPrefs(['pt-BR'])).toMatchObject({ uiLang: 'pt', searchLang: 'pt' });
    expect(loadPrefs(['ja-JP'])).toMatchObject({ uiLang: 'en', searchLang: 'en' });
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
