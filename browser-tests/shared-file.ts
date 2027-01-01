import { pathToFileURL } from 'node:url';
import { type Browser, expect, type Page, test } from '@playwright/test';

/** Wowhead, which has the icons of the game. A shared file must contact nobody else. */
export const ICON_HOSTS: readonly string[] = ['nether.wowhead.com', 'wow.zamimg.com'];

/** Saves what the page shows as a file for others. Gives the path of the file. */
export async function share(page: Page, what: 'log' | 'try'): Promise<string> {
  const name = `Share this ${what}`;
  const dialog = page.getByRole('dialog', { name });
  await page.getByRole('button', { name }).click();
  await expect(dialog).toContainText('with the character names of everyone in the raid');
  await expect(dialog.getByRole('status')).toHaveText(/^The file is ready: 0\.\d MB\.$/);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Save file' }).click(),
  ]);
  await expect(dialog).toBeHidden();
  const path = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(path);
  return path;
}

/** Opens a file from the disk in a browser that never was on the site, and has no connection. */
export async function openFile(browser: Browser, path: string) {
  const context = await browser.newContext({ offline: true, storageState: undefined });
  const page = await context.newPage();
  const contacted = new Set<string>();
  const errors: Error[] = [];
  page.on('request', (request) => {
    const { host } = new URL(request.url());
    // The file itself has none.
    if (host) {
      contacted.add(host);
    }
  });
  page.on('pageerror', (error) => errors.push(error));
  await page.goto(pathToFileURL(path).href);
  return { page, contacted, errors };
}
