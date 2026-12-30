import { consoleButton, copied, expect, openTab, RAIDS, search, serveRaids, setSearch, test } from './fixtures.js';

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
  await openTab(page, 'Collection');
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
  await openTab(page, 'Collection');
  await expect(page.getByText('mine.csv · 2 rows')).toBeVisible();
});

test('saves the candy that a better evolved Pokémon needs', async ({ page }) => {
  await openTab(page, 'Collection');
  const card = page.locator('#candy-card');
  await card.getByRole('button', { name: 'Copy search for evolved' }).click();
  expect(await copied(page)).toMatch(/^2,5,8,/);

  await page.locator('#csv-file-input').setInputFiles({
    name: 'mine.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Dex,Name,CP,Atk IV,Def IV,Sta IV\n4,Charmander,300,1,2,3\n5,Charmeleon,900,15,15,14\n148,Dragonair,1500,14,14,14\n'),
  });
  await expect(card).toContainText('Charmander only shows up with 125 candies or more');
  await card.getByRole('button', { name: 'Copy string' }).click();
  expect(await copied(page)).toBe('evolve&!4,countcandy125-&!147,countcandy125-');

  await card.getByRole('checkbox', { name: 'Dragonair' }).uncheck();
  await page.reload(); // the choice stays on the device
  await openTab(page, 'Collection');
  await card.getByRole('button', { name: 'Copy string' }).click();
  expect(await copied(page)).toBe('evolve&!4,countcandy125-');
});

test('registers Pokémon by typing', async ({ page }) => {
  await openTab(page, 'Collection');
  const species = page.getByLabel('Pokémon', { exact: true });
  const rows = page.locator('.data-table tbody tr');

  // Step by step: Enter goes on to the CP, and registers from there.
  await species.fill('pika');
  await species.press('Enter');
  await expect(species).toHaveValue('Pikachu');
  await expect(page.getByLabel('CP', { exact: true })).toBeFocused();
  await page.keyboard.type('712');
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(1);
  await expect(species).toBeFocused();

  // Everything in one line, with a chip.
  await species.fill('charizard 2889 15/14/13');
  await page.locator('#register-form').getByRole('button', { name: 'Shiny' }).click();
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  await expect(rows.first()).toContainText('Charizard');
  await expect(rows.first()).toContainText('(15/14/13)');
  await expect(rows.first()).toContainText('Shiny');

  // Nothing is registered for a name that does not exist.
  await species.fill('nothing like this 500');
  await species.press('Enter');
  await expect(rows).toHaveCount(2);
  await species.fill('');

  await page.reload();
  await openTab(page, 'Collection');
  await expect(rows).toHaveCount(2);

  await rows.first().getByRole('button', { name: 'Edit: Charizard' }).click();
  await page.getByLabel('CP', { exact: true }).fill('2900');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(rows.first()).toContainText('2900');

  await rows.last().getByRole('button', { name: 'Edit: Pikachu' }).click();
  await page.locator('#register-form').getByRole('button', { name: 'Delete' }).click();
  await expect(rows).toHaveCount(1);
});

test('keeps typed Pokémon when a CSV is imported and removed', async ({ page }) => {
  await openTab(page, 'Collection');
  const rows = page.locator('.data-table tbody tr');
  for (const line of ['eevee 300', 'bulbasaur 842']) {
    await page.locator('#reg-species').fill(line);
    await page.locator('#reg-species').press('Enter');
  }
  await page.locator('#csv-file-input').setInputFiles({
    name: 'mine.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Dex,Name,CP\n1,Bulbasaur,842\n4,Charmander,695\n'),
  });
  await expect(page.getByText('mine.csv')).toBeVisible();
  await expect(rows).toHaveCount(3); // Bulbasaur is in both and counts once

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('pogosearch_collection.csv');

  await page.getByRole('button', { name: 'Remove CSV' }).click();
  await expect(rows).toHaveCount(2);
});

/** A picture with the layout of the Pokémon storage: three per row, CP on top and name below. */
async function takeStorageScreenshot(context, pokemon) {
  const page = await context.newPage();
  await page.setContent(`<meta name="viewport" content="width=device-width"><body style="margin:0;padding:80px 0 20px;background:#f2faf3;color:#44696c;font-family:sans-serif">
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px 0;text-align:center">
      ${pokemon.map(([cp, name, ivs = [], nameAfter = '']) => `<div><small style="font-size:10px;color:#a3b5b3">CP</small><span style="font-size:19px">${cp}</span>
        <div style="width:80px;height:80px;margin:4px auto;border-radius:40px;background:#e8a33d"></div>
        <div style="font-size:14px;display:flex;justify-content:center;align-items:center;gap:1px">${name}${ivs
          .map((iv) => `<b style="width:18px;height:18px;line-height:18px;border-radius:50%;background:#44696c;color:#fff;font-size:11px">${iv}</b>`)
          .join('')}${nameAfter}</div></div>`).join('')}
    </div></body>`);
  const buffer = await page.screenshot();
  await page.close();
  return { name: `${pokemon[0][1]}.png`, mimeType: 'image/png', buffer };
}

test('registers Pokémon from screenshots', async ({ page, context }) => {
  test.setTimeout(60_000);
  const shots = [
    await takeStorageScreenshot(context, [[3266, 'Dragonite'], [2889, 'Charizard'], [842, 'Bulbasaur'], [2750, 'Snorlax'], [635, 'Eevee'], [536, 'My buddy']]),
    // The next one repeats a row, as when scrolling.
    await takeStorageScreenshot(context, [[2750, 'Snorlax'], [635, 'Eevee'], [536, 'My buddy'], [428, 'Machop']]),
  ];
  await openTab(page, 'Collection');
  await page.locator('#reg-species').fill('bulbasaur 842');
  await page.locator('#reg-species').press('Enter');

  await page.locator('#shot-files').setInputFiles(shots);
  const found = page.locator('.shot-row');
  await expect(found).toHaveCount(7, { timeout: 45_000 });
  const read = (key) => found.locator(`[id^="shot-${key}-"]:is(input)`).evaluateAll((inputs) => inputs.map((input) => input.value));
  // The one with a nickname comes first, because it needs a species.
  expect(await read('species')).toEqual(['My buddy', 'Dragonite', 'Charizard', 'Bulbasaur', 'Snorlax', 'Eevee', 'Machop']);
  expect(await read('cp')).toEqual(['536', '3266', '2889', '842', '2750', '635', '428']);

  await expect(found.getByRole('checkbox', { checked: false })).toHaveCount(2);
  await expect(found.nth(3)).toContainText('Already in your collection');
  await page.locator('#shot-species-0').fill('pikachu');
  await page.locator('#shot-species-0').press('Enter');
  await page.getByRole('button', { name: 'Register (6)' }).click();

  const rows = page.locator('.data-table tbody tr');
  await expect(rows).toHaveCount(7);
  await expect(rows.first()).toContainText('Pikachu');
  await expect(found).toHaveCount(0);
});

test('reads the nicknames that Poke Genie gives', async ({ page, context }) => {
  test.setTimeout(60_000);
  const shot = await takeStorageScreenshot(context, [[3205, 'Slakin', [13, 15, 12]], [712, 'Pikachu'], [2889, 'Chariz', [12, 10, 15]], [2750, '', [14, 15, 13], 'Snorlax'], [635, '98Eevee']]);
  await openTab(page, 'Collection');
  await page.locator('#shot-files').setInputFiles(shot);
  await expect(page.locator('.shot-row')).toHaveCount(5, { timeout: 45_000 });
  await page.getByRole('button', { name: 'Register (5)' }).click();
  const rows = page.locator('.data-table tbody tr');
  await expect(rows.nth(0)).toContainText('Slaking');
  await expect(rows.nth(0)).toContainText('(13/15/12)');
  await expect(rows.nth(2)).toContainText('Charizard');
  await expect(rows.nth(2)).toContainText('(12/10/15)');
  await expect(rows.nth(3)).toContainText('Snorlax');
  await expect(rows.nth(3)).toContainText('(14/15/13)');
  await expect(rows.nth(4)).toContainText('Eevee');
});

test('names Pokémon in the game language, which screenshots can tell', async ({ page, context }) => {
  test.setTimeout(60_000);
  const gameLang = (label) => page.locator('.game-lang-group').getByRole('button', { name: label, exact: true });
  const species = page.locator('.shot-row [id^="shot-species-"]:is(input)');
  const names = () => species.evaluateAll((inputs) => inputs.map((input) => input.value));
  await openTab(page, 'Collection');
  await page.locator('#reg-species').fill('snorlax 2750');
  await page.locator('#reg-species').press('Enter');
  const rows = page.locator('.data-table tbody tr');
  await expect(rows.first()).toContainText('Snorlax');

  const shot = await takeStorageScreenshot(context, [[3205, 'Letark', [13, 15, 12]], [712, 'Pikachu'], [2889, 'Glurak']]);
  await page.locator('#shot-files').setInputFiles(shot);
  await expect(species).toHaveCount(3, { timeout: 45_000 });
  expect(await names()).toEqual(['Letarking', 'Pikachu', 'Glurak']);
  await expect(page.getByText('the game language is now DE')).toBeVisible();
  await expect(gameLang('DE')).toHaveAttribute('aria-pressed', 'true');
  await expect(rows.first()).toContainText('Relaxo');

  // The person has the last word, also before registering.
  await gameLang('EN').click();
  expect(await names()).toEqual(['Slaking', 'Pikachu', 'Charizard']);
  await gameLang('DE').click();
  await page.getByRole('button', { name: 'Register (3)' }).click();
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText('Letarking');
  await page.reload();
  await openTab(page, 'Collection');
  await expect(rows.first()).toContainText('Letarking');
});

test('reads the IVs of a Pokémon from its appraisal', async ({ page, context }) => {
  test.setTimeout(60_000);
  const game = await context.newPage();
  const bar = (iv) => `<div style="display:flex;gap:1px;width:125px;height:7px;margin-bottom:26px">${[0, 5, 10]
    .map((from) => `<div style="flex:1;background:linear-gradient(90deg,#f0a74a ${Math.min(Math.max(iv - from, 0), 5) * 20}%,#e1e1e1 0)"></div>`)
    .join('')}</div>`;
  await game.setContent(`<meta name="viewport" content="width=device-width"><style>body{margin:0;background:#3a2f55;font-family:sans-serif}div{box-sizing:border-box}</style>
    <div style="position:absolute;top:42px;left:0;right:0;text-align:center;color:#fff"><span style="font-size:17px">CP</span><span style="font-size:32px;letter-spacing:1px;margin-left:3px">2705</span></div>
    <div style="position:absolute;top:75vw;left:10px;right:10px;height:75vw;background:#fff;border-radius:6px;padding-top:12vw;text-align:center;color:#44696c;font-size:26px">Ho-Oh</div>
    <div style="position:absolute;top:140vw;left:24px;width:160px;background:#fff;padding:24px 17px 0">${bar(12)}${bar(14)}${bar(0)}</div>`);
  const buffer = await game.screenshot();
  await game.close();

  await openTab(page, 'Collection');
  await page.locator('#shot-files').setInputFiles({ name: 'appraisal.png', mimeType: 'image/png', buffer });
  await expect(page.locator('.shot-row')).toHaveCount(1, { timeout: 45_000 });
  await expect(page.locator('#shot-species-0')).toHaveValue('Ho-Oh');
  await expect(page.locator('#shot-ivs-0')).toHaveValue('12/14/0');
  await expect(page.locator('#shot-cp-0')).toHaveValue('2705');

  // On narrow phones the fields stay inside the row and show their whole value.
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 740 });
    const tooWide = await page.locator('#screenshot-form').evaluate((card) => {
      const right = (el) => el.getBoundingClientRect().right;
      const row = card.querySelector('.shot-row');
      const fields = [...row.querySelectorAll('.input')];
      return [
        ...(right(row) > right(card) ? ['row'] : []),
        ...fields.filter((el) => right(el) > right(row) || el.scrollWidth > el.clientWidth).map((el) => el.id),
      ];
    });
    expect(tooWide, `at ${width} pixels`).toEqual([]);
  }
  await page.locator('#shot-ivs-0').fill('12/14/16');
  await page.getByRole('button', { name: 'Register (1)' }).click();
  await expect(page.locator('.shot-row')).toHaveCount(1); // refused: an IV goes up to 15
  await page.locator('#shot-ivs-0').fill('12/14/1');
  await page.getByRole('button', { name: 'Register (1)' }).click();
  await expect(page.locator('.data-table tbody tr').first()).toContainText('(12/14/1)');
});

test('reads a single Pokémon without the appraisal, not the clock and the battery', async ({ page, context }) => {
  test.setTimeout(60_000);
  const game = await context.newPage();
  // The clock has no colon because the reader often misses it, and then takes the time for a CP.
  await game.setContent(`<meta name="viewport" content="width=device-width"><style>body{margin:0;background:#2a62a8;font-family:sans-serif;color:#fff}div{position:absolute;box-sizing:border-box}</style>
    <div style="top:1.5vw;left:10vw;font-size:4vw">2252</div>
    <div style="top:1.5vw;left:81vw;font-size:4vw">87</div>
    <div style="top:42px;left:0;right:0;text-align:center"><span style="font-size:19px">CP</span><span style="font-size:32px;letter-spacing:1px;margin-left:3px">886</span></div>
    <div style="top:75vw;left:10px;right:10px;height:140vw;background:#fff;border-radius:6px;padding-top:12vw;text-align:center;color:#44696c;font-size:26px">Vanillite</div>
    <div style="top:160vw;left:0;right:0;text-align:center;color:#44696c;font-size:4vw">173</div>
    <div style="top:160vw;left:81vw;color:#44696c;font-size:4vw">21</div>`);
  const buffer = await game.screenshot();
  await game.close();

  await openTab(page, 'Collection');
  await page.locator('#shot-files').setInputFiles({ name: 'single.png', mimeType: 'image/png', buffer });
  await expect(page.locator('.shot-row').first()).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('.shot-row')).toHaveCount(1);
  await expect(page.locator('#shot-species-0')).toHaveValue('Vanillite');
  await expect(page.locator('#shot-cp-0')).toHaveValue('886');
  await expect(page.locator('#shot-ivs-0')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Register (1)' })).toBeEnabled();
});

test('says so when the screenshot reader cannot be downloaded', async ({ page, context, site }) => {
  const shot = await takeStorageScreenshot(context, [[842, 'Bulbasaur']]);
  await openTab(page, 'Collection');
  site.missing = /ocr/;
  await page.locator('#shot-files').setInputFiles(shot);
  await expect(page.getByText('Could not read the screenshots')).toBeVisible();
  await expect(page.locator('#shot-files')).toBeAttached();
});

test('finds counters for a raid boss', async ({ page }) => {
  await openTab(page, 'Raids');
  await page.getByLabel('Raid boss').fill('Rayquaza');
  await page.getByRole('button', { name: 'Rayquaza #384' }).click();
  await page.locator('.raid-grid [data-action="open"]').click();
  await expect(search(page)).toHaveText(/@1ice/i); // Dragon and Flying: Ice hits hardest
});

test('picks one of the current raid bosses', async ({ page }) => {
  await openTab(page, 'Raids');
  const now = page.getByRole('region', { name: 'Current bosses' });
  const bosses = page.locator('[data-action="current-boss"]');
  await expect(bosses).toHaveText(['Lugia', 'Dialga (Shadow)', 'Charizard (Mega X)']);
  await expect(now.getByRole('link', { name: 'LeekDuck' })).toBeVisible();
  await expect(now.getByRole('link', { name: 'ScrapedDuck' })).toBeVisible();

  await bosses.filter({ hasText: 'Charizard' }).click();
  await expect(bosses.filter({ hasText: 'Charizard' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Raid boss')).toHaveValue('Charizard');
  await expect(page.locator('[data-action="form"][data-form="mega-x"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#raid-result .smart-preview')).toHaveText(/@1ground/);
  await expect(page.locator('#raid-result .smart-preview')).toBeInViewport();

  await now.getByRole('button', { name: 'Show the other tiers (2)' }).click();
  await expect(bosses).toHaveCount(5);
  await expect(bosses.last()).toHaveText('Dedenne');

  // Names follow the game, the rest follows the menus.
  await consoleButton(page, 'DE').click();
  await page.locator('#ui-lang-select').selectOption('pt');
  await expect(bosses.nth(2)).toHaveText('Glurak (Mega X)');
  await expect(bosses.nth(3)).toHaveText('Lapras (Sombroso)');
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 740 });
    const card = page.locator('.raid-now');
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth), `at ${width} pixels`).toBe(true);
  }
});

test('keeps the last raid bosses when the list cannot be downloaded', async ({ page, context }) => {
  const bosses = page.locator('[data-action="current-boss"]');
  await openTab(page, 'Raids');
  await expect(bosses).toHaveCount(3);

  await serveRaids(context, null);
  await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('pogosearch_raids_v1'));
    localStorage.setItem('pogosearch_raids_v1', JSON.stringify({ ...stored, savedAt: stored.savedAt - 86_400_000 }));
  });
  await page.reload();
  await openTab(page, 'Raids');
  await expect.poll(() => page.evaluate(() => window.raidDownloads)).toBe(1);
  await expect(bosses).toHaveCount(3);

  // Without a copy, choosing by name still works.
  await page.evaluate(() => localStorage.removeItem('pogosearch_raids_v1'));
  await page.reload();
  await openTab(page, 'Raids');
  await expect(page.getByText('Could not load the current bosses')).toBeVisible();
  await page.getByLabel('Raid boss').fill('Rayquaza');
  await page.getByLabel('Raid boss').press('Enter');
  await expect(page.locator('#raid-result .smart-preview')).toHaveText(/@1ice/);

  // An old copy gives way to the new list.
  await serveRaids(context, RAIDS.slice(0, 3));
  await page.reload();
  await openTab(page, 'Raids');
  await expect(bosses).toHaveText(['Lugia']);
});

test('cleans up only the Pokémon of this year', async ({ page }) => {
  await openTab(page, 'Presets');
  await page.locator('[data-action="preset-cat"][data-cat="cleanup"]').click();
  await expect(page.locator('.preset-card')).toHaveCount(5);
  await page.locator('[data-action="copy-preset"][data-id="cleanup-this-year"]').click();
  expect(await copied(page)).toMatch(new RegExp(`^year${new Date().getFullYear()}&0\\*,1\\*,2\\*&!shiny&`));
});

test('loads a preset and translates a search', async ({ page }) => {
  await openTab(page, 'Presets');
  await page.getByLabel('Detected language').fill('brilhante&!lendário');
  await page.locator('[data-action="tr-lang"][data-lang="de"]').click();
  await expect(page.locator('#tr-output')).toHaveValue('schillernd&!legendär');

  await page.locator('[data-action="load-preset"][data-id="hundos"]').click();
  await expect(search(page)).toHaveText('4*');
});

test('loads several presets without leaving the screen', async ({ page }) => {
  await openTab(page, 'Presets');
  const load = (id) => page.locator(`[data-action="load-preset"][data-id="${id}"]`);
  const tray = page.getByRole('region', { name: 'Loaded presets' });
  await expect(tray).toHaveCount(0);

  await load('evolve-new').scrollIntoViewIfNeeded();
  const before = await load('evolve-new').boundingBox();
  await load('evolve-new').click();
  await expect(load('evolve-new')).toHaveAttribute('aria-pressed', 'true');
  const after = await load('evolve-new').boundingBox();
  expect(Math.abs(after.y - before.y)).toBeLessThan(2); // the page does not jump

  await load('hundos').click();
  await expect(tray).toContainText('2 presets loaded together');
  await expect(tray).toBeInViewport({ ratio: 1 });
  await expect(search(page)).toHaveText('evolve&evolvenew&4*');
  await tray.getByRole('button', { name: 'Copy' }).click();
  expect(await copied(page)).toBe('evolve&evolvenew&4*');

  // A second tap takes only that preset out, and undo brings it back.
  await load('evolve-new').click();
  await expect(search(page)).toHaveText('4*');
  await consoleButton(page, 'Undo').click();
  await expect(search(page)).toHaveText('evolve&evolvenew&4*');

  // The friend list does not understand Pokémon filters.
  await load('friends-gifts').click();
  await expect(page.locator('.toast')).toContainText(['Started a new search']);
  await expect(tray).toContainText('1 preset loaded');

  await tray.getByRole('button', { name: 'Open in builder' }).click();
  await expect(page.locator('#cat-friends')).toBeVisible();
  await expect(search(page)).toHaveText('giftable&interactable');
});
