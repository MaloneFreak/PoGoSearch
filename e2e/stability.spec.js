import { consoleButton, copied, expect, openTab, search, setSearch, test, typeSearch } from './fixtures.js';

test.describe('search in progress', () => {
  test('comes back after a reload and in a new tab', async ({ page, context }) => {
    await page.goto('/');
    await setSearch(page, 'shiny&!legendary');
    await page.reload();
    await expect(search(page)).toHaveText('shiny&!legendary');

    await page.close();
    const reopened = await context.newPage();
    await reopened.goto('/');
    await expect(search(reopened)).toHaveText('shiny&!legendary');

    await consoleButton(reopened, 'Clear').click();
    await reopened.reload();
    await expect(consoleButton(reopened, 'Copy')).toBeDisabled();
  });

  test('keeps text that was still being typed', async ({ page }) => {
    await page.goto('/');
    await typeSearch(page, 'lucky&cp1500');
    await page.reload();
    await expect(search(page)).toHaveText('lucky&cp1500');
  });

  test('is not replaced by another tab', async ({ page, context }) => {
    await page.goto('/');
    await setSearch(page, 'lucky');
    const other = await context.newPage();
    await other.goto('/');
    await setSearch(other, 'shadow');
    await page.reload();
    await expect(search(page)).toHaveText('lucky');
  });
});

test('a shared link opens for a friend and does not undo later changes', async ({ page, browser }) => {
  await page.goto('/');
  await setSearch(page, 'shiny&!legendary');
  await consoleButton(page, 'Share').click();
  const link = await copied(page);

  const friend = await (await browser.newContext()).newPage();
  await friend.goto(link);
  await expect(search(friend)).toHaveText('shiny&!legendary');
  await setSearch(friend, 'shiny');
  await friend.reload();
  await expect(search(friend)).toHaveText('shiny');
  await friend.context().close();
});

test.describe('after the first visit', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.goto('about:blank');
  });

  for (const mode of ['offline', 'silent', 'error']) {
    test(`opens when the server is ${mode}`, async ({ page, site }) => {
      site.mode = mode;
      // What counts is the app on screen, not the load event.
      await page.goto('/', { waitUntil: 'commit', timeout: 5000 });
      await expect(consoleButton(page, 'Copy')).toBeVisible();
      await page.waitForTimeout(1500);
      console.log('DIAG', mode, await page.evaluate(() => document.readyState), JSON.stringify(site.waiting));
    });
  }
});

test.describe('recovery screen', () => {
  const SAVED = JSON.stringify([
    { id: 'a', name: 'Mine', state: { mode: 'storage', clauses: [{ terms: [{ kind: 'keyword', key: 'shiny' }] }] } },
  ]);

  test('offers a retry when the app does not load', async ({ page, site }) => {
    site.missing = /\.js$/;
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('The app did not finish loading');
    site.missing = null;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(consoleButton(page, 'Copy')).toBeVisible();
  });

  test('gets the app out of damaged data and keeps the saved searches', async ({ page, pageErrors }) => {
    await page.goto('/');
    await page.evaluate((saved) => {
      localStorage.setItem('pogosearch_saved_v1', saved);
      localStorage.setItem('pogosearch_csv_v1', '{"headers":["a"],"rows":[null],"mapping":{"dex":0}}');
    }, SAVED);
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('Something went wrong here');
    pageErrors.length = 0; // the damaged data is meant to stop the app

    await page.getByRole('button', { name: 'Clear and reopen' }).click();
    await openTab(page, 'Saved');
    await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible();
  });

  test('keeps the rest of the app working when one screen breaks', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('pogosearch_saved_v1', '[{"id":"a","name":"Mine","state":{"clauses":[null]}}]');
    });
    await page.reload();
    await openTab(page, 'Saved');
    await expect(page.locator('#view-host').getByRole('alert')).toContainText('Something went wrong here');

    await openTab(page, 'Builder');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await setSearch(page, 'shiny');
  });
});
