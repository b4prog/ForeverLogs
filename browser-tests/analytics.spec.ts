import { expect, type Page, test } from '@playwright/test';
import { GOOGLE_ANALYTICS_ID } from '../src/app/analytics/google-analytics-id';
import { importFile } from './invented-file';

/** Stands in for the script of Google, which also stores a cookie for the site. */
const SCRIPT = "document.cookie = 'foreverlogs_ga=1; path=/ForeverLogs/';";

test.skip(!GOOGLE_ANALYTICS_ID, 'The site has no measurement ID, so it does not count visits');

// The other tests start with an answer.
test.use({ storageState: { cookies: [], origins: [] } });

/** What the site told the script of Google. */
async function readCommands(page: Page): Promise<string> {
  const frame = page.frame({ url: /\/analytics\.html$/ });
  const commands = await frame?.evaluate(() => {
    const { dataLayer } = window as unknown as { dataLayer: ArrayLike<unknown>[] };
    return JSON.stringify(dataLayer.map((command) => Array.from(command)));
  });
  return commands ?? '';
}

test('counts visits only with permission, and tells Google nothing about a log', async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  await context.route(/google/, async (route) => {
    requests.push(route.request().url());
    await route.fulfill({ contentType: 'text/javascript', body: SCRIPT });
  });
  const question = page.getByRole('region', { name: 'Cookies' });
  await test.step('ask', async () => {
    await importFile(page);
    await expect(question).toBeVisible();
    expect(requests).toEqual([]);
    expect(page.frames()).toHaveLength(1);
  });
  await test.step('allow it, then open a fight and choose a player', async () => {
    await question.getByRole('button', { name: 'Allow' }).click();
    await expect(question).toHaveCount(0);
    await expect.poll(() => requests.length).toBe(1);
    await page.getByRole('link', { name: 'The Deeps' }).click();
    await page.getByRole('listitem').filter({ hasText: 'Kill' }).click();
    await page.getByRole('link', { name: 'Ilvara Dawnwhisper' }).click();
    await expect(page).toHaveURL(/player=/);
    await expect.poll(() => readCommands(page)).toContain('"page_title":"fight"');
    const { hash } = new URL(page.url());
    const [, startTime = '', , player = ''] =
      /logs\/(\d+)\/(\d+)\?.*player=([^&]+)/.exec(hash) ?? [];
    const commands = await readCommands(page);
    expect(startTime).not.toBe('');
    expect(player).not.toBe('');
    for (const secret of [startTime, player, 'Ilvara', 'Frost Warden', 'The Deeps']) {
      expect(commands).not.toContain(secret);
    }
  });
  await test.step('take the permission back', async () => {
    const readCookies = async () => (await context.cookies()).map(({ name }) => name);
    expect(await readCookies()).toEqual(['foreverlogs_ga']);
    await page.getByRole('link', { name: 'Guide' }).click();
    await page.getByRole('button', { name: 'Stop counting my visits' }).click();
    await expect(page.getByText('Your visits are not counted.')).toBeVisible();
    expect(page.frames()).toHaveLength(1);
    expect(await readCookies()).toEqual([]);
    await page.reload();
    await expect(page.getByText('Your visits are not counted.')).toBeVisible();
    await expect(question).toHaveCount(0);
    expect(requests).toHaveLength(1);
  });
});

test('tells what the visitor has to know before the answer', async ({ page }) => {
  await page.goto('');
  await page.getByRole('link', { name: 'Learn more' }).click();
  const heading = page.getByRole('heading', { name: 'How this site counts its visitors' });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const setting = page.locator('app-consent-setting');
  await expect(setting.getByRole('link', { name: 'b4prog' })).toBeVisible();
  await expect(setting).toContainText('works the same if you decline');
  await expect(setting).toContainText('change your answer here at any time');
  await expect(page.getByRole('region', { name: 'Cookies' })).toBeVisible();
});

test('forgets the visitor after a no, also if the frame did not load', async ({
  page,
  context,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  const { hostname: domain, pathname: path } = new URL(baseURL ?? '');
  await context.addCookies([{ name: 'foreverlogs_ga', value: '1', domain, path }]);
  await page.route('**/analytics.html', (route) => route.abort());
  await page.goto('#/guide');
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect.poll(() => page.frames().length).toBe(2);
  await page.getByRole('button', { name: 'Stop counting my visits' }).click();
  await expect.poll(() => page.frames().length).toBe(1);
  expect(await context.cookies()).toEqual([]);
  expect(errors).toEqual([]);
});
