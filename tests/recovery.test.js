import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inlineRecoveryScript, renderRecoveryScript } from '../scripts/recoveryPlugin.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const template = read('src/recovery.js');

describe('recovery screen build', () => {
  it('goes inline in the page, before the script of the app', () => {
    const page = inlineRecoveryScript(html, template);
    expect(page).not.toContain('__RECOVERY_CONFIG__');
    expect(page.indexOf('self.showRecovery')).toBeGreaterThan(0);
    expect(page.indexOf('self.showRecovery')).toBeLessThan(page.indexOf('/src/main.js'));
  });

  it('refuses a page or a script without its placeholder', () => {
    expect(() => inlineRecoveryScript('<html></html>', template)).toThrow();
    expect(() => renderRecoveryScript('')).toThrow();
  });

  it('refuses a script that would end its own tag', () => {
    expect(() => renderRecoveryScript(`${template}\n// </script>`)).toThrow();
  });

  it('never clears the saved searches or the preferences', () => {
    const [, keys] = renderRecoveryScript(template).match(/"resetKeys":(\[.*?\])/);
    expect(JSON.parse(keys)).toEqual(['pogosearch_draft_v1', 'pogosearch_csv_v1', 'pogosearch_raids_v1']);
  });
});

describe('failures before the first screen', () => {
  // Runs the script against a fake page and returns what it hands to the recovery screen.
  function fail(event, childElementCount = 0) {
    const page = { shown: [] };
    const app = { childElementCount };
    new Function('self', 'document', 'addEventListener', renderRecoveryScript(template))(
      page,
      { getElementById: () => app },
      (type, handler) => (page[type] = handler)
    );
    page.showRecovery = (container, error) => page.shown.push([container === app, error]);
    page.error(event);
    return page.shown;
  }

  it('shows up when the app script does not load or stops while starting', () => {
    const error = new Error('boom');
    expect(fail({ target: { tagName: 'SCRIPT' } })).toEqual([[true, undefined]]);
    expect(fail({ target: {}, error })).toEqual([[true, error]]);
  });

  it('stays away when the app is on screen or something less important failed', () => {
    expect(fail({ target: {}, error: new Error('boom') }, 1)).toEqual([]);
    expect(fail({ target: { tagName: 'IMG' } })).toEqual([]);
  });
});
