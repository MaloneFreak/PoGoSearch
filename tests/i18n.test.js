import { describe, expect, it } from 'vitest';
import { I18N, t } from '../src/data/i18n.js';
import { KEYWORDS, LANG_NAMES, SUPPORTED_LANGS, UI_LANGS } from '../src/data/keywords.js';
import { PRESETS } from '../src/data/presets.js';
import { detectPlatform } from '../src/ui/install.js';

function flatten(node, prefix = '') {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'string' ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`)
  );
}
const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join();

describe('interface texts', () => {
  const reference = new Map(flatten(I18N.pt));

  it('has a full set of texts for each interface language', () => {
    expect(Object.keys(I18N).sort()).toEqual([...UI_LANGS].sort());
    for (const lang of UI_LANGS) {
      const texts = new Map(flatten(I18N[lang]));
      expect([...texts.keys()].sort(), lang).toEqual([...reference.keys()].sort());
      for (const [key, text] of texts) {
        expect(text.trim(), `${lang} ${key}`).not.toBe('');
        expect(placeholders(text), `${lang} ${key}`).toBe(placeholders(reference.get(key)));
      }
    }
  });

  it('names every keyword, preset and game language', () => {
    const missing = (path) => t('pt', path) === path;
    expect(Object.keys(KEYWORDS).filter((k) => missing(`keywords.${k}`) && missing(`regions.${k}`))).toEqual([]);
    expect(PRESETS.filter((p) => missing(`presets.items.${p.id}.title`))).toEqual([]);
    expect(SUPPORTED_LANGS.filter((l) => missing(`presets.langNames.${l}`) || !LANG_NAMES[l])).toEqual([]);
  });
});

describe('install platform', () => {
  const chrome = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
  const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';

  it('recognizes phones, tablets and computers', () => {
    expect(detectPlatform({ userAgent: chrome })).toMatchObject({ android: true, ios: false, mobile: true, inApp: false });
    expect(detectPlatform({ userAgent: safari })).toMatchObject({ ios: true, mobile: true, inApp: false });
    expect(detectPlatform({ userAgent: mac, platform: 'MacIntel', maxTouchPoints: 5 }).ios).toBe(true);
    expect(detectPlatform({ userAgent: mac, platform: 'MacIntel', maxTouchPoints: 0 }).mobile).toBe(false);
  });

  it('recognizes browsers inside other apps', () => {
    expect(detectPlatform({ userAgent: `${chrome} Instagram 300.0.0.1` }).inApp).toBe(true);
    expect(detectPlatform({ userAgent: chrome.replace('; K)', '; Pixel 8; wv)') }).inApp).toBe(true);
  });
});
