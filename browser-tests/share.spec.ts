import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { importFile } from './invented-file';
import { ICON_HOSTS, openFile, share } from './shared-file';

test('shares a log as a file that opens without the site', async ({ page, browser }) => {
  await importFile(page);
  await page.getByRole('link', { name: 'The Deeps' }).click();
  const path = await share(page, 'log');
  expect(path).toMatch(/ForeverLogs-2026-12-24-The-Deeps\.html$/);
  // The code of the import, the guide and Google Analytics.
  const others = /Import combat logs|Record a combat log|googletagmanager/;
  expect(others.exec(await readFile(path, 'utf8'))).toBeNull();
  const shared = await openFile(browser, path);
  const heading = shared.page.getByRole('heading', { level: 1 });
  await test.step('open a try of it', async () => {
    await expect(heading).toHaveText('The Deeps');
    await expect(
      shared.page.getByText('December 24, 2026 at 20:00 · 2 tries, 1 kill'),
    ).toBeVisible();
    await shared.page.getByRole('link', { name: 'Kill' }).click();
    await expect(heading).toHaveText('Frost Warden, kill');
    await expect(shared.page.getByRole('row')).toContainText([
      'Player',
      'Ilvara',
      'Morthan',
      'Total',
    ]);
  });
  await test.step('reload it in the replay, which has code that the site only loads for it', async () => {
    await shared.page.getByRole('link', { name: 'Replay' }).click();
    await expect(shared.page.getByText('0:00 / 1:05')).toBeVisible();
    await shared.page.reload();
    await expect(shared.page.getByText('0:00 / 1:05')).toBeVisible();
  });
  await test.step('go back to the list', async () => {
    await shared.page.getByRole('link', { name: 'Back to The Deeps' }).click();
    await expect(heading).toHaveText('The Deeps');
  });
  expect(shared.errors).toEqual([]);
  expect([...shared.contacted].filter((host) => !ICON_HOSTS.includes(host))).toEqual([]);
});

test('shares a single try', async ({ page, browser }) => {
  await importFile(page);
  await page.getByRole('link', { name: 'The Deeps' }).click();
  await page.getByRole('link', { name: 'Kill' }).click();
  await page
    .getByRole('navigation', { name: 'Fights' })
    .getByRole('link', { name: 'Try 1' })
    .click();
  const path = await share(page, 'try');
  expect(path).toMatch(/ForeverLogs-2026-12-24-Frost-Warden-try-1\.html$/);
  const shared = await openFile(browser, path);
  await expect(shared.page.getByRole('heading', { level: 1 })).toHaveText('Frost Warden, try 1');
  await expect(shared.page.getByRole('row')).toContainText(['Player', 'Ilvara', 'Total']);
  await expect(shared.page.getByRole('link', { name: /^(Back|Kill)/ })).toHaveCount(0);
  await expect(shared.page.getByRole('button', { name: 'Share this try' })).toHaveCount(0);
  expect(shared.errors).toEqual([]);
});

test('tells what to do if the end of a shared file is missing', async ({ page, browser }) => {
  await importFile(page);
  await page.getByRole('link', { name: 'The Deeps' }).click();
  const path = await share(page, 'log');
  const file = await readFile(path, 'utf8');
  // In the first fight, because a real log needs more space than the viewer.
  const end = file.indexOf('class="foreverlogs-fight">') + 100;
  expect(end).toBeGreaterThan(100);
  await writeFile(path, file.slice(0, end));
  const shared = await openFile(browser, path);
  await expect(shared.page.getByText('the file is not complete: ask for it again')).toBeVisible();
});
