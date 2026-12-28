import { consoleButton, copied, expect, openTab, search, setSearch, test } from './fixtures.js';

test.beforeEach(({ page }) => page.goto('/'));

test('builds a search with filters and copies it', async ({ page }) => {
  const shiny = page.locator('[data-action="kw"][data-key="shiny"]').first();
  const legendary = page.locator('[data-action="kw"][data-key="legendary"]').first();
  await shiny.click();
  await expect(search(page)).toHaveText('shiny');
  await legendary.click();
  await legendary.click();
  await expect(search(page)).toHaveText('shiny&!legendary');

  await consoleButton(page, 'Copy').click();
  await expect(page.getByRole('status')).toHaveText('Copied!');
  expect(await copied(page)).toBe('shiny&!legendary');

  await legendary.click(); // the third tap removes the filter
  await expect(search(page)).toHaveText('shiny');
  await consoleButton(page, 'Undo').click();
  await expect(search(page)).toHaveText('shiny&!legendary');
});

test('adds a species and a CP limit', async ({ page }) => {
  await page.locator('#sp-input').fill('pika');
  await page.getByRole('button', { name: 'Pikachu #25' }).click();
  await page.locator('#cp-max').fill('1500');
  await page.locator('[data-action="apply-range"][data-range="cp"]').click();
  await expect(search(page)).toHaveText(/^\+?(pikachu|25)&cp-1500$/i);
});

test('writes the search in the language of the game', async ({ page }) => {
  await setSearch(page, 'shiny&!legendary');
  await consoleButton(page, 'PT-BR').click();
  await expect(search(page)).toHaveText('brilhante&!lendário');
  await consoleButton(page, 'DE').click();
  await expect(search(page)).toHaveText('schillernd&!legendär');
});

test('shows every screen in every language', async ({ page }) => {
  for (const lang of ['pt', 'es', 'de', 'en']) {
    await page.locator('#ui-lang-select').selectOption(lang);
    for (const tab of ['csv', 'raids', 'presets', 'saved', 'builder']) {
      await page.locator(`.mobile-nav [data-tab="${tab}"]`).click();
      await expect(page.locator(`.mobile-nav [data-tab="${tab}"]`)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('#view-host > *').first()).toBeVisible();
      await expect(page.locator('.recovery')).toHaveCount(0);
    }
  }
});

test('saves a search, loads it later and deletes it', async ({ page }) => {
  await setSearch(page, 'shiny&!legendary');
  await consoleButton(page, 'Save').click();
  await page.getByLabel('Search name').fill('Raid night');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await consoleButton(page, 'Clear').click();

  await page.reload();
  await openTab(page, 'Saved');
  const card = page.getByRole('article').filter({ hasText: 'Raid night' });
  await expect(card).toContainText('shiny&!legendary');
  await card.getByRole('button', { name: 'Load' }).click();
  await expect(search(page)).toHaveText('shiny&!legendary');

  await openTab(page, 'Saved');
  await card.getByRole('button', { name: 'Delete' }).click();
  await expect(card).toHaveCount(0);
});

test('imports a CSV and makes a trade wish list', async ({ page }) => {
  await openTab(page, 'Pokédex CSV');
  await page.locator('#csv-file-input').setInputFiles({
    name: 'mine.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Dex,Name,CP,Caught,Shiny\n1,Bulbasaur,842,yes,no\n4,Charmander,695,yes,yes\n'),
  });
  await expect(page.getByText('mine.csv · 2 rows')).toBeVisible();

  const wish = page.locator('#wish-card');
  await wish.getByLabel('Region').selectOption('kanto');
  await wish.getByRole('button', { name: 'Copy string' }).click();
  const list = await copied(page);
  expect(list).toMatch(/^2-3,5-/); // everything from Kanto but Bulbasaur (1) and Charmander (4)

  await page.reload(); // the file stays on the device
  await openTab(page, 'Pokédex CSV');
  await expect(page.getByText('mine.csv · 2 rows')).toBeVisible();
});

test('finds counters for a raid boss', async ({ page }) => {
  await openTab(page, 'Raids');
  await page.getByLabel('Raid boss').fill('Rayquaza');
  await page.getByRole('button', { name: 'Rayquaza #384' }).click();
  await page.locator('.raid-grid [data-action="open"]').click();
  await expect(search(page)).toHaveText(/@1ice/i); // Dragon and Flying: Ice hits hardest
});

test('loads a preset and translates a search', async ({ page }) => {
  await openTab(page, 'Presets');
  await page.getByLabel('Detected language').fill('brilhante&!lendário');
  await page.locator('[data-action="tr-lang"][data-lang="de"]').click();
  await expect(page.locator('#tr-output')).toHaveValue('schillernd&!legendär');

  await page.locator('[data-action="load-preset"][data-id="hundos"]').click();
  await expect(search(page)).toHaveText('4*');
});
