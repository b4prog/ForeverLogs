import { expect, test } from '@playwright/test';

const HELP = 'If this text stays, check that JavaScript is on';

test('tells what to check until the site starts', async ({ page }) => {
  await page.route('**/main-*.js', (route) => route.abort());
  await page.goto('');
  await expect(page.getByText(HELP)).toBeVisible();
  await page.unrouteAll();
  await page.reload();
  await expect(page.getByText('Import combat logs')).toBeVisible();
  await expect(page.getByText(HELP)).toHaveCount(0);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('tells the visitor to turn it on', async ({ page }) => {
    await page.goto('');
    await expect(page.getByText(HELP)).toBeVisible();
  });
});

test('has the title that search engines show, before and after it starts', async ({ page }) => {
  await page.route('**/main-*.js', (route) => route.abort());
  await page.goto('');
  const title = 'ForeverLogs - WoW Forever raid log analyzer, no upload';
  await expect(page).toHaveTitle(title);
  await page.unrouteAll();
  await page.reload();
  await expect(page.getByText('Import combat logs')).toBeVisible();
  await expect(page).toHaveTitle(title);
});

test('proves to Google Search Console whose site it is', async ({ page }) => {
  await page.goto('');
  await expect(page.getByText('Import combat logs')).toBeVisible();
  const proof = page.locator('head > meta[name="google-site-verification"]');
  await expect(proof).toHaveAttribute('content', /^[\w-]{43}$/);
});

test('opens a page that did not load once the visitor reloads it', async ({ page }) => {
  const heading = page.getByRole('heading', { level: 1 });
  await page.route('**/chunk-*.js', (route) => route.abort());
  await page.goto('');
  await expect(heading).toHaveText('This page could not be loaded');
  await page.getByRole('link', { name: 'Guide' }).click();
  await expect(page).toHaveURL(/#\/guide$/);
  await expect(heading).toHaveText('This page could not be loaded');
  await page.reload();
  await expect(heading).toHaveText('This page could not be loaded');
  await page.unrouteAll();
  await page.reload();
  await expect(heading).toHaveText('Record a combat log');
  await page.goBack();
  await expect(heading).toHaveText('World of Warcraft Forever raid logs');
});
